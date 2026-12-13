import { Component, DestroyRef, OnInit, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { LanguageService } from '../i18n/language.service';
import { Product, ProductService } from '../products/product.service';
import { NegotiatedPrice } from './client.model';
import { ClientService } from './client.service';

@Component({
  selector: 'app-negotiated-price-editor',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './negotiated-price-editor.html',
  styleUrls: ['./client-page.css', './negotiated-price-editor.css'],
})
export class NegotiatedPriceEditor implements OnInit {
  readonly clientId = input.required<number>();
  readonly companyName = input.required<string>();
  private readonly clients = inject(ClientService);
  private readonly products = inject(ProductService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly currency = new Intl.NumberFormat(inject(LanguageService).current === 'fr' ? 'fr-CA' : 'en-CA', {
    style: 'currency', currency: 'CAD',
  });
  protected readonly catalog = signal<Product[]>([]);
  protected readonly prices = signal<NegotiatedPrice[]>([]);
  protected readonly loading = signal(true);
  protected readonly loadError = signal(false);
  protected readonly saving = signal(false);
  protected readonly saveError = signal(false);
  protected readonly saved = signal(false);
  protected fields: { product: Product; control: FormControl<string> }[] = [];

  protected get title(): string {
    return $localize`:@@clients.negotiatedPricesTitle:Negotiated prices for ${this.companyName()}:companyName:`;
  }

  ngOnInit(): void { this.load(); }

  protected load(): void {
    this.loading.set(true);
    this.loadError.set(false);
    forkJoin({ products: this.products.list(), prices: this.clients.getNegotiatedPrices(this.clientId()) })
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: ({ products, prices }) => {
          // A replacement must never silently discard an override omitted by the catalog.
          if (prices.some(price => !products.some(product => product.id === price.productId))) {
            this.loadError.set(true);
            this.loading.set(false);
            return;
          }
          this.catalog.set(products);
          this.prices.set(prices);
          this.loading.set(false);
        },
        error: () => { this.loadError.set(true); this.loading.set(false); },
      });
  }

  protected productName(id: number): string {
    return this.catalog().find(product => product.id === id)!.name;
  }

  protected open(dialog: HTMLDialogElement): void {
    this.fields = this.catalog().map(product => {
      const amount = this.prices().find(price => price.productId === product.id)?.amount;
      return {
        product,
        control: new FormControl(amount === undefined ? '' : String(amount), {
          nonNullable: true,
          validators: control => {
            const value = String(control.value).trim();
            if (Number(value.replace(',', '.')) < 0) return { negative: true };
            return value === '' || /^\d{1,8}([.,]\d{1,2})?$/.test(value) ? null : { price: true };
          },
        }),
      };
    });
    this.saveError.set(false);
    this.saved.set(false);
    dialog.showModal();
  }

  protected message(control: FormControl<string>): string {
    if (!control.touched) return '';
    if (control.hasError('negative')) return $localize`:@@clients.priceNonNegative:Price cannot be below 0.`;
    if (control.invalid) return $localize`:@@clients.invalidNegotiatedPrice:Enter a price up to 99,999,999.99 with up to two decimal places.`;
    return '';
  }

  protected cancel(event: Event): void {
    if (this.saving()) event.preventDefault();
  }

  protected save(dialog: HTMLDialogElement): void {
    if (this.saving()) return;
    this.fields.forEach(field => field.control.markAsTouched());
    if (this.fields.some(field => field.control.invalid)) return;
    const prices = this.fields.filter(field => field.control.value.trim() !== '').map(field => ({
      productId: field.product.id, amount: Number(field.control.value.trim().replace(',', '.')),
    }));
    this.saving.set(true);
    this.saveError.set(false);
    this.clients.updateNegotiatedPrices(this.clientId(), prices).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.prices.set(prices);
        this.saving.set(false);
        this.saved.set(true);
        dialog.close();
      },
      error: () => { this.saving.set(false); this.saveError.set(true); },
    });
  }
}
