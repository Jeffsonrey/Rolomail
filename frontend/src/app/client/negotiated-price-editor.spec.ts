import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { NegotiatedPriceEditor } from './negotiated-price-editor';

describe('NegotiatedPriceEditor', () => {
  let fixture: ComponentFixture<NegotiatedPriceEditor>;
  let http: HttpTestingController;
  const url = '/api/clients/8/negotiated-prices';
  const products = [
    { id: 1, name: 'Polo shirt', basePrice: 24, active: true },
    { id: 2, name: 'Work boots', basePrice: 129, active: false },
  ];

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(NegotiatedPriceEditor);
    fixture.componentRef.setInput('clientId', 8);
    fixture.componentRef.setInput('companyName', 'Acme');
    fixture.detectChanges();
  });
  afterEach(() => http.verify());

  function load(): void {
    http.expectOne('/api/products').flush(products);
    http.expectOne(url).flush([{ productId: 1, amount: 21.5 }, { productId: 2, amount: 115 }]);
    fixture.detectChanges();
  }
  function button(text: string): HTMLButtonElement {
    return [...fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>]
      .find(node => node.textContent?.trim() === text)!;
  }
  function open(): void {
    const dialog = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement;
    dialog.showModal = () => dialog.setAttribute('open', '');
    dialog.close = () => dialog.removeAttribute('open');
    button('Edit negotiated prices').click();
    fixture.detectChanges();
  }
  function set(id: number, value: string): void {
    const input = fixture.nativeElement.querySelector(`#negotiated-price-${id}`) as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('input'));
  }
  function save(): void {
    fixture.nativeElement.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();
  }

  it('loads saved prices, saves a comma decimal and zero, and reopens with the saved values', () => {
    load(); open();
    expect(fixture.nativeElement.textContent).toContain('Negotiated prices for Acme');
    expect(fixture.nativeElement.querySelector('#negotiated-price-1').value).toBe('21.5');
    set(1, '20,75'); set(2, '0'); save();
    const request = http.expectOne(url);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({ prices: [{ productId: 1, amount: 20.75 }, { productId: 2, amount: 0 }] });
    expect(button('Cancel').disabled).toBe(true);
    const escape = new Event('cancel', { cancelable: true });
    fixture.nativeElement.querySelector('dialog').dispatchEvent(escape);
    expect(escape.defaultPrevented).toBe(true);
    request.flush(null, { status: 204, statusText: 'No Content' });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Negotiated prices saved.');
    expect(fixture.nativeElement.querySelector('dialog').hasAttribute('open')).toBe(false);
    open();
    expect(fixture.nativeElement.querySelector('#negotiated-price-1').value).toBe('20.75');
    expect(fixture.nativeElement.querySelector('#negotiated-price-2').value).toBe('0');
  });

  it('rejects negative prices and invalid precision without sending any update', () => {
    load(); open();
    set(1, '-0,01'); set(2, '1.001'); save();
    expect(fixture.nativeElement.textContent).toContain('Price cannot be below 0.');
    expect(fixture.nativeElement.textContent).toContain('up to two decimal places');
    http.expectNone(url);
    for (const invalid of ['text', '1e2', '100000000', 'Infinity']) {
      set(1, invalid); save(); http.expectNone(url);
    }
  });

  it('discards cancelled edits and removes only a blank override when saving', () => {
    load(); open(); set(1, '1'); button('Cancel').click(); open();
    expect(fixture.nativeElement.querySelector('#negotiated-price-1').value).toBe('21.5');
    set(1, ' '); save();
    const request = http.expectOne(url);
    expect(request.request.body).toEqual({ prices: [{ productId: 2, amount: 115 }] });
    request.flush(null);
  });

  it('keeps edits and the old summary after a failed save and allows retry', () => {
    load(); open(); set(1, '19'); save();
    http.expectOne(url).flush({}, { status: 500, statusText: 'Error' });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Your changes are still here');
    expect(fixture.nativeElement.querySelector('dialog').hasAttribute('open')).toBe(true);
    expect(fixture.nativeElement.querySelector('#negotiated-price-1').value).toBe('19');
    expect(fixture.nativeElement.querySelector('.price-summary').textContent).toContain('21.50');
    save(); http.expectOne(url).flush(null);
  });

  it('blocks editing when loading fails and retries both reads', () => {
    http.expectOne('/api/products').flush(products);
    http.expectOne(url).flush({}, { status: 500, statusText: 'Error' });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('could not be loaded');
    expect(fixture.nativeElement.querySelector('dialog')).toBeNull();
    button('Try again').click(); load();
    expect(button('Edit negotiated prices').disabled).toBe(false);
  });

  it('explains an empty catalog and opens the editor after products are added and reloaded', () => {
    http.expectOne('/api/products').flush([]);
    http.expectOne(url).flush([]);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Add a product before setting negotiated prices.');
    expect(fixture.nativeElement.querySelector('a').getAttribute('href')).toBe('/products/new');
    expect(button('Edit negotiated prices')).toBeUndefined();
    button('Reload products').click();
    http.expectOne('/api/products').flush(products);
    http.expectOne(url).flush([]);
    fixture.detectChanges();
    expect(button('Edit negotiated prices').disabled).toBe(false);
    open();
    expect(fixture.nativeElement.querySelector('#negotiated-price-1').value).toBe('');
    set(1, '20'); save();
    const request = http.expectOne(url);
    expect(request.request.body).toEqual({ prices: [{ productId: 1, amount: 20 }] });
    request.flush(null);
  });

  it('allows the first override when products exist but no prices have been saved', () => {
    http.expectOne('/api/products').flush(products);
    http.expectOne(url).flush([]);
    fixture.detectChanges();
    open(); set(1, '0'); save();
    const request = http.expectOne(url);
    expect(request.request.body).toEqual({ prices: [{ productId: 1, amount: 0 }] });
    request.flush(null);
  });
});
