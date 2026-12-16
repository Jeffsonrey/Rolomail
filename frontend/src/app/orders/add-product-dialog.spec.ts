import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, Subject, throwError } from 'rxjs';
import { Product } from '../products/product.service';
import { AddProductDialog } from './add-product-dialog';
import { Order, OrderService } from './order.service';

const polo: Product = {
  id: 4,
  name: 'Polo shirt',
  description: null,
  styleNumber: 'POLO-1',
  category: 'TOPS',
  basePrice: 24,
  imageUrl: '/api/products/4/image?v=1',
  embroideryPlace: 'FRONT_TOP_LEFT',
  sizes: [
    { name: 'L', extraPrice: 0, standardClientPrice: 24 },
    { name: '2XL', extraPrice: 4, standardClientPrice: 28 },
  ],
  colours: ['Navy', 'Black'],
  standardDiscount: 0,
  active: true,
};
const boots: Product = { ...polo, id: 6, name: 'Work boots', category: 'FOOTWEAR', embroideryPlace: 'NONE', colours: [] };

const draft: Order = {
  id: 12, status: 'DRAFT', orderNumber: null, submittedAt: null, companyId: 7, pickUpStoreId: null, itemCount: 1, items: [],
  createdAt: '2026-12-14T10:00:00Z', updatedAt: '2026-12-14T10:00:00Z',
};

function httpError(status: number, body: unknown): HttpErrorResponse {
  return new HttpErrorResponse({ status, error: body });
}

