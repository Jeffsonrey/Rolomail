import { CurrencyPipe } from '@angular/common';
import { ChangeDetectorRef, Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, map, of, startWith, Subject, switchMap, timer } from 'rxjs';
import { AccountService } from '../auth/account.service';
import { Product, ProductService } from './product.service';

@Component({
  selector: 'app-product-catalog-page',
  imports: [CurrencyPipe, RouterLink],
  templateUrl: './product-catalog-page.html',
  styleUrl: './product-catalog-page.css',
})
export class ProductCatalogPage implements OnInit {
  private readonly productsApi = inject(ProductService);
  private readonly accounts = inject(AccountService);
  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly destroyRef = inject(DestroyRef);
  private readonly searches = new Subject<void>();
  protected readonly isBusinessClient = this.accounts.account()?.role === 'BUSINESS_CLIENT';
  protected readonly isSalesRepresentative = this.accounts.account()?.role === 'SALES_REPRESENTATIVE';
  protected products: Product[] = [];
  protected imageSources: Record<number, string> = {};
  protected imageLoadErrors: Record<number, boolean> = {};
  protected searchName = '';
  protected searchCategory = '';
  protected searchAvailability = 'ALL';
  protected loading = true;
  protected loadError = false;
  protected statusChangeError = false;
  protected changingStatusId: number | null = null;
  private imageLoadGeneration = 0;

  ngOnInit(): void {
    this.destroyRef.onDestroy(() => this.clearProductImages());
    if (this.isSalesRepresentative) {
      this.searches.pipe(
        startWith(undefined),
        switchMap(() => {
          const name = this.searchName.trim();
          const category = this.searchCategory;
          const active = this.searchAvailability === 'ALL'
            ? null
            : this.searchAvailability === 'AVAILABLE';
          return (name ? timer(250) : of(0)).pipe(
            switchMap(() => {
              this.loading = this.products.length === 0;
              this.loadError = false;
              this.changeDetector.markForCheck();
              return this.productsApi.search(name, category, active).pipe(
                map((products) => ({ products, failed: false })),
                catchError(() => of({ products: [], failed: true })),
              );
            }),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      ).subscribe(({ products, failed }) => {
        this.setProducts(products);
        this.loading = false;
        this.loadError = failed;
        this.changeDetector.markForCheck();
      });
      return;
    }
    this.loadProducts();
  }

  protected get hasSearchCriteria(): boolean {
    return Boolean(this.searchName.trim() || this.searchCategory || this.searchAvailability !== 'ALL');
  }

  protected updateSearch(name: string, category: string, availability: string): void {
    this.searchName = name;
    this.searchCategory = category;
    this.searchAvailability = availability;
    this.searches.next();
  }

  protected clearSearch(): void {
    this.updateSearch('', '', 'ALL');
  }

  protected categoryName(category: string): string {
    const labels: Record<string, string> = {
      TOPS: $localize`:@@products.categoryTops:Tops`,
      BOTTOMS: $localize`:@@products.categoryBottoms:Bottoms`,
      OUTERWEAR: $localize`:@@products.categoryOuterwear:Outerwear`,
      ACCESSORIES: $localize`:@@products.categoryAccessories:Accessories`,
      FOOTWEAR: $localize`:@@products.categoryFootwear:Footwear`,
    };
    return labels[category] ?? category;
  }

  protected productCountLabel(count: number): string {
    return count === 1
      ? $localize`:@@products.oneProduct:product`
      : $localize`:@@products.manyProducts:products`;
  }

  protected loadProducts(): void {
    if (this.isSalesRepresentative) {
      this.searches.next();
      return;
    }
    this.loading = true;
    this.loadError = false;
    const request = this.isBusinessClient ? this.productsApi.listActive() : this.productsApi.list();
    request.subscribe({
      next: (products) => {
        this.setProducts(products);
        this.loading = false;
        this.changeDetector.markForCheck();
      },
      error: () => {
        this.loadError = true;
        this.loading = false;
        this.changeDetector.markForCheck();
      },
    });
  }

  private setProducts(products: Product[]): void {
    const generation = ++this.imageLoadGeneration;
    this.clearProductImages();
    this.products = products;
    for (const product of products) {
      this.productsApi.getImage(product.imageUrl).pipe(
        takeUntilDestroyed(this.destroyRef),
      ).subscribe({
        next: (image) => {
          const imageSource = URL.createObjectURL(image);
          if (generation !== this.imageLoadGeneration) {
            URL.revokeObjectURL(imageSource);
            return;
          }
          this.imageSources = { ...this.imageSources, [product.id]: imageSource };
          this.changeDetector.markForCheck();
        },
        error: () => {
          if (generation === this.imageLoadGeneration) {
            this.imageLoadErrors = { ...this.imageLoadErrors, [product.id]: true };
            this.changeDetector.markForCheck();
          }
        },
      });
    }
  }

  private clearProductImages(): void {
    for (const imageSource of Object.values(this.imageSources)) {
      URL.revokeObjectURL(imageSource);
    }
    this.imageSources = {};
    this.imageLoadErrors = {};
  }

  protected setActive(product: Product, input: HTMLInputElement): void {
    const active = input.checked;
    this.statusChangeError = false;
    this.changingStatusId = product.id;
    this.productsApi.setActive(product.id, active).subscribe({
      next: (updated) => {
        product.active = updated.active;
        this.changingStatusId = null;
        this.changeDetector.markForCheck();
      },
      error: () => {
        input.checked = product.active;
        this.statusChangeError = true;
        this.changingStatusId = null;
        this.changeDetector.markForCheck();
      },
    });
  }
}
