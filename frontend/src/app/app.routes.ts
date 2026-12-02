import { Routes } from '@angular/router';

// Role-based pages and their guards are added by the feature tickets (login is ROL-12).
export const routes: Routes = [
  {
    path: '',
    loadComponent: () => import('./pages/home-page').then((m) => m.HomePage),
  },
  {
    path: 'products/new',
    loadComponent: () => import('./products/product-form').then((m) => m.ProductForm),
  },
  {
    path: 'products/:id/edit',
    loadComponent: () => import('./products/product-form').then((m) => m.ProductForm),
  },
  {
    path: 'products',
    loadComponent: () => import('./products/product-catalog-page').then((m) => m.ProductCatalogPage),
  },
  {
    path: '**',
    loadComponent: () => import('./pages/not-found-page').then((m) => m.NotFoundPage),
  },
];
