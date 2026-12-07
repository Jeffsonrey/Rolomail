import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

export interface PasswordResetResponse {
  message: string;
}

@Injectable({ providedIn: 'root' })
export class PasswordResetService {
  private readonly http = inject(HttpClient);

  requestReset(email: string) {
    return this.http.post<PasswordResetResponse>('/api/auth/password-reset', { email });
  }
}
