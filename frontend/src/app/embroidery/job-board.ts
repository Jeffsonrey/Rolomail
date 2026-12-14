import { HttpClient } from '@angular/common/http';
import { Component, computed, inject, isDevMode, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { catchError, of } from 'rxjs';
import { LanguageService } from '../i18n/language.service';

const places = {
  BIG_FRONT: $localize`:@@products.embroideryBigFront:Big front`,
  BIG_BACK: $localize`:@@products.embroideryBigBack:Big back`,
  FRONT_TOP_LEFT: $localize`:@@products.embroideryFrontLeft:Front top left`,
  FRONT_TOP_RIGHT: $localize`:@@products.embroideryFrontRight:Front top right`,
  LEFT_SLEEVE: $localize`:@@products.embroideryLeftSleeve:Left sleeve`,
  RIGHT_SLEEVE: $localize`:@@products.embroideryRightSleeve:Right sleeve`,
  BACK: $localize`:@@products.embroideryBack:Back`,
};

interface Job {
  id: number;
  client: string;
  product: string;
  size: string;
  quantity: number;
  place: keyof typeof places;
  stitchText: string | null;
  logoPreview: string | null;
  receivedAt: string;
  status: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED';
}

@Component({
  selector: 'app-job-board',
  templateUrl: './job-board.html',
  styleUrl: './job-board.css',
})
export class JobBoard {
  readonly places = places;
  readonly date = new Intl.DateTimeFormat(inject(LanguageService).current, {
    month: 'short', day: 'numeric', year: 'numeric',
  });
  readonly loadedJobs = toSignal(inject(HttpClient).get<Job[]>('/api/embroidery/jobs').pipe(catchError(() => of(null))));
  readonly demoEnabled = isDevMode();
  readonly demoEmpty = signal(false);
  readonly jobs = computed(() => this.demoEmpty() ? [] : this.loadedJobs());

  toggleDemo() {
    this.filter.set('');
    this.expanded.set({});
    this.demoEmpty.update(empty => !empty);
  }
  readonly filter = signal('');
  readonly expanded = signal<Record<string, boolean>>({});
  readonly columns = computed(() => [
    { key: 'PENDING', label: $localize`:@@emb.pending:Pending`, color: '#9d918b' },
    { key: 'IN_PROGRESS', label: $localize`:@@emb.progress:In progress`, color: 'var(--bg-accent)' },
    { key: 'COMPLETED', label: $localize`:@@emb.completed:Completed`, color: '#288c4b' },
  ].map(column => ({ ...column, items: this.jobs()?.filter(job => job.status === column.key) ?? [] })));
  readonly visible = computed(() => this.columns()
    .filter(c => !this.filter() || c.key === this.filter())
    .map(column => {
      const limit = column.key === 'COMPLETED' ? 1 : 2;
      const expanded = !!this.expanded()[column.key];
      return {
        ...column, expanded, remaining: column.items.length - limit,
        shown: expanded ? column.items : column.items.slice(0, limit),
      };
    }));

  toggle(key: string) {
    this.expanded.update(state => ({ ...state, [key]: !state[key] }));
  }

  showMore(count: number) {
    return $localize`:@@emb.more:Show ${count}:count: more`;
  }
  readonly count = computed(() => this.visible().reduce((sum, c) => sum + c.items.length, 0));

  unit(n: number) {
    return n === 1 ? $localize`:@@emb.job:job` : $localize`:@@emb.jobs:jobs`;
  }

  logoAlt(job: Job) {
    return $localize`:@@emb.logo:Logo preview for ${job.client}:client: on ${job.product}:product:`;
  }

  received(value: string) {
    return this.date.format(new Date(value));
  }
}
