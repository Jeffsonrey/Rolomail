import { Routes } from '@angular/router';

// Role-based pages and their guards are added by the feature tickets (login is ROL-12).
export const routes: Routes = [
  {
    path: 'clients/new',
    loadComponent: () => import('./client/client-form-page').then((m) => m.ClientFormPage),
  },
  {
    path: 'clients/:id',
    loadComponent: () => import('./client/client-form-page').then((m) => m.ClientFormPage),
  },
  {
    path: 'clients',
    loadComponent: () => import('./client/client-list-page').then((m) => m.ClientListPage),
  },
  {
    path: '',
    loadComponent: () => import('./pages/home-page').then((m) => m.HomePage),
  },
  {
    path: '**',
    loadComponent: () => import('./pages/not-found-page').then((m) => m.NotFoundPage),
  },
];
