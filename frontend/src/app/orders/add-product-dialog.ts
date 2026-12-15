import { HttpErrorResponse } from '@angular/common/http';
import { AfterViewInit, Component, ElementRef, computed, inject, input, output, signal, viewChild } from '@angular/core';
import { switchMap } from 'rxjs';
import { CadCurrencyPipe } from '../i18n/cad-currency.pipe';
import { Product } from '../products/product.service';
import { isEmbroidered, placeDescription } from './embroidery-place';
import { Order, OrderService } from './order.service';
import { PlacementDiagram } from './placement-diagram';

/** Same limits as the server (ROL-74): a whole quantity from 1 to 9999, notes up to 500 characters. */
export const MAX_QUANTITY = 9999;
export const MAX_NOTES = 500;

type Field = 'size' | 'colour' | 'quantity' | 'notes';
type FieldErrors = Partial<Record<Field, string>>;

/**
 * The "Add product" window (Figma NS-S2, ROL-74). The client picks a size, a colour, a quantity and notes. The
 * embroidery place is shown, never editable (BR-20). Logo and embroidery text come with ROL-27 and ROL-31.
 * Everything checked here is checked again by the server.
 */
@Component({
  selector: 'app-add-product-dialog',
  imports: [CadCurrencyPipe, PlacementDiagram],
  templateUrl: './add-product-dialog.html',
  styleUrl: './add-product-dialog.css',
})
export class AddProductDialog implements AfterViewInit {
  private readonly ordersApi = inject(OrderService);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  readonly product = input.required<Product>();
  /** The draft, when the page already has it. Without one, the company's draft is reopened or started. */
  readonly orderId = input<number | null>(null);
  readonly added = output<Order>();
  readonly closed = output<void>();

  protected readonly maxQuantity = MAX_QUANTITY;
  protected readonly maxNotes = MAX_NOTES;
  protected readonly size = signal('');
  protected readonly colour = signal('');
  protected readonly quantity = signal('1');
  protected readonly notes = signal('');
  protected readonly errors = signal<FieldErrors>({});
  protected readonly saving = signal(false);
  protected readonly saveError = signal<'product_inactive' | 'failed' | null>(null);

  protected readonly embroidered = computed(() => isEmbroidered(this.product().embroideryPlace));
  protected readonly place = computed(() => placeDescription(this.product().embroideryPlace));
  /** The standard client price of the chosen size, or of the first size before one is chosen. */
  protected readonly price = computed(() => {
    const sizes = this.product().sizes;
    return (sizes.find((size) => size.name === this.size()) ?? sizes[0])?.standardClientPrice ?? null;
  });

  ngAfterViewInit(): void {
    const dialog = this.dialog().nativeElement;
    if (typeof dialog.showModal === 'function') {
      dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
  }

  /** Cancel and Escape wait for a save in progress, so a product is never added after the window is gone. */
  protected close(): void {
    if (this.saving()) {
      return;
    }
    const dialog = this.dialog().nativeElement;
    if (typeof dialog.close === 'function' && dialog.open) {
      dialog.close();
    }
    this.closed.emit();
  }

  protected update(field: Field, value: string): void {
    ({ size: this.size, colour: this.colour, quantity: this.quantity, notes: this.notes })[field].set(value);
    if (this.errors()[field]) {
      const { [field]: _fixed, ...others } = this.errors();
      this.errors.set(others);
    }
  }

  protected submit(): void {
    this.saveError.set(null);
    const errors = this.check();
    this.errors.set(errors);
    if (Object.keys(errors).length > 0) {
      return;
    }
    const item = {
      productId: this.product().id,
      size: this.size(),
      colour: this.colour() || null,
      quantity: Number(this.quantity()),
      notes: this.notes().trim() || null,
    };
    const orderId = this.orderId();
    const request =
      orderId === null
        ? this.ordersApi.openDraft().pipe(switchMap((order) => this.ordersApi.addItem(order.id, item)))
        : this.ordersApi.addItem(orderId, item);
    this.saving.set(true);
    request.subscribe({
      next: (order) => {
        this.saving.set(false);
        this.added.emit(order);
        this.close();
      },
      error: (error: HttpErrorResponse) => {
        this.saving.set(false);
        const body = error.error ?? {};
        if (body.code === 'invalid_item' && body.fieldErrors) {
          this.errors.set(body.fieldErrors);
        } else {
          this.saveError.set(body.code === 'product_inactive' ? 'product_inactive' : 'failed');
        }
      },
    });
  }

  private check(): FieldErrors {
    const errors: FieldErrors = {};
    if (!this.size()) {
      errors.size = 'required';
    }
    if (this.product().colours.length > 0 && !this.colour()) {
      errors.colour = 'required';
    }
    const text = this.quantity().trim();
    const quantity = Number(text);
    if (text === '') {
      errors.quantity = 'required';
    } else if (!Number.isInteger(quantity)) {
      errors.quantity = 'whole_number';
    } else if (quantity < 1) {
      errors.quantity = 'min';
    } else if (quantity > MAX_QUANTITY) {
      errors.quantity = 'max';
    }
    if (this.notes().trim().length > MAX_NOTES) {
      errors.notes = 'too_long';
    }
    return errors;
  }
}
