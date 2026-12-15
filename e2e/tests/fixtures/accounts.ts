/** The development accounts (backend db/dev-seed). No password: the tests use the fake Auth0. */
export type TestAccount = {
  name: string;
  email: string;
  role: 'BUSINESS_CLIENT' | 'SALES_REPRESENTATIVE' | 'EMBROIDERY_EMPLOYEE' | 'ADMINISTRATOR';
  roleLabel: string;
  home: string;
  firstName: string;
  active: boolean;
  /** The company of a Business Client (ROL-26), as GET /api/me returns it. */
  companyId?: number | null;
  companyName?: string | null;
  preferredLanguage?: 'EN' | 'FR' | null;
};

export const accounts = {
  client: {
    name: 'Julie Tremblay', firstName: 'Julie', email: 'client@rolomail.test',
    role: 'BUSINESS_CLIENT', roleLabel: 'Business Client', home: '/business-client', active: true,
    companyId: 1, companyName: 'ABC Construction',
  },
  sales: {
    name: 'Marc Tremblay', firstName: 'Marc', email: 'sales@rolomail.test',
    role: 'SALES_REPRESENTATIVE', roleLabel: 'Sales Representative', home: '/sales', active: true,
  },
  embroidery: {
    name: 'Alex Gagnon', firstName: 'Alex', email: 'embroidery@rolomail.test',
    role: 'EMBROIDERY_EMPLOYEE', roleLabel: 'Embroidery Employee', home: '/embroidery', active: true,
  },
  admin: {
    name: 'Sophie Martin', firstName: 'Sophie', email: 'admin@rolomail.test',
    role: 'ADMINISTRATOR', roleLabel: 'Administrator', home: '/admin', active: true,
  },
  deactivated: {
    name: 'Paul Bouchard', firstName: 'Paul', email: 'inactive@rolomail.test',
    role: 'BUSINESS_CLIENT', roleLabel: 'Business Client', home: '/business-client', active: false,
  },
} satisfies Record<string, TestAccount>;
