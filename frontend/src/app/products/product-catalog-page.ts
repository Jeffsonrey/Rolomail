import { CurrencyPipe } from '@angular/common';
import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Product, ProductService } from './product.service';

@Component({
  selector: 'app-product-catalog-page',
  imports: [CurrencyPipe, RouterLink],
  templateUrl: './product-catalog-page.html',
  styleUrl: './product-catalog-page.css',
})
export class ProductCatalogPage implements OnInit {
  private readonly productsApi = inject(ProductService);
  private readonly changeDetector = inject(ChangeDetectorRef);
  protected products: Product[] = [];
  protected loading = true;
  protected loadError = false;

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
    this.productsApi.list().subscribe({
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
}
