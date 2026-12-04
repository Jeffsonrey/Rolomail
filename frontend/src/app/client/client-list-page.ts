import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Client } from './client.model';
import { ClientService } from './client.service';

@Component({
  selector: 'app-client-list-page',
  imports: [FormsModule, RouterLink],
  template: `
    <section class="page-heading">
      <div>
        <p class="eyebrow" i18n="@@clients.eyebrow">Client management</p>
        <h1 i18n="@@clients.title">Clients</h1>
      </div>
      <a class="button primary" routerLink="/clients/new" i18n="@@clients.add">Add client</a>
    </section>

    @if (saved) {
      <p class="notice success" role="status" i18n="@@clients.saved">Client saved successfully.</p>
    }

    <section class="panel" aria-labelledby="client-search-title">
      <label id="client-search-title" for="client-search" i18n="@@clients.searchLabel">Search by company name</label>
      <input
        id="client-search"
        type="search"
        name="search"
        [(ngModel)]="searchText"
        (ngModelChange)="searchClients()"
        i18n-placeholder="@@clients.searchPlaceholder"
        placeholder="Enter part of a company name"
      />
      @if (loading) {
        <p role="status" i18n="@@clients.loading">Loading clients…</p>
      } @else if (loadError) {
        <p class="notice error" role="alert" i18n="@@clients.loadError">Clients could not be loaded. Check that the API is running and try again.</p>
      } @else if (clients.length === 0) {
        <p class="empty-state" i18n="@@clients.empty">No clients match your search.</p>
      } @else {
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col" i18n="@@clients.company">Company</th>
                <th scope="col" i18n="@@clients.contact">Contact</th>
                <th scope="col" i18n="@@clients.email">Email</th>
                <th scope="col" i18n="@@clients.priceLevel">Price level</th>
                <th scope="col"><span class="visually-hidden" i18n="@@clients.actions">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              @for (client of clients; track client.id) {
                <tr>
                  <td>{{ client.companyName }}</td>
                  <td>{{ client.contactName }}</td>
                  <td><a [href]="'mailto:' + client.email">{{ client.email }}</a></td>
                  <td>
                    @if (client.priceLevel === 'STANDARD') {
                      <span i18n="@@clients.standard">Standard</span>
                    } @else {
                      <span i18n="@@clients.negotiated">Negotiated</span>
                    }
                  </td>
                  <td><a [routerLink]="['/clients', client.id]" i18n="@@clients.open">Open</a></td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
    </section>
    <p class="attribution" i18n="@@clients.geocodingAttribution">Location data © OpenStreetMap contributors.</p>
  `,
})
export class ClientListPage implements OnInit {
  private readonly clientService = inject(ClientService);
  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly route = inject(ActivatedRoute);
  searchText = '';
  clients: Client[] = [];
  loading = false;
  loadError = false;
  saved = false;

  ngOnInit(): void {
    this.route.queryParamMap.subscribe((params) => {
      this.saved = params.has('saved');
    });
    this.loadClients();
  }

  searchClients(): void {
    this.loadClients();
  }

  private loadClients(): void {
    this.loading = true;
    this.loadError = false;
    this.clientService.search(this.searchText).subscribe({
      next: (clients) => {
        this.clients = clients;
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
