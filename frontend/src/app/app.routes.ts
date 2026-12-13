import { Routes } from '@angular/router';
import { homeGuard, roleGuard, signedInGuard, signedOutGuard } from './auth/guards';

const roleHome = () => import('./pages/role-home-page').then((m) => m.RoleHomePage);

// Signed out, only the login page, the account request page (and the language switch) are open.
export const routes: Routes = [
  { path: '', pathMatch: 'full', canActivate: [homeGuard], children: [] },
  {
    path: 'login',
    canActivate: [signedOutGuard],
    loadComponent: () => import('./auth/login-page').then((m) => m.LoginPage),
  },
  {
    path: 'request-account',
    loadComponent: () => import('./auth/request-account-page').then((m) => m.RequestAccountPage),
  },
  {
    // Auth0 sends the person back here; the Auth0 SDK finishes the sign-in, then goes to "/".
    path: 'callback',
    loadComponent: () => import('./auth/callback-page').then((m) => m.CallbackPage),
  },

  // One home per role.
  { path: 'business-client', canActivate: [roleGuard('BUSINESS_CLIENT')], loadComponent: roleHome },
  { path: 'sales', canActivate: [roleGuard('SALES_REPRESENTATIVE')], loadComponent: roleHome },
  { path: 'embroidery', canActivate: [roleGuard('EMBROIDERY_EMPLOYEE')], loadComponent: roleHome },
  { path: 'admin', canActivate: [roleGuard('ADMINISTRATOR')], loadComponent: roleHome },

  // Accounts (ROL-15, ROL-16): only the Administrator creates, updates and deactivates accounts.
  {
    path: 'admin/accounts',
    canActivate: [roleGuard('ADMINISTRATOR')],
    loadComponent: () => import('./accounts/account-list-page').then((m) => m.AccountListPage),
  },
  {
    path: 'admin/accounts/new',
    canActivate: [roleGuard('ADMINISTRATOR')],
    loadComponent: () => import('./accounts/create-account-page').then((m) => m.CreateAccountPage),
  },
  {
    path: 'admin/accounts/:id',
    canActivate: [roleGuard('ADMINISTRATOR')],
    loadComponent: () => import('./accounts/account-detail-page').then((m) => m.AccountDetailPage),
  },

  // Products (System Document, Product Controller): clients browse, sales representatives manage.
  {
    path: 'products/new',
    canActivate: [roleGuard('SALES_REPRESENTATIVE')],
    loadComponent: () => import('./products/product-form').then((m) => m.ProductForm),
  },
  {
    path: 'products/:id/edit',
    canActivate: [roleGuard('SALES_REPRESENTATIVE')],
    loadComponent: () => import('./products/product-form').then((m) => m.ProductForm),
  },
  {
    path: 'products',
    canActivate: [roleGuard('BUSINESS_CLIENT', 'SALES_REPRESENTATIVE')],
    loadComponent: () => import('./products/product-catalog-page').then((m) => m.ProductCatalogPage),
  },

  {
    path: 'clients/new',
    canActivate: [roleGuard('SALES_REPRESENTATIVE')],
    loadComponent: () => import('./client/client-form-page').then((m) => m.ClientFormPage),
  },
  {
    path: 'clients/:id',
    canActivate: [roleGuard('SALES_REPRESENTATIVE')],
    loadComponent: () => import('./client/client-form-page').then((m) => m.ClientFormPage),
  },
  {
    path: 'clients',
    canActivate: [roleGuard('SALES_REPRESENTATIVE')],
    loadComponent: () => import('./client/client-list-page').then((m) => m.ClientListPage),
  },

  // Estimates (ROL-75): the Sales Representative generates the estimate of a reviewed order.
  {
    path: 'orders/:orderId/estimate',
    title: $localize`:@@page.title.estimate:Estimate`,
    canActivate: [roleGuard('SALES_REPRESENTATIVE')],
    loadComponent: () => import('./billing/estimate-page').then((m) => m.EstimatePage),
  },

  {
    path: 'forbidden',
    canActivate: [signedInGuard],
    loadComponent: () => import('./pages/forbidden-page').then((m) => m.ForbiddenPage),
  },
  {
    path: 'forgot-password',
    loadComponent: () => import('./auth/forgot-password-page').then((m) => m.ForgotPasswordPage),
  },
  {
    path: '**',
    loadComponent: () => import('./pages/not-found-page').then((m) => m.NotFoundPage),
  },
];
