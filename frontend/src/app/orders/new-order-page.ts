import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { AccountService } from '../auth/account.service';
import { CadCurrencyPipe } from '../i18n/cad-currency.pipe';
import { Product, ProductService } from '../products/product.service';
import { AddProductDialog } from './add-product-dialog';
import { placeDescription } from './embroidery-place';
import { Order, OrderService } from './order.service';

/** The category tabs of Figma NS-S1, plus Outerwear, which products can also have. */
const categories = [
  { value: '', label: $localize`:@@orders.allCategories:All` },
  { value: 'TOPS', label: $localize`:@@products.categoryTops:Tops` },
  { value: 'BOTTOMS', label: $localize`:@@products.categoryBottoms:Bottoms` },
  { value: 'OUTERWEAR', label: $localize`:@@products.categoryOuterwear:Outerwear` },
  { value: 'FOOTWEAR', label: $localize`:@@products.categoryFootwear:Footwear` },
  { value: 'ACCESSORIES', label: $localize`:@@products.categoryAccessories:Accessories` },
];

/**
 * Step 1 of an order (Figma NS-S1, ROL-74): the client chooses active products and adds them to the needs sheet of
 * the company. Only active products are listed (BR-13); the server refuses an inactive one anyway.
 */
@Component({
  selector: 'app-new-order-page',
  imports: [AddProductDialog, CadCurrencyPipe, RouterLink],
  templateUrl: './new-order-page.html',
  styleUrl: './new-order-page.css',
})
export class NewOrderPage implements OnInit {
  private readonly productsApi = inject(ProductService);
  private readonly ordersApi = inject(OrderService);
  private readonly accounts = inject(AccountService);
  private readonly destroyRef = inject(DestroyRef);

  /** A Business Client no administrator has linked to a company cannot order yet (ROL-26). */
  protected readonly hasNoCompany = !this.accounts.account()?.companyId;
  protected readonly categories = categories;
  protected readonly products = signal<Product[]>([]);
  protected readonly imageSources = signal<Record<number, string>>({});
  protected readonly category = signal('');
  protected readonly loading = signal(true);
  protected readonly loadError = signal(false);
  protected readonly draft = signal<Order | null>(null);
  protected readonly choosing = signal<Product | null>(null);
  protected readonly lastAdded = signal<string | null>(null);

  protected readonly shown = computed(() =>
    this.category() ? this.products().filter((product) => product.category === this.category()) : this.products(),
  );
  protected readonly itemCount = computed(() => this.draft()?.itemCount ?? 0);

  ngOnInit(): void {
    this.destroyRef.onDestroy(() => Object.values(this.imageSources()).forEach((source) => URL.revokeObjectURL(source)));
    if (this.hasNoCompany) {
      this.loading.set(false);
      return;
    }
    this.load();
    // The count on "Review needs sheet": no draft yet (404) simply means 0.
    this.ordersApi.currentDraft().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (order) => this.draft.set(order),
      error: (_error: HttpErrorResponse) => this.draft.set(null),
    });
  }

  protected load(): void {
    this.loading.set(true);
    this.loadError.set(false);
    this.productsApi.listActive().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (products) => {
        this.products.set(products);
        this.loading.set(false);
        products.forEach((product) => this.loadImage(product));
      },
      error: () => {
        this.loadError.set(true);
        this.loading.set(false);
      },
    });
  }

  protected place(product: Product): string {
    return placeDescription(product.embroideryPlace);
  }

  /** The lowest standard client price of the product, as on the Figma cards. */
  protected fromPrice(product: Product): number | null {
    const prices = product.sizes.map((size) => size.standardClientPrice);
    return prices.length > 0 ? Math.min(...prices) : null;
  }

  protected choose(product: Product): void {
    this.lastAdded.set(null);
    this.choosing.set(product);
  }

  protected added(order: Order): void {
    this.draft.set(order);
    this.lastAdded.set(this.choosing()?.name ?? null);
  }

  private loadImage(product: Product): void {
    this.productsApi.getImage(product.imageUrl).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (image) => this.imageSources.update((sources) => ({ ...sources, [product.id]: URL.createObjectURL(image) })),
      // Without its picture the card still works: it shows the product name only.
      error: () => undefined,
    });
  }
}
