import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

export interface Product {
  id: number;
  name: string;
  description: string | null;
  styleNumber: string;
  category: string;
  basePrice: number;
  imageUrl: string;
  embroideryPlace: string;
  sizes: { name: string; extraPrice: number; standardClientPrice: number }[];
  colours: string[];
  standardDiscount: number;
  active: boolean;
}

export type ProductInput = Omit<Product, 'id' | 'active' | 'sizes' | 'imageUrl'> & {
  imageDataUrl?: string;
  sizes: { name: string; extraPrice: number }[];
};

@Injectable({ providedIn: 'root' })
export class ProductService {
  private readonly http = inject(HttpClient);
  private readonly url = '/api/products';

  list(): Observable<Product[]> {
    return this.http.get<Product[]>(this.url);
  }

  listActive(): Observable<Product[]> {
    return this.http.get<Product[]>(`${this.url}/active`);
  }

  search(name: string, category: string, active: boolean | null): Observable<Product[]> {
    let params = new HttpParams();
    if (name) params = params.set('name', name);
    if (category) params = params.set('category', category);
    if (active !== null) params = params.set('active', active);
    return this.http.get<Product[]>(`${this.url}/search`, { params });
  }

  get(id: number): Observable<Product> {
    return this.http.get<Product>(`${this.url}/${id}`);
  }

  getImage(imageUrl: string): Observable<Blob> {
    return this.http.get(imageUrl, { responseType: 'blob' });
  }

  create(product: ProductInput): Observable<Product> {
    return this.http.post<Product>(this.url, product);
  }

  update(id: number, product: ProductInput): Observable<Product> {
    return this.http.put<Product>(`${this.url}/${id}`, product);
  }

  setActive(id: number, active: boolean): Observable<Product> {
    return this.http.patch<Product>(`${this.url}/${id}/status`, { active });
  }
}
