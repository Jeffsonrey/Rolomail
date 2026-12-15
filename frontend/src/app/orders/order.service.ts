import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, throwError } from 'rxjs';

/** A franchise store the client can pick an order up in (GET /api/stores, ROL-28). */
export interface Store {
  id: number;
  name: string;
  street: string;
  city: string;
  postalCode: string;
  phoneNumber: string;
}

/**
 * One line of the needs sheet (ROL-74). The embroidery place comes from the product: the client sees it but
 * cannot change it (BR-20).
 */
export interface OrderItem {
  id: number;
  productId: number;
  productName: string;
  /** Accessories are drawn as a cap in the placement diagram. */
  category: string;
  imageUrl: string;
  size: string;
  colour: string | null;
  quantity: number;
  notes: string | null;
  embroideryPlace: string;
}

/** Where an order is (UC-17). A placed order is SUBMITTED and can no longer be changed (ROL-29). */
export type OrderStatus = 'DRAFT' | 'SUBMITTED' | 'REVIEWED' | 'APPROVED' | 'IN_PRODUCTION' | 'READY';

/**
 * An order as the Business Client sees it (ROL-26), with the lines of its needs sheet (ROL-74). The order number
 * (ORD-2026-037, BR-17) and the submission date are set once it is placed (ROL-29).
 */
export interface Order {
  id: number;
  status: OrderStatus;
  orderNumber: string | null;
  companyId: number;
  pickUpStoreId: number | null;
  itemCount: number;
  items: OrderItem[];
  createdAt: string;
  updatedAt: string;
  submittedAt: string | null;
}

/** What the client sends to add a product (ROL-74). There is no embroidery place: the server takes the product's. */
export interface NewOrderItem {
  productId: number;
  size: string;
  colour: string | null;
  quantity: number;
  notes: string | null;
}

@Injectable({ providedIn: 'root' })
export class OrderService {
  private readonly http = inject(HttpClient);

  stores(): Observable<Store[]> {
    return this.http.get<Store[]>('/api/stores');
  }

  find(orderId: number): Observable<Order> {
    return this.http.get<Order>(`/api/orders/${orderId}`);
  }

  /** The needs sheet the company is preparing (ROL-74). The server answers 404 when there is none yet. */
  currentDraft(): Observable<Order> {
    return this.http.get<Order>('/api/orders/drafts/current');
  }

  /** Reopens the company's draft, or starts one when there is none yet, so a company keeps a single needs sheet. */
  openDraft(): Observable<Order> {
    return this.currentDraft().pipe(
      catchError((error: HttpErrorResponse) =>
        error.status === 404 ? this.http.post<Order>('/api/orders/drafts', null) : throwError(() => error),
      ),
    );
  }

  /**
   * Adds a product to the draft (ROL-74). The server checks everything again and refuses an inactive product
   * (product_inactive) or a wrong field (invalid_item, with one reason per field).
   */
  addItem(orderId: number, item: NewOrderItem): Observable<Order> {
    return this.http.post<Order>(`/api/orders/${orderId}/items`, item);
  }

  /** The server refuses no store (store_required) and a store that is not one of the six (store_not_found). */
  choosePickUpStore(orderId: number, storeId: number | null): Observable<Order> {
    return this.http.put<Order>(`/api/orders/${orderId}/pick-up-store`, { storeId });
  }

  /**
   * Places the draft (ROL-29): it becomes SUBMITTED with its order number. The server refuses a draft without items
   * (order_empty), without a store (store_required) or placed already (order_already_placed, with its number).
   */
  placeOrder(orderId: number): Observable<Order> {
    return this.http.post<Order>(`/api/orders/${orderId}/place`, null);
  }
}
