import { HttpClient } from '@angular/common/http';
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

/** One line of the audit log about an account, oldest first. */
export interface HistoryLine {
  occurredAt: string;
  actorEmail: string;
  action: 'ACCOUNT_CREATED' | 'ACCOUNT_UPDATED' | 'ACCOUNT_DEACTIVATED' | 'ACCOUNT_REACTIVATED' | string;
  details: string | null;
}

export interface AccountDetails extends CreatedAccount {
  companyName: string | null;
  history: HistoryLine[];
}

/** Account management for the Administrator (ROL-15, ROL-16). */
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

  list(): Observable<CreatedAccount[]> {
    return this.http.get<CreatedAccount[]>(this.url);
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
