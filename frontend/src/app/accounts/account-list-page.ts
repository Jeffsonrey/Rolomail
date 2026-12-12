import { ChangeDetectorRef, Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { Subject, catchError, map, of, startWith, switchMap, timer } from 'rxjs';
import { ALL_ROLES, Role, roleLabel } from '../auth/account';
import { AccountFilters, AccountManagementService, AccountPage } from './account-management.service';

type StatusFilter = 'ALL' | 'ACTIVE' | 'DEACTIVATED';

/**
 * Every account, active or deactivated, so the Administrator can open one (ROL-16).
 * Search by name or email and filter by role and status, one page at a time (ROL-49).
 */
@Component({
  selector: 'app-account-list-page',
  imports: [RouterLink],
  templateUrl: './account-list-page.html',
  styleUrl: './account-list-page.css',
})
export class AccountListPage implements OnInit {
  private readonly accounts = inject(AccountManagementService);
  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly destroyRef = inject(DestroyRef);
  /** Each new search or page. `typing` waits a moment so a search does not run on every key. */
  private readonly reloads = new Subject<{ typing: boolean }>();

  protected filters: AccountFilters = { search: '', role: '', active: null, page: 0 };
  protected result: AccountPage | null = null;
  protected loading = true;
  protected loadError = false;
  protected readonly roles = ALL_ROLES;
  protected readonly roleLabel = roleLabel;

  ngOnInit(): void {
    this.reloads.pipe(
      startWith({ typing: false }),
      switchMap(({ typing }) => (typing ? timer(250) : of(0)).pipe(
        switchMap(() => {
          this.loading = true;
          this.loadError = false;
          this.changeDetector.markForCheck();
          return this.accounts.list({ ...this.filters }).pipe(
            map((page) => ({ page, failed: false })),
            catchError(() => of({ page: null, failed: true })),
          );
        }),
      )),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(({ page, failed }) => {
      if (page) {
        this.result = page;
      }
      this.loading = false;
      this.loadError = failed;
      this.changeDetector.markForCheck();
    });
  }

  protected get status(): StatusFilter {
    return this.filters.active === null ? 'ALL' : this.filters.active ? 'ACTIVE' : 'DEACTIVATED';
  }

  protected get filtered(): boolean {
    return this.filters.search.trim() !== '' || this.filters.role !== '' || this.filters.active !== null;
  }

  protected searchChanged(search: string): void {
    this.filters = { ...this.filters, search, page: 0 };
    this.reloads.next({ typing: true });
  }

  protected roleChanged(role: string): void {
    this.filters = { ...this.filters, role: role as Role | '', page: 0 };
    this.reloads.next({ typing: false });
  }

  protected statusChanged(status: string): void {
    const active = status === 'ACTIVE' ? true : status === 'DEACTIVATED' ? false : null;
    this.filters = { ...this.filters, active, page: 0 };
    this.reloads.next({ typing: false });
  }

  protected goTo(page: number): void {
    this.filters = { ...this.filters, page };
    this.reloads.next({ typing: false });
  }

  protected clearFilters(): void {
    this.filters = { search: '', role: '', active: null, page: 0 };
    this.reloads.next({ typing: false });
  }

  protected load(): void {
    this.reloads.next({ typing: false });
  }
}
