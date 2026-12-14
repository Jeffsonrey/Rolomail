import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { AccountService } from './account.service';

/**
 * ROL-86: when any API call answers 403 ACCOUNT_DEACTIVATED, the account was deactivated while the person was
 * working. They are signed out, and the login page shows "Account deactivated". Other errors go on to the page.
 */
export const accessLostInterceptor: HttpInterceptorFn = (request, next) => {
  const accounts = inject(AccountService);
  return next(request).pipe(
    catchError((error: unknown) => {
      if (error instanceof HttpErrorResponse && error.status === 403 && error.error?.code === 'ACCOUNT_DEACTIVATED') {
        accounts.accessLost();
      }
      return throwError(() => error);
    }),
  );
};
