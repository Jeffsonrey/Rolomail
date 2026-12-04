import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { FormBuilder, FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ProductInput, ProductService } from './product.service';

const MAX_IMAGE_SIZE = 1024 * 1024;
const ALLOWED_IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);

@Component({
  selector: 'app-product-form',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './product-form.html',
  styleUrl: './product-form.css',
})
export class ProductForm implements OnInit {
  private readonly formBuilder = inject(FormBuilder);
  private readonly productsApi = inject(ProductService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly changeDetector = inject(ChangeDetectorRef);

  protected readonly productForm = this.formBuilder.nonNullable.group({
    name: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(120)]],
    styleNumber: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(40)]],
    category: ['', Validators.required],
    basePrice: ['', [Validators.required, Validators.pattern(/^\d+(\.\d{1,2})?$/), Validators.min(0.01)]],
    imageDataUrl: ['', Validators.required],
    embroideryPlace: ['NONE', Validators.required],
    sizes: this.formBuilder.array([
      this.formBuilder.nonNullable.group({
        name: ['M'],
        extraPrice: ['0', [Validators.required, Validators.pattern(/^\d+(\.\d{1,2})?$/), Validators.min(0)]],
      }),
    ], [Validators.required]),
    colours: this.formBuilder.nonNullable.array<FormControl<string>>([
      this.formBuilder.nonNullable.control(''),
    ]),
    sizesText: ['M', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(200)]],
    coloursText: ['Blue', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(200)]],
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
  protected changingStatus = false;
  protected statusChangeError = false;

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (id === null) {
      return;
    }

    this.productId = Number(id);
    this.loading = true;
    this.productsApi.get(this.productId).subscribe({
      next: (product) => {
        this.active = product.active;
        this.productForm.patchValue({
          name: product.name,
          styleNumber: product.styleNumber,
          category: product.category,
          basePrice: String(product.basePrice),
          imageDataUrl: product.imageDataUrl,
          embroideryPlace: product.embroideryPlace,
          standardDiscount: String(product.standardDiscount),
        });
        this.productForm.controls.sizes.clear();
        for (const size of product.sizes.length ? product.sizes : [{ name: '', extraPrice: 0 }]) {
          this.productForm.controls.sizes.push(this.formBuilder.nonNullable.group({
            name: [size.name, [Validators.required, Validators.pattern(/\S/), Validators.maxLength(40)]],
            extraPrice: [String(size.extraPrice), [Validators.required, Validators.pattern(/^\d+(\.\d{1,2})?$/), Validators.min(0)]],
          }));
        }
        this.productForm.controls.sizesText.setValue(product.sizes.map((size) => size.name).join(', '));
        this.productForm.controls.colours.clear();
        for (const colour of product.colours.length ? product.colours : ['']) {
          this.productForm.controls.colours.push(this.formBuilder.nonNullable.control(colour));
        }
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

  protected selectImage(event: Event): void {
    this.imageError = null;
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) {
      return;
    }
    if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
      this.imageError = 'invalid';
      this.productForm.controls.imageDataUrl.setValue('');
      input.value = '';
      return;
    }
    if (file.size > MAX_IMAGE_SIZE) {
      this.imageError = 'tooLarge';
      this.productForm.controls.imageDataUrl.setValue('');
      input.value = '';
      return;
    }

    this.productForm.controls.imageDataUrl.setValue('');
    // Store a self-contained preview with the product so it remains available after navigation.
    const reader = new FileReader();
    reader.addEventListener('load', () => {
      if (typeof reader.result === 'string') {
        this.productForm.controls.imageDataUrl.setValue(reader.result);
        this.productForm.controls.imageDataUrl.markAsTouched();
        this.changeDetector.markForCheck();
      }
    });
    reader.addEventListener('error', () => {
      this.imageError = 'invalid';
      this.changeDetector.markForCheck();
    });
    reader.readAsDataURL(file);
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

  protected addSize(): void {
    this.productForm.controls.sizes.push(this.formBuilder.nonNullable.group({
      name: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(40)]],
      extraPrice: ['0', [Validators.required, Validators.pattern(/^\d+(\.\d{1,2})?$/), Validators.min(0)]],
    }));
  }

  protected removeSize(index: number): void {
    this.productForm.controls.sizes.removeAt(index);
  }

  protected addColour(): void {
    this.productForm.controls.colours.push(this.formBuilder.nonNullable.control('', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(40)]));
  }

  protected removeColour(index: number): void {
    this.productForm.controls.colours.removeAt(index);
  }

  protected save(): void {
    this.submitted = true;
    this.requestError = false;
    this.duplicateStyleNumber = false;
    if (this.productForm.invalid || this.saving || this.loading) {
      this.productForm.markAllAsTouched();
      return;
    }

    const values = this.productForm.getRawValue();
    const sizeNames = [...new Set(
      values.sizesText.split(',').map((size) => size.trim()).filter((size) => size.length > 0),
    )];
    const extraPrice = values.sizes[0]?.extraPrice ?? '0';
    const colours = [...new Set(
      values.coloursText.split(',').map((colour) => colour.trim()).filter((colour) => colour.length > 0),
    )];
    const product: ProductInput = {
      name: values.name,
      styleNumber: values.styleNumber,
      category: values.category,
      basePrice: Number(values.basePrice),
      imageDataUrl: values.imageDataUrl,
      embroideryPlace: values.embroideryPlace,
      standardDiscount: Number(values.standardDiscount),
      sizes: sizeNames.map((name) => ({
        name,
        extraPrice: Number(extraPrice),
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
