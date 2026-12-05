import { Component, ElementRef, Injector, afterNextRender, inject, signal, viewChild } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Account, HOME_BY_ROLE, roleLabel } from './auth/account';
import { AccountService } from './auth/account.service';
import { LanguageSwitch } from './i18n/language-switch';

/** Shared shell: the top bar of every page (brand, language switch, and the user menu). */
@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, LanguageSwitch],
  templateUrl: './app.html',
  styleUrl: './app.css',
  host: { '(document:click)': 'closeWhenOutside($event)' },
})
export class App {
  private readonly accounts = inject(AccountService);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly injector = inject(Injector);
  private readonly menuButton = viewChild<ElementRef<HTMLButtonElement>>('menuButton');
  private readonly logOutItem = viewChild<ElementRef<HTMLButtonElement>>('logOutItem');

  protected readonly account = this.accounts.account;
  protected readonly signOutFailed = this.accounts.signOutFailed;
  protected readonly roleLabel = roleLabel;
  protected readonly menuOpen = signal(false);

  protected home(account: Account): string {
    return HOME_BY_ROLE[account.role];
  }

  protected seesCatalog(account: Account): boolean {
    return account.role === 'BUSINESS_CLIENT' || account.role === 'SALES_REPRESENTATIVE';
  }

  protected initials(name: string): string {
    return name
      .split(' ')
      .map((part) => part[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();
  }

  /** Opens the menu and puts the keyboard on its first item. */
  protected toggleMenu(): void {
    this.menuOpen.update((open) => !open);
    if (this.menuOpen()) {
      afterNextRender(() => this.logOutItem()?.nativeElement.focus(), { injector: this.injector });
    }
  }

  /** Escape gives the keyboard back to the menu button. */
  protected closeMenu(focusButton = false): void {
    if (!this.menuOpen()) {
      return;
    }
    this.menuOpen.set(false);
    if (focusButton) {
      this.menuButton()?.nativeElement.focus();
    }
  }

  protected closeWhenOutside(event: Event): void {
    const menu = this.host.nativeElement.querySelector('.user-menu');
    if (!menu?.contains(event.target as Node)) {
      this.closeMenu();
    }
  }

  /**
   * Tabbing out of the menu closes it, like Escape or a click elsewhere.
   * Focus that goes nowhere (Safari on a tap) is left to the click handler, otherwise the tap on "Log out" is lost.
   */
  protected closeWhenFocusLeaves(event: FocusEvent): void {
    const next = event.relatedTarget as Node | null;
    if (next && !(event.currentTarget as HTMLElement).contains(next)) {
      this.closeMenu();
    }
  }

  /** RM-ACC-02: ends the session; Auth0 brings the browser back to the login page. */
  protected logOut(): void {
    this.menuOpen.set(false);
    this.accounts.signOut();
  }
}
