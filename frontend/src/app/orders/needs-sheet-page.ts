import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AccountService } from '../auth/account.service';
import { isEmbroidered, placeName } from './embroidery-place';
import { Order, OrderItem, OrderService } from './order.service';
import { PlacementDiagram } from './placement-diagram';

/**
 * Step 2 of an order (Figma NS-S4 and NS-E1, ROL-74): the client reopens the company's needs sheet and checks its
 * lines. The embroidery place is shown, read only (BR-20). Logo (ROL-27), editing and removing lines (ROL-30) and
 * the message for the store are not part of this ticket.
 */
@Component({
  selector: 'app-needs-sheet-page',
  imports: [PlacementDiagram, RouterLink],
  templateUrl: './needs-sheet-page.html',
  styleUrl: './needs-sheet-page.css',
})
export class NeedsSheetPage implements OnInit {
  private readonly ordersApi = inject(OrderService);
  private readonly accounts = inject(AccountService);

  /** A Business Client no administrator has linked to a company cannot order yet (ROL-26). */
  protected readonly hasNoCompany = !this.accounts.account()?.companyId;
  /** Null when the company has no draft yet: the page then shows the empty needs sheet. */
  protected readonly draft = signal<Order | null>(null);
  protected readonly loading = signal(true);
  protected readonly loadError = signal(false);

  ngOnInit(): void {
    if (this.hasNoCompany) {
      this.loading.set(false);
      return;
    }
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.loadError.set(false);
    this.ordersApi.currentDraft().subscribe({
      next: (order) => {
        this.draft.set(order);
        this.loading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.draft.set(null);
        this.loadError.set(error.status !== 404);
        this.loading.set(false);
      },
    });
  }

  protected embroidered(item: OrderItem): boolean {
    return isEmbroidered(item.embroideryPlace);
  }

  protected place(item: OrderItem): string {
    return placeName(item.embroideryPlace);
  }
}
