import { HttpErrorResponse } from '@angular/common/http';
import { By } from '@angular/platform-browser';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { FormGroupDirective, NgControl } from '@angular/forms';
import { of, throwError } from 'rxjs';
import { ProductForm } from './product-form';
import { Product, ProductService } from './product.service';

const savedProduct: Product = {
  id: 3,
  name: 'Polo shirt',
  styleNumber: 'PS-101',
  category: 'TOPS',
  basePrice: 24,
  imageDataUrl: 'data:image/png;base64,abc',
  embroideryPlace: 'FRONT_TOP_LEFT',
  active: true,
};

describe('ProductForm', () => {
  let api: {
    get: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
    setActive: ReturnType<typeof vi.fn>;
  };
  let routeId: string | null;

  function createForm() {
    const fixture = TestBed.createComponent(ProductForm);
    fixture.detectChanges();
    return fixture;
  }

  function setValue(fixture: ReturnType<typeof createForm>, selector: string, value: string): void {
    if (selector === '#image') {
      fixture.debugElement.query(By.directive(FormGroupDirective))
        .injector.get(FormGroupDirective).form.get('imageDataUrl')?.setValue(value);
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
    setValue(fixture, '#image', 'data:image/png;base64,abc');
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
      create: vi.fn().mockReturnValue(of(savedProduct)),
      update: vi.fn().mockReturnValue(of(savedProduct)),
      setActive: vi.fn().mockImplementation((_id: number, active: boolean) =>
        of({ ...savedProduct, active }),
      ),
    };
    TestBed.configureTestingModule({
      imports: [ProductForm],
      providers: [
        provideRouter([{ path: 'products', component: ProductForm }]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => routeId } } } },
        { provide: ProductService, useValue: api },
      ],
    });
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
      styleNumber: 'PS-101',
      category: 'TOPS',
      basePrice: 24,
      imageDataUrl: 'data:image/png;base64,abc',
      embroideryPlace: 'NONE',
    });
    expect(fixture.nativeElement.textContent).toContain('this product already exists.');
  });

  it('creates a valid product', () => {
    const fixture = createForm();
    fillRequiredFields(fixture);

    submit(fixture);

    expect(api.create).toHaveBeenCalledOnce();
    expect(fixture.nativeElement.textContent).not.toContain('Could not save the product.');
  });

  it('loads an existing product and submits edits using PUT', () => {
    routeId = '3';
    const fixture = createForm();
    fixture.detectChanges();
    setValue(fixture, '#name', 'Updated polo shirt');

    submit(fixture);

    expect(api.get).toHaveBeenCalledWith(3);
    expect(api.update).toHaveBeenCalledWith(3, expect.objectContaining({ name: 'Updated polo shirt' }));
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