describe('AddProductDialog', () => {
  let openDraft: ReturnType<typeof vi.fn>;
  let addItem: ReturnType<typeof vi.fn>;

  function render(product = polo, orderId: number | null = null) {
    const fixture = TestBed.createComponent(AddProductDialog);
    fixture.componentRef.setInput('product', product);
    fixture.componentRef.setInput('orderId', orderId);
    const added: Order[] = [];
    let closed = 0;
    fixture.componentInstance.added.subscribe((order) => added.push(order));
    fixture.componentInstance.closed.subscribe(() => closed++);
    fixture.detectChanges();
    const element: HTMLElement = fixture.nativeElement;
    const refresh = () => fixture.detectChanges();
    const choose = (id: string, value: string) => {
      const field = element.querySelector<HTMLSelectElement | HTMLInputElement>(`#${id}`)!;
      field.value = value;
      field.dispatchEvent(new Event(field.tagName === 'SELECT' ? 'change' : 'input'));
      refresh();
    };
    const submit = () => {
      element.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
      refresh();
    };
    const error = (id: string) => element.querySelector(`#${id}-error`)?.textContent?.trim();
    return { element, refresh, choose, submit, error, added, closed: () => closed };
  }

  beforeEach(() => {
    openDraft = vi.fn().mockReturnValue(of(draft));
    addItem = vi.fn().mockReturnValue(of(draft));
    TestBed.configureTestingModule({
      imports: [AddProductDialog],
      providers: [{ provide: OrderService, useValue: { openDraft, addItem } }],
    });
  });

  it('opens as a modal window titled with the product and its price', () => {
    const { element } = render();

    const dialog = element.querySelector('dialog')!;
    expect(dialog.open).toBe(true);
    expect(element.querySelector('h2')?.textContent).toContain('Add Polo shirt');
    expect(element.querySelector('h2')?.textContent).toContain('24.00');
    const sizes = [...element.querySelectorAll('#item-size option')].map((option) => option.textContent?.trim());
    expect(sizes).toEqual(['Choose a size', 'L', '2XL + $4.00']);
  });

  // Criterion 1: the product is added with quantity, size, colour and notes.
  it('adds the product with size, colour, quantity and notes to the draft of the company', () => {
    const dialog = render();
    dialog.choose('item-size', '2XL');
    dialog.choose('item-colour', 'Navy');
    dialog.choose('item-quantity', '15');
    dialog.choose('item-notes', '  Logo 8 cm wide ');
    expect(dialog.element.querySelector('h2')?.textContent).toContain('28.00');

    dialog.submit();

    expect(openDraft).toHaveBeenCalled();
    expect(addItem).toHaveBeenCalledWith(12, {
      productId: 4, size: '2XL', colour: 'Navy', quantity: 15, notes: 'Logo 8 cm wide',
    });
    expect(dialog.added).toEqual([draft]);
    expect(dialog.closed()).toBe(1);
  });

  it('adds to the draft the page already has', () => {
    const dialog = render(boots, 30);
    dialog.choose('item-size', 'L');
    dialog.submit();

    expect(openDraft).not.toHaveBeenCalled();
    expect(addItem).toHaveBeenCalledWith(30, { productId: 6, size: 'L', colour: null, quantity: 1, notes: null });
  });

  // Criterion 2 (BR-20): the place is shown and cannot be changed.
  it('shows the embroidery place as text with the diagram, with no field to change it', () => {
    const { element } = render();

    expect(element.querySelector('[data-testid="embroidery-place"]')?.textContent).toBe("Front top left, set by L'Équipeur");
    expect(element.querySelector('app-placement-diagram figure')).not.toBeNull();
    expect(element.textContent).toContain('It cannot be changed.');
    const fields = [...element.querySelectorAll('input, select, textarea')].map((field) => field.id);
    expect(fields).toEqual(['item-size', 'item-colour', 'item-quantity', 'item-notes']);
  });

  it('says when a product has no embroidery and asks no colour when it has none', () => {
    const { element } = render(boots);

    expect(element.querySelector('[data-testid="embroidery-place"]')?.textContent).toBe('No embroidery');
    expect(element.querySelector('app-placement-diagram figure')).toBeNull();
    expect(element.querySelector('#item-colour')).toBeNull();
  });

  it('asks for a size and a colour before sending anything', () => {
    const dialog = render();
    dialog.submit();

    expect(dialog.error('item-size')).toContain('Choose a size.');
    expect(dialog.error('item-colour')).toContain('Choose a colour.');
    expect(dialog.element.querySelector('#item-size')?.getAttribute('aria-invalid')).toBe('true');
    expect(addItem).not.toHaveBeenCalled();

    dialog.choose('item-size', 'L');
    expect(dialog.error('item-size')).toBeUndefined();
  });

  it.each(['', '0', '1.5', '10000', 'abc'])('refuses the quantity "%s"', (quantity) => {
    const dialog = render(boots);
    dialog.choose('item-size', 'L');
    dialog.choose('item-quantity', quantity);
    dialog.submit();

    expect(dialog.error('item-quantity')).toBe('Enter a whole number from 1 to 9999.');
    expect(addItem).not.toHaveBeenCalled();
  });

  it('refuses notes longer than 500 characters', () => {
    const dialog = render(boots);
    dialog.choose('item-size', 'L');
    const notes = dialog.element.querySelector<HTMLInputElement>('#item-notes')!;
    expect(notes.maxLength).toBe(500);
    notes.removeAttribute('maxlength');
    dialog.choose('item-notes', 'a'.repeat(501));
    dialog.submit();

    expect(dialog.error('item-notes')).toBe('Notes must be 500 characters or fewer.');
    expect(addItem).not.toHaveBeenCalled();
  });

  // Criterion 3 (BR-13): the server refuses an inactive product.
  it('says the product is no longer available when the server refuses it', () => {
    addItem.mockReturnValue(throwError(() => httpError(400, { code: 'product_inactive', fieldErrors: {} })));
    const dialog = render(boots, 12);
    dialog.choose('item-size', 'L');
    dialog.submit();

    expect(dialog.element.querySelector('[data-testid="add-error"]')?.textContent).toContain('no longer available');
    expect(dialog.added).toEqual([]);
    expect(dialog.closed()).toBe(0);
  });

  it('shows the reasons the server gives per field', () => {
    addItem.mockReturnValue(throwError(() =>
      httpError(400, { code: 'invalid_item', fieldErrors: { size: 'not_available', colour: 'not_available' } })));
    const dialog = render(polo, 12);
    dialog.choose('item-size', 'L');
    dialog.choose('item-colour', 'Navy');
    dialog.submit();

    expect(dialog.error('item-size')).toBe('This size is not available for this product.');
    expect(dialog.error('item-colour')).toBe('This colour is not available for this product.');
  });

  it('says when adding failed for another reason', () => {
    openDraft.mockReturnValue(throwError(() => httpError(500, null)));
    const dialog = render(boots);
    dialog.choose('item-size', 'L');
    dialog.submit();

    expect(dialog.element.querySelector('[data-testid="add-error"]')?.textContent).toContain('Could not add the product');
  });

  it('closes without adding on Cancel or Escape', () => {
    const dialog = render();
    dialog.element.querySelector<HTMLButtonElement>('.button-secondary')!.click();
    expect(dialog.closed()).toBe(1);

    dialog.element.querySelector('dialog')!.dispatchEvent(new Event('cancel', { cancelable: true }));
    expect(dialog.closed()).toBe(2);
    expect(addItem).not.toHaveBeenCalled();
  });

  it('stays open on Cancel or Escape while the product is being saved', () => {
    const answer = new Subject<Order>();
    addItem.mockReturnValue(answer);
    const dialog = render();
    dialog.choose('item-size', 'L');
    dialog.choose('item-colour', 'Navy');
    dialog.submit();

    const cancel = dialog.element.querySelector<HTMLButtonElement>('.button-secondary')!;
    expect(cancel.disabled).toBe(true);
    dialog.element.querySelector('dialog')!.dispatchEvent(new Event('cancel', { cancelable: true }));
    expect(dialog.closed()).toBe(0);
    expect(dialog.element.querySelector('dialog')!.open).toBe(true);

    answer.next(draft);
    dialog.refresh();
    expect(dialog.added).toEqual([draft]);
    expect(dialog.closed()).toBe(1);
  });
});
