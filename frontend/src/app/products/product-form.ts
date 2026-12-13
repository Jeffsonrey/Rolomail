import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectorRef, Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { CadCurrencyPipe } from '../i18n/cad-currency.pipe';
import { Product, ProductInput, ProductService } from './product.service';

const MAX_IMAGE_SIZE = 1024 * 1024;
const ALLOWED_IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);
const STANDARD_SIZES = ['One size', 'XS', 'S', 'M', 'L', 'XL', '2XL', '3XL'];
const PRODUCT_NAME_CHARACTERS = /^[^<>\p{Cc}]+$/u;

function validProductName(control: AbstractControl): ValidationErrors | null {
  const value = String(control.value ?? '');
  return value === '' || PRODUCT_NAME_CHARACTERS.test(value) ? null : { invalidCharacters: true };
}

function validColoursText(control: AbstractControl): ValidationErrors | null {
  const value = String(control.value ?? '');
  return value.split(',').some((colour) => colour.trim().length > 40)
    ? { colourTooLong: true }
    : null;
}

@Component({
  selector: 'app-product-form',
  imports: [CadCurrencyPipe, ReactiveFormsModule, RouterLink],
  templateUrl: './product-form.html',
  styleUrl: './product-form.css',
})
export class ProductForm implements OnInit {
  private readonly formBuilder = inject(FormBuilder);
  private readonly productsApi = inject(ProductService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly destroyRef = inject(DestroyRef);
  private readonly imageObjectUrls = new Set<string>();
  protected readonly sizeOptions = [...STANDARD_SIZES];
  protected selectedSizes: string[] = [];
  protected sizePrices: Record<string, string> = {};
  protected customSize = '';
  protected customSizeError = false;

  protected readonly productForm = this.formBuilder.nonNullable.group({
    name: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(120), validProductName]],
    description: ['', Validators.maxLength(1000)],
    styleNumber: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(40)]],
    category: ['', Validators.required],
    basePrice: ['', [Validators.required, Validators.pattern(/^\d+(\.\d{1,2})?$/), Validators.min(0.01)]],
    imageDataUrl: ['', Validators.required],
    embroideryPlace: ['NONE', Validators.required],
    coloursText: ['', [Validators.maxLength(200), validColoursText]],
    standardDiscount: ['0', [Validators.required, Validators.pattern(/^\d+(\.\d{1,2})?$/), Validators.min(0), Validators.max(100)]],
  });
  protected productId: number | null = null;
  protected loading = false;
  protected loadError = false;
  protected saving = false;
  protected submitted = false;
  protected duplicateStyleNumber = false;
  protected imageError: 'invalid' | 'tooLarge' | null = null;
  protected requestError = false;
  protected active = true;
  protected imagePreviewUrl = '';
  protected imageLoadError = false;
  protected changingStatus = false;
  protected statusChangeError = false;
  private savedImagePreviewUrl = '';
  private savedProductName = '';
  private imageReadGeneration = 0;
  private isReadingImage = false;

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (id === null) {
      return;
    }

    this.productId = Number(id);
    this.productForm.controls.imageDataUrl.clearValidators();
    this.productForm.controls.imageDataUrl.updateValueAndValidity();
    this.destroyRef.onDestroy(() => this.releaseImagePreviews());
    this.loading = true;
    this.productsApi.get(this.productId).subscribe({
      next: (product) => {
        this.active = product.active;
        this.savedProductName = product.name;
        this.productForm.patchValue({
          name: product.name,
          description: product.description ?? '',
          styleNumber: product.styleNumber,
          category: product.category,
          basePrice: String(product.basePrice),
          embroideryPlace: product.embroideryPlace,
          standardDiscount: String(product.standardDiscount),
        });
        this.productsApi.getImage(product.imageUrl).pipe(
          takeUntilDestroyed(this.destroyRef),
        ).subscribe({
          next: (image) => {
            const imageSource = URL.createObjectURL(image);
            this.imageObjectUrls.add(imageSource);
            this.savedImagePreviewUrl = imageSource;
            if (!this.isReadingImage && !this.productForm.controls.imageDataUrl.value) {
              this.setImagePreview(imageSource);
            }
            this.changeDetector.markForCheck();
          },
          error: () => {
            if (!this.isReadingImage && !this.productForm.controls.imageDataUrl.value) {
              this.imageLoadError = true;
            }
            this.changeDetector.markForCheck();
          },
        });
        this.setSelectedSizes(product.sizes);
        this.productForm.controls.coloursText.setValue(product.colours.join(', '));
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

  protected fieldInvalid(field: keyof typeof this.productForm.controls): boolean {
    const control = this.productForm.controls[field];
    return control.invalid && (control.touched || this.submitted);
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

  protected availabilityLabel(): string {
    return $localize`:@@products.availabilityLabel:Availability for ${this.savedProductName}:productName:`;
  }

  protected selectImage(event: Event): void {
    this.imageError = null;
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) {
      return;
    }
    const readGeneration = ++this.imageReadGeneration;
    this.isReadingImage = false;
    if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
      this.imageError = 'invalid';
      this.productForm.controls.imageDataUrl.setValue('');
      this.restoreSavedImagePreview();
      input.value = '';
      return;
    }
    if (file.size > MAX_IMAGE_SIZE) {
      this.imageError = 'tooLarge';
      this.productForm.controls.imageDataUrl.setValue('');
      this.restoreSavedImagePreview();
      input.value = '';
      return;
    }

    this.productForm.controls.imageDataUrl.setValue('');
    this.isReadingImage = true;
    this.setImagePreview('');
    // Store a self-contained preview with the product so it remains available after navigation.
    const reader = new FileReader();
    reader.addEventListener('load', () => {
      if (readGeneration !== this.imageReadGeneration) {
        return;
      }
      this.isReadingImage = false;
      if (typeof reader.result === 'string') {
        this.productForm.controls.imageDataUrl.setValue(reader.result);
        this.setImagePreview(reader.result);
        this.productForm.controls.imageDataUrl.markAsTouched();
        this.changeDetector.markForCheck();
      }
    });
    reader.addEventListener('error', () => {
      if (readGeneration !== this.imageReadGeneration) {
        return;
      }
      this.isReadingImage = false;
      this.imageError = 'invalid';
      this.restoreSavedImagePreview();
      this.changeDetector.markForCheck();
    });
    reader.readAsDataURL(file);
  }

  private restoreSavedImagePreview(): void {
    if (this.productId === null || this.savedImagePreviewUrl) {
      this.setImagePreview(this.savedImagePreviewUrl);
    }
  }

  private setImagePreview(imageSource: string): void {
    this.imagePreviewUrl = imageSource;
    this.imageLoadError = false;
  }

  private releaseImagePreviews(): void {
    for (const imageSource of this.imageObjectUrls) {
      URL.revokeObjectURL(imageSource);
    }
    this.imageObjectUrls.clear();
  }

  protected setActive(input: HTMLInputElement): void {
    const active = input.checked;
    this.statusChangeError = false;
    this.changingStatus = true;
    this.productsApi.setActive(this.productId!, active).subscribe({
      next: (product) => {
        this.active = product.active;
        this.changingStatus = false;
        this.changeDetector.markForCheck();
      },
      error: () => {
        input.checked = this.active;
        this.statusChangeError = true;
        this.changingStatus = false;
        this.changeDetector.markForCheck();
      },
    });
  }

  protected toggleSize(size: string): void {
    if (this.isSizeSelected(size)) {
      this.selectedSizes = this.selectedSizes.filter((selected) => selected !== size);
      const { [size]: _removed, ...remainingPrices } = this.sizePrices;
      this.sizePrices = remainingPrices;
      if (!STANDARD_SIZES.some((standardSize) => standardSize.toLowerCase() === size.toLowerCase())) {
        this.sizeOptions.splice(this.sizeOptions.indexOf(size), 1);
      }
    } else {
      this.selectedSizes = [...this.selectedSizes, size];
      this.sizePrices = { ...this.sizePrices, [size]: '0' };
    }
    this.sizesRequired = false;
  }

  protected updateCustomSize(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.customSize = input.value;
    this.customSizeError = false;
  }

  protected addCustomSize(): void {
    const size = this.customSize.trim();
    if (!size || size.length > 40) {
      this.customSizeError = true;
      return;
    }
    const existingSize = this.findSizeOption(size);
    const selectedSize = existingSize ?? size;
    if (existingSize === undefined) {
      this.sizeOptions.push(size);
    }
    if (!this.isSizeSelected(selectedSize)) {
      this.selectedSizes = [...this.selectedSizes, selectedSize];
      this.sizePrices = { ...this.sizePrices, [selectedSize]: '0' };
    }
    this.customSize = '';
    this.customSizeError = false;
    this.sizesRequired = false;
  }

  protected sizesRequired = false;
  protected sizePricesInvalid = false;

  protected isSizeSelected(size: string): boolean {
    return this.selectedSizes.includes(size);
  }

  protected sizePriceInvalid(size: string): boolean {
    const price = this.sizePrices[size] ?? '';
    return this.submitted && !this.validSizePrice(price);
  }

  protected updateSizePrice(size: string, event: Event): void {
    const input = event.target as HTMLInputElement;
    this.sizePrices = { ...this.sizePrices, [size]: input.value };
  }

  protected sizePrice(size: string): string {
    return this.sizePrices[size] ?? '0';
  }

  private setSelectedSizes(sizes: Product['sizes']): void {
    this.selectedSizes = [];
    this.sizePrices = {};
    for (const size of sizes) {
      const existingSize = this.findSizeOption(size.name);
      const selectedSize = existingSize ?? size.name;
      if (existingSize === undefined) this.sizeOptions.push(selectedSize);
      if (this.isSizeSelected(selectedSize)) continue;
      this.selectedSizes.push(selectedSize);
      this.sizePrices[selectedSize] = String(size.extraPrice);
    }
  }

  private findSizeOption(size: string): string | undefined {
    return this.sizeOptions.find((option) => option.toLowerCase() === size.toLowerCase());
  }

  private validSizePrice(value: string): boolean {
    return /^\d+(\.\d{1,2})?$/.test(value) && Number(value) >= 0;
  }

  protected save(): void {
    this.submitted = true;
    this.requestError = false;
    this.duplicateStyleNumber = false;
    this.sizesRequired = this.selectedSizes.length === 0;
    this.sizePricesInvalid = this.selectedSizes.some((size) => !this.validSizePrice(this.sizePrices[size] ?? ''));
    if (this.productForm.invalid || this.saving || this.loading || this.sizesRequired || this.sizePricesInvalid) {
      this.productForm.markAllAsTouched();
      return;
    }

    const values = this.productForm.getRawValue();
    const colours = [...new Set(
      values.coloursText.split(',').map((colour) => colour.trim()).filter((colour) => colour.length > 0),
    )];
    const product: ProductInput = {
      name: values.name,
      description: values.description.trim() || null,
      styleNumber: values.styleNumber,
      category: values.category,
      basePrice: Number(values.basePrice),
      ...(values.imageDataUrl ? { imageDataUrl: values.imageDataUrl } : {}),
      embroideryPlace: values.embroideryPlace,
      standardDiscount: Number(values.standardDiscount),
      sizes: this.selectedSizes.map((name) => ({
        name,
        extraPrice: Number(this.sizePrices[name]),
      })),
      colours,
    };
    this.saving = true;
    // The same form handles both creation and editing; the route determines which API operation to use.
    const request = this.productId === null
      ? this.productsApi.create(product)
      : this.productsApi.update(this.productId, product);

    request.subscribe({
      next: () => void this.router.navigate(['/products']),
      error: (error: HttpErrorResponse) => {
        this.saving = false;
        if (error.status === 409 && error.error?.code === 'duplicate_style_number') {
          // Map the backend conflict to the field-level message required by the product story.
          this.duplicateStyleNumber = true;
          this.productForm.controls.styleNumber.markAsTouched();
        } else {
          this.requestError = true;
        }
        this.changeDetector.markForCheck();
      },
    });
  }
}
