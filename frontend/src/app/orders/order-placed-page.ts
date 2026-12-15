import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { Order, OrderService, OrderStatus, Store } from './order.service';
import { OrderTracker, TrackerStep } from './order-tracker';

const TRACKER_STEPS: Partial<Record<OrderStatus, TrackerStep>> = {
  SUBMITTED: 'submitted',
  REVIEWED: 'reviewed',
  APPROVED: 'approved',
  IN_PRODUCTION: 'inProduction',
  READY: 'ready',
};

/**
 * The confirmation once the order is placed (ROL-29, Figma NS-S6b): its order number (BR-17), that it is Submitted
 * and can no longer be changed, its status and where it is picked up. Two parts of the frame wait for their tickets:
 * "Track my order" for the tracking page (ROL-53) and "We emailed you a confirmation" for the email (ROL-33).
 */
@Component({
  selector: 'app-order-placed-page',
  imports: [OrderTracker, RouterLink],
  templateUrl: './order-placed-page.html',
  styleUrl: './order-placed-page.css',
})
export class OrderPlacedPage implements OnInit {
  private readonly ordersApi = inject(OrderService);

  /** The order id, from the route (/orders/:id/placed). */
  private readonly orderId = Number(inject(ActivatedRoute).snapshot.paramMap.get('id'));

  protected readonly order = signal<Order | null>(null);
  protected readonly store = signal<Store | null>(null);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<'not_found' | 'failed' | null>(null);
  /**
   * Any order past DRAFT is placed, even one without a number (placed before ROL-29). The same rule as the pick-up
   * step, so the two pages never send the client back and forth (ROL-29 review).
   */
  protected readonly placed = computed(() => {
    const order = this.order();
    return !!order && order.status !== 'DRAFT';
  });
  /** The step the tracker shows for the order's status. */
  protected readonly step = computed(() => TRACKER_STEPS[this.order()?.status ?? 'SUBMITTED'] ?? 'submitted');

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.loadError.set(null);
    forkJoin({ order: this.ordersApi.find(this.orderId), stores: this.ordersApi.stores() }).subscribe({
      next: ({ order, stores }) => {
        this.order.set(order);
        this.store.set(stores.find((store) => store.id === order.pickUpStoreId) ?? null);
        this.loading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.loadError.set(error.status === 404 ? 'not_found' : 'failed');
        this.loading.set(false);
      },
    });
  }
}
