import { HttpClient } from '@angular/common/http';
import { ChangeDetectorRef, Component, ElementRef, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, of, startWith, Subject, switchMap } from 'rxjs';
import { AccountService } from '../auth/account.service';
import { LanguageService } from '../i18n/language.service';
import { Job, logoAlt, places, steps } from './job';

interface Details {
  job: Job;
  history: { status: Job['status']; changedAt: string; note: string | null; employee: string | null }[];
}

@Component({
  selector: 'app-job-details',
  imports: [RouterLink],
  templateUrl: './job-details.html',
  styleUrls: ['./job-details.css', './job-details-dialogs.css', './job-details-placement.css'],
})
export class JobDetails {
  readonly places = places;
  readonly steps = steps;
  readonly logoAlt = logoAlt;
  private readonly host = inject(ElementRef<HTMLElement>);
  focusResult() {
    this.host.nativeElement.querySelector('.success')?.focus();
  }

  readonly ineligible = $localize`:@@emb.ineligible:Only approved orders and orders in production can be updated.`;
  readonly downloadError = signal(false);
  readonly noteLength = signal(0);
  readonly orders = {
    APPROVED: $localize`:@@emb.approved:Approved`,
    IN_PRODUCTION: $localize`:@@emb.production:In production`,
    DRAFT: $localize`:@@emb.draft:Draft`,
    REVIEWED: $localize`:@@emb.reviewed:Reviewed`,
    READY: $localize`:@@emb.ready:Ready`,
  };
  readonly toDate = Date.parse;
  readonly day = new Intl.DateTimeFormat(inject(LanguageService).current, { dateStyle: 'medium' });
  readonly date = new Intl.DateTimeFormat(inject(LanguageService).current, {
    dateStyle: 'medium', timeStyle: 'short',
  });
  private readonly http = inject(HttpClient);
  readonly account = inject(AccountService).account;
  readonly saving = signal<number | null>(null);
  readonly error = signal('');
  readonly saved = signal(false);
  readonly editing = signal<Job | null>(null);
  private readonly view = inject(ChangeDetectorRef);
  readonly details = signal<Details | null | undefined>(undefined);
  readonly missing = signal(false);

  readonly conflict = signal(false);
  private readonly reload = new Subject<void>();

  constructor() {
    inject(ActivatedRoute).paramMap.pipe(
      switchMap(params => {
        this.conflict.set(false);
        this.saved.set(false);
        const id = params.get('id');
        if (!id || !/^\d+$/.test(id)) {
          this.missing.set(true);
          return of(null);
        }
        return this.reload.pipe(
          startWith(undefined),
          switchMap(() => {
            this.details.set(undefined);
            return this.http.get<Details>(`/api/embroidery/jobs/${id}`).pipe(
              catchError(response => {
                this.missing.set(response.status === 404);
                return of(null);
              }),
            );
          }),
        );
      }),
      takeUntilDestroyed(),
    ).subscribe(value => this.details.set(value));
  }

  download(job: Job) {
    const filename = job.dstFilename;
    if (!filename) return;
    this.downloadError.set(false);
    this.http.get(`/api/embroidery/jobs/${job.id}/logo`, { responseType: 'blob' }).subscribe({
      next: blob => {
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = filename;
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 1000);
      },
      error: () => this.downloadError.set(true),
    });
  }

  eligible(job: Job) {
    return job.orderStatus === 'APPROVED' || job.orderStatus === 'IN_PRODUCTION';
  }

  currentIndex(job: Job) {
    return steps.findIndex(step => step.key === job.status);
  }

  isCap(job: Job) {
    return job.category === 'ACCESSORIES' && /\b(caps?|casquettes?)\b/i.test(job.product);
  }

  label(status: Job['status']) {
    return steps.find(step => step.key === status)?.label;
  }

  open(job: Job, dialog: HTMLDialogElement) {
    this.saved.set(false);
    this.error.set('');
    this.conflict.set(false);
    this.noteLength.set(0);
    this.editing.set(job);
    // Render the title, description and autofocus field before native dialog focus runs.
    this.view.detectChanges();
    dialog.showModal();
  }

  save(job: Job, value: string, note: string, dialog: HTMLDialogElement, confirmation: HTMLDialogElement) {
    const status = value as Job['status'];
    if (this.saving() !== null || !status || status === job.status || note.length > 300) return;
    this.saving.set(job.id);
    this.error.set('');
    this.http.patch<Details>(`/api/embroidery/jobs/${job.id}/status`, { status, note: note.trim() || null }).subscribe({
      next: updated => {
        this.saving.set(null);
        this.details.set(updated);
        this.saved.set(true);
        dialog.close();
        this.view.detectChanges();
        confirmation.showModal();
      },
      error: response => {
        this.saving.set(null);
        if (response.status === 404) {
          dialog.close();
          this.missing.set(true);
          this.details.set(null);
          return;
        }
        if (response.status === 422) {
          this.error.set(this.ineligible);
        } else if (response.status === 409) {
          dialog.close();
          this.editing.set(null);
          this.conflict.set(true);
          this.reload.next();
          return;
        } else {
          this.error.set($localize`:@@emb.saveError:Unable to save job status. Please try again.`);
        }
        this.view.detectChanges();
        dialog.querySelector('select')?.focus();
      },
    });
  }
}
