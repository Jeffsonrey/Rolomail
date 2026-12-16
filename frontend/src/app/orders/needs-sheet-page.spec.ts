import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { AccountService } from '../auth/account.service';
import { NeedsSheetPage } from './needs-sheet-page';
import { Order, OrderItem, OrderService } from './order.service';

const item = (id: number, overrides: Partial<OrderItem>): OrderItem => ({
  id, productId: 4, productName: 'Polo shirt', category: 'TOPS', imageUrl: '/api/products/4/image?v=1',
  size: 'L', colour: 'Navy', quantity: 15, notes: null, embroideryPlace: 'FRONT_TOP_LEFT', ...overrides,
});

const draft: Order = {
  id: 12, status: 'DRAFT', orderNumber: null, submittedAt: null, companyId: 7, pickUpStoreId: null, itemCount: 2,
  items: [
    item(1, { productName: 'Cap', category: 'ACCESSORIES', size: 'One size', colour: 'Black', quantity: 25, embroideryPlace: 'BIG_FRONT' }),
    item(2, { notes: 'Logo 8 cm wide' }),
  ],
  createdAt: '2026-12-14T10:00:00Z', updatedAt: '2026-12-14T10:00:00Z',
};

describe('NeedsSheetPage', () => {
  let currentDraft: ReturnType<typeof vi.fn>;
  let companyId: number | null;

  function render() {
    const fixture = TestBed.createComponent(NeedsSheetPage);
    fixture.detectChanges();
    const element: HTMLElement = fixture.nativeElement;
    const items = () => [...element.querySelectorAll('[data-testid="needs-sheet-item"]')];
    return { element, refresh: () => fixture.detectChanges(), items };
  }

  beforeEach(() => {
    companyId = 7;
    currentDraft = vi.fn().mockReturnValue(of(draft));
    TestBed.configureTestingModule({
      imports: [NeedsSheetPage],
      providers: [
        provideRouter([]),
        { provide: OrderService, useValue: { currentDraft } },
        { provide: AccountService, useValue: { account: () => ({ role: 'BUSINESS_CLIENT', companyId }) } },
      ],
    });
  });

  // Criterion 1: the client reopens the draft and sees its lines.
  it('reopens the draft with product, colour, size, quantity and notes of each line', () => {
    const { element, items } = render();

    expect(currentDraft).toHaveBeenCalled();
    expect(element.querySelector('#items-title')?.textContent).toBe('Items (2)');
    const [cap, polo] = items();
    const facts = (line: Element) => [...line.querySelectorAll('dd')].map((fact) => fact.textContent?.trim());
    expect(facts(cap)).toEqual(['Cap', 'Black', 'One size', '25', 'Big front']);
    expect(facts(polo)).toEqual(['Polo shirt', 'Navy', 'L', '15', 'Front top left', 'Logo 8 cm wide']);
    expect(element.querySelector('a[href="/orders/12/pickup"]')?.textContent).toBe('Continue to pickup');
  });

  // Criterion 2 (BR-20): the place is shown, read only, on the right garment.
  it('shows the embroidery place of each line as text and diagram only', () => {
    const { element, items } = render();

    const [cap, polo] = items();
    expect(cap.querySelector('.garment')?.getAttribute('src')).toBe('/placement/cap-front.svg');
    expect(polo.querySelector('.garment')?.getAttribute('src')).toBe('/placement/shirt-front.svg');
    expect(element.querySelectorAll('input, select, textarea')).toHaveLength(0);
    expect(element.textContent).not.toContain('Remove');
  });

  it('draws no diagram and no colour for a line without them', () => {
    currentDraft.mockReturnValue(of({
      ...draft, itemCount: 1, items: [item(3, { productName: 'Work boots', colour: null, embroideryPlace: 'NONE' })],
    }));
    const { items } = render();

    expect(items()[0].querySelector('app-placement-diagram')).toBeNull();
    expect(items()[0].textContent).toContain('—');
    expect(items()[0].textContent).toContain('No embroidery');
  });

  it('shows the empty needs sheet when the company has no draft yet', () => {
    currentDraft.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 404 })));
    const { element } = render();

    const empty = element.querySelector('[data-testid="empty-needs-sheet"]');
    expect(empty?.textContent).toContain('Your needs sheet is empty.');
    expect(empty?.querySelector('a')?.getAttribute('href')).toBe('/orders/new');
    expect(element.textContent).not.toContain('Continue to pickup');
  });

  it('shows the empty needs sheet for a draft without lines', () => {
    currentDraft.mockReturnValue(of({ ...draft, itemCount: 0, items: [] }));
    const { element } = render();

    expect(element.querySelector('[data-testid="empty-needs-sheet"]')).not.toBeNull();
  });

  it('offers to try again when the needs sheet cannot be loaded', () => {
    currentDraft.mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 500 })));
    const { element, refresh, items } = render();

    expect(element.textContent).toContain('Could not load your needs sheet.');
    element.querySelector<HTMLButtonElement>('.text-button')!.click();
    refresh();
    expect(items()).toHaveLength(2);
  });

  it('tells a client without a company to contact an administrator', () => {
    companyId = null;
    const { element } = render();

    expect(element.querySelector('[data-testid="no-company"]')).not.toBeNull();
    expect(currentDraft).not.toHaveBeenCalled();
  });
});
