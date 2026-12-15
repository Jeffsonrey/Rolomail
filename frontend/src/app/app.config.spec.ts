import { TestBed } from '@angular/core/testing';
import { AuthConfigService } from '@auth0/auth0-angular';
import { appConfig } from './app.config';

describe('Auth0 API routes', () => {
  it('keeps guest requests public and attaches tokens only to protected API routes', () => {
    TestBed.configureTestingModule({ providers: appConfig.providers });
    const rule = TestBed.inject(AuthConfigService).httpInterceptor?.allowedList?.[0];
    if (!rule || typeof rule === 'string' || !rule.uriMatcher) {
      throw new Error('Expected a configured Auth0 API route matcher');
    }
    expect(rule.uriMatcher('/api/account-requests')).toBe(false);
    expect(rule.uriMatcher('/api/auth/password-reset')).toBe(false);
    expect(rule.uriMatcher('/api/accounts')).toBe(true);
    expect(rule.uriMatcher('/i18n/fr.json')).toBe(false);
  });
});
