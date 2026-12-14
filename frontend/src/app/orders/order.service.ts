import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

/** A franchise store the client can pick an order up in (GET /api/stores, ROL-28). */
export interface Store {
  id: number;
  name: string;
  street: string;
  city: string;
  postalCode: string;
  phoneNumber: string;
}

/** An order as the Business Client sees it (ROL-26). */
export interface Order {
  id: number;
  status: 'DRAFT';
  companyId: number;
  pickUpStoreId: number | null;
  itemCount: number;
  createdAt: string;
  updatedAt: string;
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

  /** The server refuses no store (store_required) and a store that is not one of the six (store_not_found). */
  choosePickUpStore(orderId: number, storeId: number | null): Observable<Order> {
    return this.http.put<Order>(`/api/orders/${orderId}/pick-up-store`, { storeId });
  }
}
