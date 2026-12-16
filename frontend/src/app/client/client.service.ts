import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Client, ClientDetail, ClientRequest, CompanyContact, CompanyContactRequest, CompanyPerson, NegotiatedPrice, PriceLevel } from './client.model';

@Injectable({ providedIn: 'root' })
export class ClientService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api/clients';

  search(search: string): Observable<Client[]> {
    const params = new HttpParams().set('search', search);
    return this.http.get<Client[]>(this.baseUrl, { params });
  }

  get(id: number): Observable<ClientDetail> {
    return this.http.get<ClientDetail>(`${this.baseUrl}/${id}`);
  }

  getOwnContact(): Observable<CompanyContact> {
    return this.http.get<CompanyContact>(`${this.baseUrl}/me/contact`);
  }

  updateOwnContact(request: CompanyContactRequest): Observable<CompanyContact> {
    return this.http.put<CompanyContact>(`${this.baseUrl}/me/contact`, request);
  }

  listCompanyPeople(id: number): Observable<CompanyPerson[]> {
    return this.http.get<CompanyPerson[]>(`${this.baseUrl}/${id}/users`);
  }

  create(request: ClientRequest): Observable<Client> {
    return this.http.post<Client>(this.baseUrl, request);
  }

  update(id: number, request: ClientRequest): Observable<Client> {
    return this.http.put<Client>(`${this.baseUrl}/${id}`, request);
  }

  updatePriceLevel(id: number, priceLevel: PriceLevel): Observable<Client> {
    return this.http.put<Client>(`${this.baseUrl}/${id}/price-level`, { priceLevel });
  }

  getNegotiatedPrices(id: number): Observable<NegotiatedPrice[]> {
    return this.http.get<NegotiatedPrice[]>(`${this.baseUrl}/${id}/negotiated-prices`);
  }

  updateNegotiatedPrices(id: number, prices: NegotiatedPrice[]): Observable<void> {
    return this.http.put<void>(`${this.baseUrl}/${id}/negotiated-prices`, { prices });
  }
}
