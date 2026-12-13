import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Role } from '../auth/account';

/** A company a Business Client account can be linked to. */
export interface CompanyOption {
  id: number;
  name: string;
}

export interface CreateAccountRequest {
  name: string;
  email: string;
  role: Role;
  clientId: number | null;
}

export interface CreatedAccount {
  id: number;
  name: string;
  email: string;
  role: Role;
  active: boolean;
  clientId: number | null;
}

/** The changes the Administrator can make to an account (ROL-16). The email stays. */
export interface UpdateAccountRequest {
  name: string;
  role: Role;
  clientId: number | null;
}

/**
 * One changed field of a history line (ROL-49). `role` values are role codes, `company` values are company names;
 * `from` is null for a new account or when there was no company.
 */
export interface HistoryChange {
  field: 'name' | 'role' | 'company' | string;
  from: string | null;
  to: string | null;
}

/** One line of the audit log about an account, oldest first. */
export interface HistoryLine {
  occurredAt: string;
  actorEmail: string;
  action: 'ACCOUNT_CREATED' | 'ACCOUNT_UPDATED' | 'ACCOUNT_DEACTIVATED' | 'ACCOUNT_REACTIVATED' | string;
  /** The text kept in the audit log, shown as is only when it could not be split into changes. */
  details: string | null;
  changes: HistoryChange[];
}

export interface AccountDetails extends CreatedAccount {
  companyName: string | null;
  history: HistoryLine[];
}

/** The filters of the account list (ROL-49). Empty values mean "any". `page` starts at 0. */
export interface AccountFilters {
  search: string;
  role: Role | '';
  active: boolean | null;
  page: number;
}

/** One page of the account list. */
export interface AccountPage {
  items: CreatedAccount[];
  page: number;
  size: number;
  totalItems: number;
  totalPages: number;
}

/** Account management for the Administrator (ROL-15, ROL-16, ROL-49). */
@Injectable({ providedIn: 'root' })
export class AccountManagementService {
  private readonly http = inject(HttpClient);
  private readonly url = '/api/accounts';

  companies(): Observable<CompanyOption[]> {
    return this.http.get<CompanyOption[]>(`${this.url}/companies`);
  }

  create(request: CreateAccountRequest): Observable<CreatedAccount> {
    return this.http.post<CreatedAccount>(this.url, request);
  }

  list(filters: AccountFilters): Observable<AccountPage> {
    let params = new HttpParams().set('page', filters.page);
    const search = filters.search.trim();
    if (search) {
      params = params.set('search', search);
    }
    if (filters.role) {
      params = params.set('role', filters.role);
    }
    if (filters.active !== null) {
      params = params.set('active', filters.active);
    }
    return this.http.get<AccountPage>(this.url, { params });
  }

  get(id: number): Observable<AccountDetails> {
    return this.http.get<AccountDetails>(`${this.url}/${id}`);
  }

  update(id: number, request: UpdateAccountRequest): Observable<AccountDetails> {
    return this.http.put<AccountDetails>(`${this.url}/${id}`, request);
  }

  setActive(id: number, active: boolean): Observable<AccountDetails> {
    return this.http.patch<AccountDetails>(`${this.url}/${id}/status`, { active });
  }
}
