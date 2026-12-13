import { ChangeDetectorRef, Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { catchError, distinctUntilChanged, map, of, startWith, Subject, switchMap, timer } from 'rxjs';
import { LanguageService } from '../i18n/language.service';
import { Client } from './client.model';
import { ClientService } from './client.service';

@Component({
  selector: 'app-client-list-page',
  imports: [RouterLink],
  templateUrl: './client-list-page.html',
  styleUrls: ['./client-page.css', './client-list-page.css'],
})
export class ClientListPage implements OnInit {
  private readonly clientService = inject(ClientService);
  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly destroyRef = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute);
  private readonly searches = new Subject<string>();
  protected readonly creditFormat = new Intl.NumberFormat(inject(LanguageService).current === 'fr' ? 'fr-CA' : 'en-CA', {
    style: 'currency',
    currency: 'CAD',
  });
  clients: Client[] = [];
  loading = false;
  loadError = false;
  saved = false;

  ngOnInit(): void {
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.saved = params.has('saved');
      this.changeDetector.markForCheck();
    });
    this.searches.pipe(
      startWith(''),
      distinctUntilChanged(),
      switchMap((query) => (query ? timer(250) : of(0)).pipe(
        switchMap(() => {
          this.loading = true;
          this.loadError = false;
          this.changeDetector.markForCheck();
          return this.clientService.search(query).pipe(
            map((clients) => ({ clients, failed: false })),
            catchError(() => of({ clients: [], failed: true })),
          );
        }),
      )),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(({ clients, failed }) => {
      this.clients = clients;
      this.loading = false;
      this.loadError = failed;
      this.changeDetector.markForCheck();
    });
  }

  searchClients(query: string): void {
    this.searches.next(query.trim());
  }
}
