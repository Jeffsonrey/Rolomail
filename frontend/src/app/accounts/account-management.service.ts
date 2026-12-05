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

/** Account management for the Administrator (ROL-15). */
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
}
