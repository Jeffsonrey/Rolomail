import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { roleLabel } from '../auth/account';
import { AccountManagementService, CreatedAccount } from './account-management.service';

/** Every account, active or deactivated, so the Administrator can open one (ROL-16). */
@Component({
  selector: 'app-account-list-page',
  imports: [RouterLink],
  templateUrl: './account-list-page.html',
  styleUrl: './account-list-page.css',
})
export class AccountListPage implements OnInit {
  private readonly accounts = inject(AccountManagementService);
  private readonly changeDetector = inject(ChangeDetectorRef);

  protected list: CreatedAccount[] = [];
  protected loading = true;
  protected loadError = false;
  protected readonly roleLabel = roleLabel;

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    this.loading = true;
    this.loadError = false;
    this.accounts.list().subscribe({
      next: (accounts) => {
        this.list = accounts;
        this.loading = false;
        this.changeDetector.markForCheck();
      },
      error: () => {
        this.loading = false;
        this.loadError = true;
        this.changeDetector.markForCheck();
      },
    });
  }
}
