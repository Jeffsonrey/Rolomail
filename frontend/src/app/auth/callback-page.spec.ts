import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { AuthService } from '@auth0/auth0-angular';
import { FakeAuth0 } from '../../testing/fake-auth0';
import { CallbackPage } from './callback-page';

describe('CallbackPage', () => {
  function render(address: string) {
    history.replaceState(null, '', address);
    TestBed.configureTestingModule({
      imports: [CallbackPage],
      providers: [provideRouter([]), { provide: AuthService, useValue: new FakeAuth0(false) }],
    });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const fixture = TestBed.createComponent(CallbackPage);
    fixture.detectChanges();
    return { page: fixture.nativeElement as HTMLElement, navigate };
  }

  afterEach(() => history.replaceState(null, '', '/'));

  it('waits for the Auth0 SDK when Auth0 sent an answer', () => {
    const { page, navigate } = render('/callback?code=abc&state=xyz');

    expect(page.textContent).toContain('Signing you in…');
    expect(navigate).not.toHaveBeenCalled();
  });

  it('goes home when opened without an Auth0 answer', () => {
    const { navigate } = render('/callback');

    expect(navigate).toHaveBeenCalledWith('/');
  });
});
