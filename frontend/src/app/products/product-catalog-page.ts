import { CurrencyPipe } from '@angular/common';
import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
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
  protected readonly isBusinessClient = this.accounts.account()?.role === 'BUSINESS_CLIENT';
  protected readonly isSalesRepresentative = this.accounts.account()?.role === 'SALES_REPRESENTATIVE';
  protected products: Product[] = [];
  protected loading = true;
  protected loadError = false;
  protected statusChangeError = false;
  protected changingStatusId: number | null = null;

  ngOnInit(): void {
    this.loadProducts();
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
    this.loading = true;
    this.loadError = false;
    const request = this.isBusinessClient ? this.productsApi.listActive() : this.productsApi.list();
    request.subscribe({
      next: (products) => {
        this.products = products;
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
