import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { forkJoin } from 'rxjs';
import { AccountService } from '../auth/account.service';
import { OrderService, Store } from './order.service';

type SaveError = 'store_required' | 'store_not_found' | 'failed';

/**
 * Step 3 of placing an order: the pick-up store (ROL-28, Figma NS-S5b and NS-E2). The six stores come in a
 * fixed order for now; the nearest store first comes with ROL-61, and placing the order with ROL-29.
 */
@Component({
  selector: 'app-order-pickup-page',
  templateUrl: './order-pickup-page.html',
  styleUrl: './order-pickup-page.css',
})
export class OrderPickupPage implements OnInit {
  private readonly ordersApi = inject(OrderService);
  private readonly accounts = inject(AccountService);

  /** The draft id, from the route (/orders/:id/pickup). */
  private readonly orderId = Number(inject(ActivatedRoute).snapshot.paramMap.get('id'));

  /** A Business Client no administrator has linked to a company cannot order yet (ROL-26). */
  protected readonly hasNoCompany = !this.accounts.account()?.companyId;
  protected readonly stores = signal<Store[]>([]);
  protected readonly selectedStoreId = signal<number | null>(null);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<'not_found' | 'failed' | null>(null);
  protected readonly saving = signal(false);
  protected readonly saveError = signal<SaveError | null>(null);
  protected readonly savedStore = signal<Store | null>(null);
  protected readonly storeMissing = computed(() => this.saveError() === 'store_required');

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
        this.stores.set(stores);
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
    this.saveError.set(null);
    this.savedStore.set(null);
  }

  /** BR-19: no store, no order. Checked here for a quick answer, and again by the server. */
  protected submit(): void {
    this.savedStore.set(null);
    const storeId = this.selectedStoreId();
    if (storeId === null) {
      this.saveError.set('store_required');
      return;
    }
    this.saving.set(true);
    this.saveError.set(null);
    this.ordersApi.choosePickUpStore(this.orderId, storeId).subscribe({
      next: (order) => {
        this.savedStore.set(this.stores().find((store) => store.id === order.pickUpStoreId) ?? null);
        this.saving.set(false);
      },
      error: (error: HttpErrorResponse) => {
        const code = error.error?.code;
        this.saveError.set(code === 'store_required' || code === 'store_not_found' ? code : 'failed');
        this.saving.set(false);
      },
    });
  }
}
