import { HttpErrorResponse } from '@angular/common/http';
import { By } from '@angular/platform-browser';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { FormGroupDirective, NgControl } from '@angular/forms';
import { of, Subject, throwError } from 'rxjs';
import { ProductForm } from './product-form';
import { Product, ProductService } from './product.service';

const savedProduct: Product = {
  id: 3,
  name: 'Polo shirt',
  description: 'Soft cotton blend',
  styleNumber: 'PS-101',
  category: 'TOPS',
  basePrice: 24,
  imageUrl: '/api/products/3/image',
  embroideryPlace: 'FRONT_TOP_LEFT',
  sizes: [{ name: 'M', extraPrice: 0, standardClientPrice: 21.6 }],
  colours: ['Blue'],
  standardDiscount: 10,
  active: true,
};

describe('ProductForm', () => {
  let api: {
    get: ReturnType<typeof vi.fn>;
    getImage: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
    setActive: ReturnType<typeof vi.fn>;
  };
  let routeId: string | null;
  let originalCreateObjectURL: PropertyDescriptor | undefined;
  let originalRevokeObjectURL: PropertyDescriptor | undefined;

  function createForm() {
    const fixture = TestBed.createComponent(ProductForm);
    fixture.detectChanges();
    return fixture;
  }

  function setValue(fixture: ReturnType<typeof createForm>, selector: string, value: string): void {
    if (selector === '#image') {
      fixture.debugElement.query(By.directive(FormGroupDirective))
        .injector.get(FormGroupDirective).form.get('imageDataUrl')?.setValue(value);
    } else if (selector.startsWith('[data-size-price=')) {
      const input: HTMLInputElement = fixture.nativeElement.querySelector(selector);
      input.value = value;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    } else {
      fixture.debugElement.query(By.css(selector)).injector.get(NgControl).control?.setValue(value);
    }
    fixture.detectChanges();
  }

  function fillRequiredFields(fixture: ReturnType<typeof createForm>): void {
    setValue(fixture, '#name', 'Polo shirt');
    setValue(fixture, '#style-number', 'PS-101');
    setValue(fixture, '#category', 'TOPS');
    setValue(fixture, '#base-price', '24.00');
    selectSizes(fixture, 'M');
    setValue(fixture, '[data-size-price="M"]', '0');
    setValue(fixture, '#colours', 'Blue');
    setValue(fixture, '#standard-discount', '10');
    setValue(fixture, '#image', 'data:image/png;base64,abc');
  }

  function selectSizes(fixture: ReturnType<typeof createForm>, ...sizes: string[]): void {
    const buttons: HTMLButtonElement[] = Array.from(fixture.nativeElement.querySelectorAll('.size-toggle'));
    for (const button of buttons) {
      if (sizes.includes(button.dataset['size'] ?? '') !== button.classList.contains('selected')) {
        button.click();
      }
    }
    fixture.detectChanges();
  }

  function submit(fixture: ReturnType<typeof createForm>): void {
    fixture.nativeElement.querySelector('form').dispatchEvent(
      new Event('submit', { bubbles: true, cancelable: true }),
    );
    fixture.detectChanges();
  }

  beforeEach(() => {
    routeId = null;
    api = {
      get: vi.fn().mockReturnValue(of(savedProduct)),
      getImage: vi.fn().mockReturnValue(of(new Blob(['image']))),
      create: vi.fn().mockReturnValue(of(savedProduct)),
      update: vi.fn().mockReturnValue(of(savedProduct)),
      setActive: vi.fn().mockImplementation((_id: number, active: boolean) =>
        of({ ...savedProduct, active }),
      ),
    };
    originalCreateObjectURL = Object.getOwnPropertyDescriptor(URL, 'createObjectURL');
    originalRevokeObjectURL = Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL');
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: vi.fn().mockReturnValue('blob:product-image'),
    });
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() });
    TestBed.configureTestingModule({
      imports: [ProductForm],
      providers: [
        provideRouter([{ path: 'products', component: ProductForm }]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => routeId } } } },
        { provide: ProductService, useValue: api },
      ],
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    if (originalCreateObjectURL) {
      Object.defineProperty(URL, 'createObjectURL', originalCreateObjectURL);
    } else {
      Reflect.deleteProperty(URL, 'createObjectURL');
    }
    if (originalRevokeObjectURL) {
      Object.defineProperty(URL, 'revokeObjectURL', originalRevokeObjectURL);
    } else {
      Reflect.deleteProperty(URL, 'revokeObjectURL');
    }
  });

  it('shows required messages when an empty product is submitted', () => {
    const fixture = createForm();

    submit(fixture);

    expect(fixture.nativeElement.textContent).toContain('Name is required.');
    expect(fixture.nativeElement.textContent).toContain('Style number is required.');
    expect(fixture.nativeElement.textContent).toContain('Choose a category.');
    expect(fixture.nativeElement.textContent).toContain('Enter a valid price.');
    expect(fixture.nativeElement.textContent).toContain('Choose an image.');
    expect(api.create).not.toHaveBeenCalled();
  });

  it('shows duplicate style number errors without saving a duplicate', () => {
    api.create.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 409, error: { code: 'duplicate_style_number' } })),
    );
    const fixture = createForm();
    fillRequiredFields(fixture);

    submit(fixture);

    expect(api.create).toHaveBeenCalledWith({
      name: 'Polo shirt',
      description: null,
      styleNumber: 'PS-101',
      category: 'TOPS',
      basePrice: 24,
      imageDataUrl: 'data:image/png;base64,abc',
      embroideryPlace: 'NONE',
      sizes: [{ name: 'M', extraPrice: 0 }],
      colours: ['Blue'],
      standardDiscount: 10,
    });
    expect(fixture.nativeElement.textContent).toContain('this product already exists.');
  });

  it('saves and reloads a product description', () => {
    const fixture = createForm();
    fillRequiredFields(fixture);
    setValue(fixture, '#description', 'Midweight cotton for everyday wear.');

    submit(fixture);

    expect(api.create).toHaveBeenCalledWith(expect.objectContaining({
      description: 'Midweight cotton for everyday wear.',
    }));

    routeId = '3';
    const editFixture = createForm();
    expect((editFixture.nativeElement.querySelector('#description') as HTMLTextAreaElement).value)
      .toBe('Soft cotton blend');
  });

  it('shows field messages for an overlong description and colours', () => {
    const fixture = createForm();
    fillRequiredFields(fixture);
    setValue(fixture, '#description', 'x'.repeat(1001));
    setValue(fixture, '#colours', 'x'.repeat(201));

    submit(fixture);

    expect(fixture.nativeElement.textContent).toContain('Maximum 1000 characters.');
    expect(fixture.nativeElement.textContent).toContain('Maximum 200 characters.');
    expect(api.create).not.toHaveBeenCalled();
  });

  it('shows a field message when a single colour is too long', () => {
    const fixture = createForm();
    fillRequiredFields(fixture);
    setValue(fixture, '#colours', 'x'.repeat(41));

    submit(fixture);

    expect(fixture.nativeElement.textContent).toContain('Each colour must be 40 characters or fewer.');
    expect(api.create).not.toHaveBeenCalled();
  });

  it('rejects invalid name characters before calling the API', () => {
    const fixture = createForm();
    fillRequiredFields(fixture);
    setValue(fixture, '#name', 'Polo <shirt>');

    submit(fixture);

    expect(fixture.nativeElement.textContent).toContain('Name contains an invalid character.');
    expect(api.create).not.toHaveBeenCalled();
  });

  it('accepts common punctuation in product names', () => {
    const fixture = createForm();
    fillRequiredFields(fixture);
    const name = 'Gildan® polo #2, 100%: "winter" – ™';
    setValue(fixture, '#name', name);

    submit(fixture);

    expect(api.create).toHaveBeenCalledWith(expect.objectContaining({ name }));
  });

  it('creates a valid product', () => {
    const fixture = createForm();
    fillRequiredFields(fixture);

    submit(fixture);

    expect(api.create).toHaveBeenCalledOnce();
    expect(fixture.nativeElement.textContent).not.toContain('Could not save the product.');
  });

  it('shows a message when the product cannot be saved', () => {
    api.create.mockReturnValue(throwError(() => new Error('offline')));
    const fixture = createForm();
    fillRequiredFields(fixture);

    submit(fixture);

    expect(fixture.nativeElement.textContent).toContain('Could not save the product. Please try again.');
  });

  it('offers and saves Big front for a cap with a one-size custom size', () => {
    const fixture = createForm();
    setValue(fixture, '#name', 'Baseball cap');
    setValue(fixture, '#style-number', 'CAP-101');
    setValue(fixture, '#category', 'ACCESSORIES');
    setValue(fixture, '#base-price', '24.00');
    const capCustomSize: HTMLInputElement = fixture.nativeElement.querySelector('#custom-size');
    capCustomSize.value = 'One size';
    capCustomSize.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    fixture.nativeElement.querySelector('.custom-size-button').click();
    fixture.detectChanges();
    const capPrice: HTMLInputElement = fixture.nativeElement.querySelector('[data-size-price="One size"]');
    capPrice.value = '0';
    capPrice.dispatchEvent(new Event('input', { bubbles: true }));
    setValue(fixture, '#embroidery-place', 'BIG_FRONT');
    setValue(fixture, '#colours', 'Black');
    setValue(fixture, '#standard-discount', '10');
    setValue(fixture, '#image', 'data:image/png;base64,abc');

    submit(fixture);

    expect(api.create).toHaveBeenCalledWith(expect.objectContaining({
      name: 'Baseball cap',
      category: 'ACCESSORIES',
      embroideryPlace: 'BIG_FRONT',
      sizes: [{ name: 'One size', extraPrice: 0 }],
    }));
  });

  it('adds a custom size when Enter is pressed without submitting the form', () => {
    const fixture = createForm();
    const customSize: HTMLInputElement = fixture.nativeElement.querySelector('#custom-size');
    customSize.value = '10';
    customSize.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();

    const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    customSize.dispatchEvent(enter);
    fixture.detectChanges();

    expect(enter.defaultPrevented).toBe(true);
    expect(fixture.nativeElement.querySelector('[data-size-price="10"]')).not.toBeNull();
    expect(customSize.value).toBe('');
  });

  it('reuses standard size spelling when a custom size differs only by case', () => {
    const fixture = createForm();
    const customSize: HTMLInputElement = fixture.nativeElement.querySelector('#custom-size');
    customSize.value = 'm';
    customSize.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    fixture.nativeElement.querySelector('.custom-size-button').click();
    fixture.detectChanges();

    customSize.value = 'one size';
    customSize.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    fixture.nativeElement.querySelector('.custom-size-button').click();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelectorAll('[data-size="M"]')).toHaveLength(1);
    expect(fixture.nativeElement.querySelector('[data-size="M"]').getAttribute('aria-pressed')).toBe('true');
    expect(fixture.nativeElement.querySelectorAll('[data-size="m"]')).toHaveLength(0);
    expect(fixture.nativeElement.querySelectorAll('[data-size="One size"]')).toHaveLength(1);
    expect(fixture.nativeElement.querySelector('[data-size="One size"]').getAttribute('aria-pressed')).toBe('true');
    expect(fixture.nativeElement.querySelectorAll('[data-size="one size"]')).toHaveLength(0);

    fixture.nativeElement.querySelector('[data-size="M"]').click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-size="M"]').getAttribute('aria-pressed')).toBe('false');
  });

  it('rejects an empty custom size and keeps an already-selected custom size unique', () => {
    const fixture = createForm();
    const customSize: HTMLInputElement = fixture.nativeElement.querySelector('#custom-size');
    const addSizeButton: HTMLButtonElement = fixture.nativeElement.querySelector('.custom-size-button');

    addSizeButton.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Enter a size (40 characters or fewer).');

    customSize.value = '10';
    customSize.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    addSizeButton.click();
    fixture.detectChanges();
    const priceInput: HTMLInputElement = fixture.nativeElement.querySelector('[data-size-price="10"]');
    priceInput.value = '5';
    priceInput.dispatchEvent(new Event('input', { bubbles: true }));

    customSize.value = '10';
    customSize.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    addSizeButton.click();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelectorAll('[data-size="10"]')).toHaveLength(1);
    expect(fixture.nativeElement.querySelector('[data-size-price="10"]').value).toBe('5');
  });

  it('removes a custom size option when it is deselected', () => {
    const fixture = createForm();
    const customSize: HTMLInputElement = fixture.nativeElement.querySelector('#custom-size');
    customSize.value = '1O';
    customSize.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    fixture.nativeElement.querySelector('.custom-size-button').click();
    fixture.detectChanges();

    fixture.nativeElement.querySelector('[data-size="1O"]').click();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[data-size="1O"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-size-price="1O"]')).toBeNull();
  });

  it('normalizes existing size casing and retains custom sizes when editing a product', () => {
    routeId = '3';
    api.get.mockReturnValue(of({
      ...savedProduct,
      sizes: [
        { ...savedProduct.sizes[0], name: 'm' },
        { ...savedProduct.sizes[0], name: '10' },
        { ...savedProduct.sizes[0], name: 'M' },
      ],
    }));

    const fixture = createForm();
    const customSizeInput: HTMLInputElement = fixture.nativeElement.querySelector('[data-size-price="10"]');

    expect(fixture.nativeElement.querySelectorAll('[data-size="M"]')).toHaveLength(1);
    expect(fixture.nativeElement.querySelectorAll('[data-size="m"]')).toHaveLength(0);
    expect(fixture.nativeElement.querySelector('[data-size="10"]')).not.toBeNull();
    expect(customSizeInput.id).not.toContain(' ');
    expect(fixture.nativeElement.querySelector(`label[for="${customSizeInput.id}"]`)).not.toBeNull();
  });

  it('adds boot size 10 and offers Big back embroidery', () => {
    const fixture = createForm();
    const placeOptions: string[] = Array.from(
      fixture.nativeElement.querySelectorAll('#embroidery-place option'),
      (option: HTMLOptionElement) => option.textContent?.trim() ?? '',
    );
    expect(placeOptions).toContain('Big front');
    expect(placeOptions).toContain('Big back');

    setValue(fixture, '#name', 'Work boot');
    setValue(fixture, '#style-number', 'BOOT-101');
    setValue(fixture, '#category', 'FOOTWEAR');
    setValue(fixture, '#base-price', '120.00');
    const bootCustomSize: HTMLInputElement = fixture.nativeElement.querySelector('#custom-size');
    bootCustomSize.value = '10';
    bootCustomSize.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    fixture.nativeElement.querySelector('.custom-size-button').click();
    fixture.detectChanges();
    const bootPrice: HTMLInputElement = fixture.nativeElement.querySelector('[data-size-price="10"]');
    bootPrice.value = '0';
    bootPrice.dispatchEvent(new Event('input', { bubbles: true }));
    setValue(fixture, '#embroidery-place', 'BIG_BACK');
    setValue(fixture, '#image', 'data:image/png;base64,abc');

    submit(fixture);

    expect(api.create).toHaveBeenCalledWith(expect.objectContaining({
      name: 'Work boot',
      category: 'FOOTWEAR',
      embroideryPlace: 'BIG_BACK',
      sizes: [{ name: '10', extraPrice: 0 }],
    }));

  });

  it('saves with the default zero extra price without extra interaction', () => {
    const fixture = createForm();
    setValue(fixture, '#name', 'Polo shirt');
    setValue(fixture, '#style-number', 'PS-101');
    setValue(fixture, '#category', 'TOPS');
    setValue(fixture, '#base-price', '24.00');
    selectSizes(fixture, 'M');
    setValue(fixture, '#colours', 'Blue');
    setValue(fixture, '#image', 'data:image/png;base64,abc');

    submit(fixture);

    expect(api.create).toHaveBeenCalledOnce();
    expect(api.create.mock.calls[0][0].sizes[0].extraPrice).toBe(0);
  });

  it('shows discount and extra price validation messages', () => {
    const fixture = createForm();
    fillRequiredFields(fixture);
    setValue(fixture, '[data-size-price="M"]', '-1');
    setValue(fixture, '#standard-discount', '101');

    submit(fixture);

    expect(fixture.nativeElement.textContent).toContain('Discount must be between 0 and 100.');
    expect(fixture.nativeElement.textContent).toContain('Price cannot be below 0.');
  });

  it('loads an existing product and submits edits using PUT', () => {
    routeId = '3';
    const fixture = createForm();
    fixture.detectChanges();
    const availabilitySwitch = fixture.nativeElement.querySelector('[role="switch"]');
    expect(availabilitySwitch.getAttribute('aria-label')).toBe('Availability for Polo shirt');
    setValue(fixture, '#name', 'Updated polo shirt');
    expect(availabilitySwitch.getAttribute('aria-label')).toBe('Availability for Polo shirt');
    selectSizes(fixture, 'M', 'XL');
    setValue(fixture, '[data-size-price="M"]', '0');
    setValue(fixture, '[data-size-price="XL"]', '4');
    setValue(fixture, '#colours', 'Blue, Red');
    setValue(fixture, '#standard-discount', '15');

    submit(fixture);

    expect(api.get).toHaveBeenCalledWith(3);
    expect(fixture.nativeElement.querySelector('.image-preview img')?.getAttribute('src'))
      .toBe('blob:product-image');
    expect(api.getImage).toHaveBeenCalledWith(savedProduct.imageUrl);
    expect(api.update).toHaveBeenCalledWith(3, {
      name: 'Updated polo shirt',
      description: 'Soft cotton blend',
      styleNumber: 'PS-101',
      category: 'TOPS',
      basePrice: 24,
      embroideryPlace: 'FRONT_TOP_LEFT',
      sizes: [
        { name: 'M', extraPrice: 0 },
        { name: 'XL', extraPrice: 4 },
      ],
      colours: ['Blue', 'Red'],
      standardDiscount: 15,
    });
  });

  it('does not let a late saved-image response replace the newly selected preview', () => {
    routeId = '3';
    const savedImageRequest = new Subject<Blob>();
    api.getImage.mockReturnValue(savedImageRequest);
    let finishFileRead: (() => void) | undefined;
    class PendingFileReader {
      result = 'data:image/png;base64,newimage';

      addEventListener(type: string, listener: EventListenerOrEventListenerObject): void {
        if (type === 'load' && typeof listener === 'function') {
          finishFileRead = () => listener(new Event('load'));
        }
      }

      readAsDataURL(): void {}
    }
    vi.stubGlobal('FileReader', PendingFileReader);
    const fixture = createForm();
    const input: HTMLInputElement = fixture.nativeElement.querySelector('#image');
    Object.defineProperty(input, 'files', {
      configurable: true,
      value: [new File(['new image'], 'new.png', { type: 'image/png' })],
    });
    input.dispatchEvent(new Event('change'));

    savedImageRequest.next(new Blob(['saved image']));
    finishFileRead!();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.image-preview img')?.getAttribute('src'))
      .toBe('data:image/png;base64,newimage');
    vi.unstubAllGlobals();
  });

  it('restores the saved preview after rejecting an image while editing', () => {
    routeId = '3';
    const fixture = createForm();
    const input: HTMLInputElement = fixture.nativeElement.querySelector('#image');

    for (const file of [
      new File(['text'], 'shirt.txt', { type: 'text/plain' }),
      new File([new Uint8Array(1024 * 1024 + 1)], 'large.png', { type: 'image/png' }),
    ]) {
      Object.defineProperty(input, 'files', { configurable: true, value: [file] });
      input.dispatchEvent(new Event('change'));
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.image-preview img')?.getAttribute('src'))
        .toBe('blob:product-image');
    }
  });

  it('shows a localized category and currency for an existing product', () => {
    routeId = '3';
    const fixture = createForm();

    expect(fixture.nativeElement.querySelector('.form-heading p').textContent).toContain('Tops');
    expect(fixture.nativeElement.querySelector('.form-heading p').textContent).toContain('$24.00');
    expect(fixture.nativeElement.textContent).toContain('Choose a PNG, JPEG, WebP, or GIF image (1 MB maximum).');
  });

  it('validates each selected size price independently', () => {
    const fixture = createForm();
    fillRequiredFields(fixture);
    selectSizes(fixture, 'M', 'XL');
    setValue(fixture, '[data-size-price="M"]', '0');
    setValue(fixture, '[data-size-price="XL"]', '-1');

    submit(fixture);

    expect(api.create).not.toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain('Price cannot be below 0.');
  });

  it('lets an existing product with no saved sizes select a size and update', () => {
    routeId = '3';
    api.get.mockReturnValue(of({ ...savedProduct, sizes: [] }));
    const fixture = createForm();
    fixture.detectChanges();

    setValue(fixture, '#name', 'Updated polo shirt');
    selectSizes(fixture, 'M');
    submit(fixture);

    expect(api.update).toHaveBeenCalledWith(
      3,
      expect.objectContaining({ sizes: [{ name: 'M', extraPrice: 0 }] }),
    );
    expect(fixture.nativeElement.textContent).not.toContain('Add at least one size.');
  });

  it('changes availability with a switch when updating a product', () => {
    routeId = '3';
    const fixture = createForm();
    fixture.detectChanges();

    const switchInput: HTMLInputElement = fixture.nativeElement.querySelector('input[role="switch"]');
    switchInput.checked = false;
    switchInput.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(api.setActive).toHaveBeenCalledWith(3, false);
  });

  it('restores availability after a status update fails', () => {
    routeId = '3';
    api.setActive.mockReturnValue(throwError(() => new Error('offline')));
    const fixture = createForm();
    fixture.detectChanges();

    const switchInput: HTMLInputElement = fixture.nativeElement.querySelector('input[role="switch"]');
    switchInput.checked = false;
    switchInput.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(switchInput.checked).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('Could not change the product status.');
  });

  it('rejects non-image files with a type-specific error', () => {
    const fixture = createForm();
    const input: HTMLInputElement = fixture.nativeElement.querySelector('#image');
    const textFile = new File(['text'], 'shirt.txt', { type: 'text/plain' });
    Object.defineProperty(input, 'files', { configurable: true, value: [textFile] });
    input.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Choose a supported image file.');
  });

  it('rejects image files larger than 1 MB', () => {
    const fixture = createForm();
    const input: HTMLInputElement = fixture.nativeElement.querySelector('#image');
    const largeImage = new File([new Uint8Array(1024 * 1024 + 1)], 'shirt.png', { type: 'image/png' });
    Object.defineProperty(input, 'files', { configurable: true, value: [largeImage] });
    input.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Choose an image smaller than 1 MB.');
  });

  it('reads accepted image files into the product preview', () => {
    class SuccessfulFileReader {
      result = 'data:image/png;base64,abc';

      addEventListener(type: string, listener: EventListenerOrEventListenerObject): void {
        if (type === 'load' && typeof listener === 'function') {
          listener(new Event('load'));
        }
      }

      readAsDataURL(): void {}
    }
    vi.stubGlobal('FileReader', SuccessfulFileReader);

    const fixture = createForm();
    const input: HTMLInputElement = fixture.nativeElement.querySelector('#image');
    const image = new File(['image'], 'shirt.png', { type: 'image/png' });
    Object.defineProperty(input, 'files', { configurable: true, value: [image] });
    input.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.image-preview img')?.getAttribute('src'))
      .toBe('data:image/png;base64,abc');
    vi.unstubAllGlobals();
  });

  it('shows a load error when an edit target cannot be fetched', () => {
    routeId = '404';
    api.get.mockReturnValue(throwError(() => new Error('not found')));
    const fixture = createForm();

    expect(fixture.nativeElement.textContent).toContain('Could not load this product.');
  });
});
