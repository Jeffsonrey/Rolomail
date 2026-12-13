import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ProductService } from './product.service';

describe('ProductService', () => {
  let service: ProductService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(ProductService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('uses the product API for list, get, create, and update requests', () => {
    const product = {
      id: 1,
      name: 'Polo shirt',
      description: null,
      styleNumber: 'PS-101',
      category: 'TOPS',
      basePrice: 24,
      imageUrl: '/api/products/1/image',
      embroideryPlace: 'FRONT_TOP_LEFT',
      sizes: [{ name: 'M', extraPrice: 0 }],
      colours: ['Blue'],
      standardDiscount: 10,
      active: true,
    };

    service.list().subscribe((products) => expect(products).toEqual([product]));
    http.expectOne({ method: 'GET', url: '/api/products' }).flush([product]);

    service.listActive().subscribe((products) => expect(products).toEqual([product]));
    http.expectOne({ method: 'GET', url: '/api/products/active' }).flush([product]);

    service.search('Polo', 'TOPS', false).subscribe((products) => expect(products).toEqual([product]));
    http.expectOne('/api/products/search?name=Polo&category=TOPS&active=false').flush([product]);

    service.get(1).subscribe((result) => expect(result).toEqual(product));
    http.expectOne({ method: 'GET', url: '/api/products/1' }).flush(product);

    service.getImage('/api/products/1/image').subscribe((image) => {
      expect(image).toBeInstanceOf(Blob);
      expect(image.size).toBe(5);
    });
    http.expectOne({ method: 'GET', url: '/api/products/1/image' })
      .flush(new Blob(['image'], { type: 'image/png' }));

    const { id: _id, imageUrl: _imageUrl, ...responseInput } = product;
    const input = {
      ...responseInput,
      imageDataUrl: 'data:image/png;base64,abc',
      sizes: responseInput.sizes.map(({ name, extraPrice }) => ({ name, extraPrice })),
    };
    service.create(input).subscribe((result) => expect(result).toEqual(product));
    http.expectOne({ method: 'POST', url: '/api/products' }).flush(product);

    service.update(1, input).subscribe((result) => expect(result).toEqual(product));
    http.expectOne({ method: 'PUT', url: '/api/products/1' }).flush(product);

    service.setActive(1, false).subscribe((result) => expect(result.active).toBe(false));
    http.expectOne({ method: 'PATCH', url: '/api/products/1/status' }).flush({ ...product, active: false });
  });
});
