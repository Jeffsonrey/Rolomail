import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { accessLostInterceptor } from './access-lost.interceptor';
import { AccountService } from './account.service';

describe('accessLostInterceptor (ROL-86)', () => {
  let http: HttpClient;
  let server: HttpTestingController;
  let accessLost: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    accessLost = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([accessLostInterceptor])),
        provideHttpClientTesting(),
        { provide: AccountService, useValue: { accessLost } },
      ],
    });
    http = TestBed.inject(HttpClient);
    server = TestBed.inject(HttpTestingController);
  });

  afterEach(() => server.verify());

  function call(): { error: unknown } {
    const result: { error: unknown } = { error: null };
    http.get('/api/products/active').subscribe({ error: (error) => (result.error = error) });
    return result;
  }

  it('signs the person out when an API call answers ACCOUNT_DEACTIVATED, and still lets the page see the error', () => {
    const result = call();

    server.expectOne('/api/products/active').flush({ code: 'ACCOUNT_DEACTIVATED' }, { status: 403, statusText: 'Forbidden' });

    expect(accessLost).toHaveBeenCalledTimes(1);
    expect(result.error).toBeTruthy();
  });

  it.each([
    ['another role', 403, { code: 'FORBIDDEN' }],
    ['a missing page', 404, { code: 'order_not_found' }],
    ['a server error', 500, null],
  ])('leaves %s to the page', (_label, status, body) => {
    const result = call();

    server.expectOne('/api/products/active').flush(body, { status, statusText: 'Error' });

    expect(accessLost).not.toHaveBeenCalled();
    expect(result.error).toBeTruthy();
  });

  it('does nothing when the call works', () => {
    let answer: unknown;
    http.get('/api/products/active').subscribe((body) => (answer = body));

    server.expectOne('/api/products/active').flush([]);

    expect(answer).toEqual([]);
    expect(accessLost).not.toHaveBeenCalled();
  });
});
