import { Routes } from '@angular/router';
import { homeGuard, roleGuard, signedInGuard, signedOutGuard } from './auth/guards';

const roleHome = () => import('./pages/role-home-page').then((m) => m.RoleHomePage);

// Signed out, only the login page, the account request page (and the language switch) are open.
export const routes: Routes = [
  { path: '', pathMatch: 'full', canActivate: [homeGuard], children: [] },
  {
    path: 'login',
    title: $localize`:@@page.title.login:Sign in`,
    canActivate: [signedOutGuard],
    loadComponent: () => import('./auth/login-page').then((m) => m.LoginPage),
  },
  {
    path: 'request-account',
    title: $localize`:@@page.title.requestAccount:Request account`,
    loadComponent: () => import('./auth/request-account-page').then((m) => m.RequestAccountPage),
  },
  {
    // Auth0 sends the person back here; the Auth0 SDK finishes the sign-in, then goes to "/".
    path: 'callback',
    title: $localize`:@@page.title.callback:Signing in`,
    loadComponent: () => import('./auth/callback-page').then((m) => m.CallbackPage),
  },

  // One home per role.
  { path: 'business-client', title: $localize`:@@page.title.home:Home`, canActivate: [roleGuard('BUSINESS_CLIENT')], loadComponent: roleHome },
  { path: 'sales', title: $localize`:@@page.title.home:Home`, canActivate: [roleGuard('SALES_REPRESENTATIVE')], loadComponent: roleHome },
  { path: 'embroidery', title: $localize`:@@page.title.home:Home`, canActivate: [roleGuard('EMBROIDERY_EMPLOYEE')], loadComponent: roleHome },
  { path: 'admin', title: $localize`:@@page.title.home:Home`, canActivate: [roleGuard('ADMINISTRATOR')], loadComponent: roleHome },

  {
    path: 'embroidery/jobs/:id',
    title: $localize`:@@emb.details:Job details`,
    canActivate: [roleGuard('EMBROIDERY_EMPLOYEE', 'SALES_REPRESENTATIVE')],
    loadComponent: () => import('./embroidery/job-details').then((m) => m.JobDetails),
  },
  {
    path: 'embroidery/jobs',
    title: $localize`:@@emb.title:Job board`,
    canActivate: [roleGuard('EMBROIDERY_EMPLOYEE', 'SALES_REPRESENTATIVE')],
    loadComponent: () => import('./embroidery/job-board').then((m) => m.JobBoard),
  },

  // UC-05: a Business Client edits the contact details of their own company.
  {
    path: 'business-client/company',
    title: $localize`:@@company.title:Company information`,
    canActivate: [roleGuard('BUSINESS_CLIENT')],
    loadComponent: () => import('./client/company-information-page').then((m) => m.CompanyInformationPage),
  },

  // Accounts (ROL-15, ROL-16): only the Administrator creates, updates and deactivates accounts.
  {
    path: 'admin/accounts',
    title: $localize`:@@page.title.accounts:Accounts`,
    canActivate: [roleGuard('ADMINISTRATOR')],
    loadComponent: () => import('./accounts/account-list-page').then((m) => m.AccountListPage),
  },
  {
    path: 'admin/accounts/new',
    title: $localize`:@@page.title.createAccount:Create account`,
    canActivate: [roleGuard('ADMINISTRATOR')],
    loadComponent: () => import('./accounts/create-account-page').then((m) => m.CreateAccountPage),
  },
  {
    path: 'admin/accounts/:id',
    title: $localize`:@@page.title.account:Account`,
    canActivate: [roleGuard('ADMINISTRATOR')],
    loadComponent: () => import('./accounts/account-detail-page').then((m) => m.AccountDetailPage),
  },

  // Products (System Document, Product Controller): clients browse, sales representatives manage.
  {
    path: 'products/new',
    title: $localize`:@@page.title.addProduct:Add product`,
    canActivate: [roleGuard('SALES_REPRESENTATIVE')],
    loadComponent: () => import('./products/product-form').then((m) => m.ProductForm),
  },
  {
    path: 'products/:id/edit',
    title: $localize`:@@page.title.editProduct:Edit product`,
    canActivate: [roleGuard('SALES_REPRESENTATIVE')],
    loadComponent: () => import('./products/product-form').then((m) => m.ProductForm),
  },
  {
    path: 'products',
    title: $localize`:@@page.title.catalog:Catalog`,
    canActivate: [roleGuard('BUSINESS_CLIENT', 'SALES_REPRESENTATIVE')],
    loadComponent: () => import('./products/product-catalog-page').then((m) => m.ProductCatalogPage),
  },

  // Placing an order (UC-17 with UC-04): step 1, choose products, and step 2, the needs sheet (ROL-74).
  {
    path: 'orders/new',
    title: $localize`:@@page.title.newOrder:New order`,
    canActivate: [roleGuard('BUSINESS_CLIENT')],
    loadComponent: () => import('./orders/new-order-page').then((m) => m.NewOrderPage),
  },
  {
    path: 'orders/draft',
    title: $localize`:@@page.title.needsSheet:Your needs sheet`,
    canActivate: [roleGuard('BUSINESS_CLIENT')],
    loadComponent: () => import('./orders/needs-sheet-page').then((m) => m.NeedsSheetPage),
  },
  // Placing an order (UC-17): step 3, the pick-up store of a draft (ROL-28).
  {
    path: 'orders/:id/pickup',
    title: $localize`:@@page.title.pickupStore:Pickup at a store`,
    canActivate: [roleGuard('BUSINESS_CLIENT')],
    loadComponent: () => import('./orders/order-pickup-page').then((m) => m.OrderPickupPage),
  },
  // Placing an order (UC-17): the confirmation with the order number (ROL-29).
  {
    path: 'orders/:id/placed',
    title: $localize`:@@page.title.orderPlaced:Order placed`,
    canActivate: [roleGuard('BUSINESS_CLIENT')],
    loadComponent: () => import('./orders/order-placed-page').then((m) => m.OrderPlacedPage),
  },

  {
    path: 'clients/new',
    title: $localize`:@@page.title.addClient:Add client`,
    canActivate: [roleGuard('SALES_REPRESENTATIVE')],
    loadComponent: () => import('./client/client-form-page').then((m) => m.ClientFormPage),
  },
  {
    path: 'clients/:id',
    title: $localize`:@@page.title.client:Client`,
    canActivate: [roleGuard('SALES_REPRESENTATIVE')],
    loadComponent: () => import('./client/client-form-page').then((m) => m.ClientFormPage),
  },
  {
    path: 'clients',
    title: $localize`:@@page.title.clients:Clients`,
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
    title: $localize`:@@page.title.forbidden:Access denied`,
    canActivate: [signedInGuard],
    loadComponent: () => import('./pages/forbidden-page').then((m) => m.ForbiddenPage),
  },
  {
    path: 'forgot-password',
    title: $localize`:@@page.title.forgotPassword:Forgot password`,
    loadComponent: () => import('./auth/forgot-password-page').then((m) => m.ForgotPasswordPage),
  },
  {
    path: '**',
    title: $localize`:@@page.title.notFound:Page not found`,
    loadComponent: () => import('./pages/not-found-page').then((m) => m.NotFoundPage),
  },
];
