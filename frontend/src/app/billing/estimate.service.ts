import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

export type EstimateLineType = 'PRODUCT' | 'EMBROIDERY' | 'CONVERSION_FEE';

/** One line, at the price before the discount (ROL-75). */
export interface EstimateLine {
  id: number;
  type: EstimateLineType;
  description: string;
  quantity: number;
  unitPrice: number;
  discountPercent: number;
  lineTotal: number;
}

/**
 * An estimate and its amounts, calculated by the backend (BR-04). `productDiscountPercent` is null when the products
 * have different standard discounts.
 */
export interface Estimate {
  id: number;
  orderId: number;
  companyName: string;
  status: 'DRAFT' | 'SENT' | 'APPROVED' | 'DECLINED';
  lines: EstimateLine[];
  subtotal: number;
  productDiscountPercent: number | null;
  productDiscountAmount: number;
  embroideryDiscountPercent: number;
  embroideryDiscountAmount: number;
  subtotalAfterDiscounts: number;
  gstAmount: number;
  qstAmount: number;
  totalAmount: number;
  createdAt: string;
}

/** Billing Controller: the estimate of an order. Only a Sales Representative calls it. */
@Injectable({ providedIn: 'root' })
export class EstimateService {
  private readonly http = inject(HttpClient);

  /** The latest estimate of the order; 404 `estimate_not_found` when there is none yet. */
  latest(orderId: number): Observable<Estimate> {
    return this.http.get<Estimate>(`/api/orders/${orderId}/estimate`);
  }

  /** Generates the standard estimate of a reviewed order; 409 with a code when it is refused. */
  generate(orderId: number): Observable<Estimate> {
    return this.http.post<Estimate>(`/api/orders/${orderId}/estimate`, null);
  }
}
