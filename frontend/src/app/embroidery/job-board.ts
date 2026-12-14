import { HttpClient } from '@angular/common/http';
import { Component, computed, inject, isDevMode, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Job, logoAlt, places, steps } from './job';
import { LanguageService } from '../i18n/language.service';

@Component({
  imports: [RouterLink],
  selector: 'app-job-board',
  templateUrl: './job-board.html',
  styleUrl: './job-board.css',
})
export class JobBoard {
  readonly places = places;
  readonly date = new Intl.DateTimeFormat(inject(LanguageService).current, {
    month: 'short', day: 'numeric', year: 'numeric',
  });
  private readonly http = inject(HttpClient);
  readonly loadedJobs = signal<Job[] | null | undefined>(undefined);

  constructor() {
    this.http.get<Job[]>('/api/embroidery/jobs').subscribe({
      next: jobs => this.loadedJobs.set(jobs),
      error: () => this.loadedJobs.set(null),
    });
  }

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
  readonly columns = computed(() => steps.map(column => ({ ...column, items: this.jobs()?.filter(job => job.status === column.key) ?? [] })));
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

  readonly logoAlt = logoAlt;

  received(value: string) {
    return this.date.format(new Date(value));
  }
}
