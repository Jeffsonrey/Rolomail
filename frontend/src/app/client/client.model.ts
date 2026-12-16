import type { OrderStatus } from '../orders/order.service';

export type PriceLevel = 'STANDARD' | 'NEGOTIATED';

export interface Client {
  id: number;
  companyName: string;
  contactName: string;
  email: string;
  phoneNumber: string;
  street: string;
  city: string;
  province: string;
  postalCode: string;
  description: string | null;
  priceLevel: PriceLevel;
  approvedCredit: number | null;
  latitude: number | null;
  longitude: number | null;
  geocodingWarning: boolean;
}

export interface NegotiatedPrice {
  productId: number;
  amount: number;
}

export interface ClientOrderSummary {
  id: number;
  orderNumber: string | null;
  status: OrderStatus;
  createdAt: string;
  submittedAt: string | null;
}

export interface ClientDetail extends Client {
  orders: ClientOrderSummary[];
}

export interface CompanyPerson {
  name: string;
  email: string;
}

export interface ClientRequest {
  companyName: string;
  contactName: string;
  email: string;
  phoneNumber: string;
  street: string;
  city: string;
  province: string;
  postalCode: string;
  description: string | null;
  approvedCredit: number | null;
  priceLevel?: PriceLevel;
}

export interface ClientApiError {
  code: string;
  fieldErrors: Record<string, string>;
}

export type CompanyContactRequest = Pick<Client,
  'contactName' | 'email' | 'phoneNumber' | 'street' | 'city' | 'province' | 'postalCode'> & {
  expectedCompanyId: number;
  expectedVersion: string;
};

export type CompanyContact = Omit<CompanyContactRequest, 'expectedCompanyId' | 'expectedVersion'> & {
  id: number;
  version: string;
  companyName: string;
  geocodingWarning: boolean;
};
