import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { of, throwError } from 'rxjs';
import { LanguageService } from '../i18n/language.service';
import { EstimatePage } from './estimate-page';
import { Estimate, EstimateService } from './estimate.service';

/** The Standard estimate of the System Document (Figma BL-S3c): $1,412.47. */
const sample: Estimate = {
  id: 3, orderId: 7, companyName: 'Les Entreprises Gagné', status: 'DRAFT',
  lines: [
    { id: 1, type: 'PRODUCT', description: 'Polo shirt (M)', quantity: 30, unitPrice: 24, discountPercent: 10, lineTotal: 720 },
    { id: 2, type: 'PRODUCT', description: 'Work jacket (L)', quantity: 10, unitPrice: 45, discountPercent: 10, lineTotal: 450 },
    { id: 3, type: 'EMBROIDERY', description: 'Embroidery', quantity: 30, unitPrice: 6.5, discountPercent: 10, lineTotal: 195 },
  ],
  subtotal: 1365, productDiscountPercent: 10, productDiscountAmount: 117, embroideryDiscountPercent: 10,
  embroideryDiscountAmount: 19.5, subtotalAfterDiscounts: 1228.5, gstAmount: 61.43, qstAmount: 122.54,
  totalAmount: 1412.47, createdAt: '2026-12-13T15:00:00Z',
};

const refused = (status: number, code: string) => throwError(() => new HttpErrorResponse({ status, error: { code } }));

describe('EstimatePage', () => {
  let api: { latest: ReturnType<typeof vi.fn>; generate: ReturnType<typeof vi.fn> };

  function render(): ComponentFixture<EstimatePage> {
    const fixture = TestBed.createComponent(EstimatePage);
    fixture.detectChanges();
    return fixture;
  }

  const text = (fixture: ComponentFixture<EstimatePage>): string =>
    fixture.nativeElement.textContent.replace(/\s+/g, ' ');

  /** Each table row and each totals row, its cells joined by a space. */
  const rows = (fixture: ComponentFixture<EstimatePage>): string[] =>
    [...fixture.nativeElement.querySelectorAll('tr, .totals > div')].map((row: Element) =>
      [...row.children].map((cell) => cell.textContent?.trim()).join(' '));

  function clickGenerate(fixture: ComponentFixture<EstimatePage>): void {
    fixture.nativeElement.querySelector('button').click();
    fixture.detectChanges();
  }

  beforeEach(() => {
    api = { latest: vi.fn().mockReturnValue(of(sample)), generate: vi.fn() };
    TestBed.configureTestingModule({
      imports: [EstimatePage],
      providers: [
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ orderId: '7' }) } } },
        { provide: EstimateService, useValue: api },
        { provide: LanguageService, useValue: { current: 'en' } },
      ],
    });
  });

  it('shows the lines, both discounts, the subtotal after discounts and the taxes', () => {
    const fixture = render();

    expect(api.latest).toHaveBeenCalledWith(7);
    const page = text(fixture);
    expect(page).toContain('Order #7');
    expect(page).toContain('Les Entreprises Gagné');
    expect(page).toContain('Draft');
    expect(rows(fixture)).toEqual([
      'Description Qty Unit price Total',
      'Polo shirt (M) 30 $24.00 $720.00',
      'Work jacket (L) 10 $45.00 $450.00',
      'Embroidery 30 $6.50 $195.00',
      'Subtotal $1,365.00',
      'Product discount (10%) -$117.00',
      'Embroidery discount (10%) -$19.50',
      'Subtotal after discounts $1,228.50',
      'GST (5%) $61.43',
      'QST (9.975%) $122.54',
      'Total $1,412.47',
    ]);
    expect(fixture.nativeElement.querySelector('[data-testid="estimate-total"]').textContent).toBe('$1,412.47');
  });

  it('shows "Product discount" without a percentage when the products have different discounts', () => {
    api.latest.mockReturnValue(of({ ...sample, productDiscountPercent: null }));

    expect(rows(render())).toContain('Product discount -$117.00');
  });

  it('offers to generate the estimate when the order has none, then shows it', () => {
    api.latest.mockReturnValue(refused(404, 'estimate_not_found'));
    api.generate.mockReturnValue(of(sample));
    const fixture = render();
    expect(text(fixture)).toContain('This order has no estimate yet.');

    clickGenerate(fixture);

    expect(api.generate).toHaveBeenCalledWith(7);
    expect(text(fixture)).toContain('Estimate generated.');
    expect(fixture.nativeElement.querySelector('[data-testid="estimate-total"]').textContent).toBe('$1,412.47');
  });

  it.each([
    ['order_not_reviewed', 'This order has not been reviewed yet.'],
    ['standard_client_only', 'This client has negotiated prices.'],
    ['order_empty', 'This order has no products'],
    ['size_not_priced', 'has no price for the ordered size.'],
    ['estimate_exists', 'This order already has an open estimate.'],
    ['order_not_found', 'This order does not exist.'],
    ['something_else', 'Could not generate the estimate.'],
  ])('explains a refused estimate (%s)', (code, message) => {
    api.latest.mockReturnValue(refused(404, 'estimate_not_found'));
    api.generate.mockReturnValue(refused(code === 'order_not_found' ? 404 : 409, code));
    const fixture = render();

    clickGenerate(fixture);

    expect(text(fixture)).toContain(message);
  });

  it('shows the open estimate when someone generated it first', () => {
    api.latest.mockReturnValueOnce(refused(404, 'estimate_not_found')).mockReturnValueOnce(of(sample));
    api.generate.mockReturnValue(refused(409, 'estimate_exists'));
    const fixture = render();

    clickGenerate(fixture);

    expect(api.latest).toHaveBeenCalledTimes(2);
    expect(text(fixture)).toContain('This order already had an open estimate, so here it is.');
    expect(fixture.nativeElement.querySelector('[data-testid="estimate-total"]').textContent).toBe('$1,412.47');
  });

  it('says when the order does not exist or the estimate could not be loaded', () => {
    api.latest.mockReturnValue(refused(404, 'order_not_found'));
    expect(text(render())).toContain('This order does not exist.');

    api.latest.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 500 })));
    expect(text(render())).toContain('Could not load the estimate.');
  });

  it('names every status and the conversion fee line', () => {
    api.latest.mockReturnValue(of({
      ...sample,
      status: 'SENT',
      lines: [...sample.lines, { id: 4, type: 'CONVERSION_FEE', description: 'x', quantity: 1, unitPrice: 50, discountPercent: 0, lineTotal: 50 }],
    }));
    const fixture = render();
    expect(text(fixture)).toContain('Sent');
    expect(text(fixture)).toContain('Logo conversion (DST)');

    for (const [status, label] of [['APPROVED', 'Approved'], ['DECLINED', 'Declined']] as const) {
      api.latest.mockReturnValue(of({ ...sample, status }));
      expect(render().nativeElement.querySelector('[data-testid="estimate-status"]').textContent).toBe(label);
    }
  });
});
