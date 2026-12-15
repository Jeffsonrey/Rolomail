import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Observable, forkJoin, of, switchMap, tap } from 'rxjs';
import { AccountService } from '../auth/account.service';
import { Order, OrderService, Store } from './order.service';

type PlaceError =
  | 'store_required'
  | 'store_not_found'
  | 'order_empty'
  | 'order_already_placed'
  | 'order_not_draft'
  | 'failed';

const KNOWN_ERRORS: PlaceError[] = [
  'store_required',
  'store_not_found',
  'order_empty',
  'order_already_placed',
  'order_not_draft',
];

/**
 * Step 3 of placing an order: the pick-up store (ROL-28, Figma NS-S5b and NS-E2), then Place order (ROL-29). The
 * button keeps the chosen store on the draft, places it and opens the confirmation with the order number. The six
 * stores come in a fixed order for now; the nearest store first comes with ROL-61.
 */
@Component({
  selector: 'app-order-pickup-page',
  imports: [RouterLink],
  templateUrl: './order-pickup-page.html',
  styleUrl: './order-pickup-page.css',
})
export class OrderPickupPage implements OnInit {
  private readonly ordersApi = inject(OrderService);
  private readonly accounts = inject(AccountService);
  private readonly router = inject(Router);

  /** The draft id, from the route (/orders/:id/pickup). */
  private readonly orderId = Number(inject(ActivatedRoute).snapshot.paramMap.get('id'));
  /** The store the server already keeps on the draft: placing it again does not resend it. */
  private keptStoreId: number | null = null;

  /** A Business Client no administrator has linked to a company cannot order yet (ROL-26). */
  protected readonly hasNoCompany = !this.accounts.account()?.companyId;
  protected readonly stores = signal<Store[]>([]);
  protected readonly selectedStoreId = signal<number | null>(null);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<'not_found' | 'failed' | null>(null);
  protected readonly placing = signal(false);
  protected readonly placeError = signal<PlaceError | null>(null);
  /** The number the order already has, when the server refuses to place it twice. */
  protected readonly existingNumber = signal<string | null>(null);
  protected readonly storeMissing = computed(() => this.placeError() === 'store_required');

  ngOnInit(): void {
    if (this.hasNoCompany) {
      this.loading.set(false);
      return;
    }
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.loadError.set(null);
    forkJoin({ stores: this.ordersApi.stores(), order: this.ordersApi.find(this.orderId) }).subscribe({
      next: ({ stores, order }) => {
        if (order.status !== 'DRAFT') {
          // A placed order cannot be changed (ROL-29): show its confirmation instead.
          this.showConfirmation(order);
          return;
        }
        this.stores.set(stores);
        this.keptStoreId = order.pickUpStoreId;
        this.selectedStoreId.set(order.pickUpStoreId);
        this.loading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.loadError.set(error.status === 404 ? 'not_found' : 'failed');
        this.loading.set(false);
      },
    });
  }

  protected select(storeId: number): void {
    this.selectedStoreId.set(storeId);
    this.placeError.set(null);
  }

  /**
   * BR-19: no store, no order; checked here for a quick answer, and again by the server, with BR-01 (no items).
   * The store is saved first when it changed, then the draft is placed.
   */
  protected placeOrder(): void {
    const storeId = this.selectedStoreId();
    if (storeId === null) {
      this.placeError.set('store_required');
      return;
    }
    this.placing.set(true);
    this.placeError.set(null);
    const keepStore: Observable<unknown> =
      storeId === this.keptStoreId
        ? of(null)
        : this.ordersApi.choosePickUpStore(this.orderId, storeId).pipe(tap(() => (this.keptStoreId = storeId)));
    keepStore.pipe(switchMap(() => this.ordersApi.placeOrder(this.orderId))).subscribe({
      next: (order) => this.showConfirmation(order),
      error: (error: HttpErrorResponse) => {
        const code = error.error?.code;
        this.placeError.set(KNOWN_ERRORS.includes(code) ? code : 'failed');
        this.existingNumber.set(error.error?.fieldErrors?.orderNumber ?? null);
        this.placing.set(false);
      },
    });
  }

  private showConfirmation(order: Order): void {
    void this.router.navigate(['/orders', order.id, 'placed'], { replaceUrl: true });
  }
}
