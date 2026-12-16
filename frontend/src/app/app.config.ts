import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { authHttpInterceptorFn, provideAuth0 } from '@auth0/auth0-angular';
import { environment } from '../environments/environment';
import { routes } from './app.routes';
import { accessLostInterceptor } from './auth/access-lost.interceptor';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    provideAuth0({
      domain: environment.auth0.domain,
      clientId: environment.auth0.clientId,
      authorizationParams: {
        redirect_uri: `${window.location.origin}/callback`,
        audience: environment.auth0.audience,
      },
      // Switching the language reloads the page; the session must survive it.
      cacheLocation: 'localstorage',
      useRefreshTokens: true,
      errorPath: '/login',
      // Adds "Authorization: Bearer <token>" to every call to our API.
      httpInterceptor: { allowedList: [{ uriMatcher: (uri) =>
        uri.startsWith('/api/') && !['/api/auth/password-reset', '/api/account-requests'].includes(uri) }] },
    }),
    // The account can be deactivated while the person works: any API call can then sign them out (ROL-86).
    provideHttpClient(withInterceptors([authHttpInterceptorFn, accessLostInterceptor])),
  ],
};
