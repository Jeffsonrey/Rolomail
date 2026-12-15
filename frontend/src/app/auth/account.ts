/** The four roles of RoloMail. Same names as the backend Role enum. */
export type Role = 'BUSINESS_CLIENT' | 'SALES_REPRESENTATIVE' | 'EMBROIDERY_EMPLOYEE' | 'ADMINISTRATOR';

/** The signed-in person, as returned by GET /api/me. */
export interface Account {
  name: string;
  email: string;
  role: Role;
  /** The company of a Business Client (ROL-26); null for other roles and for a client not linked yet. */
  companyId?: number | null;
  companyName?: string | null;
  preferredLanguage?: 'EN' | 'FR' | null;
}

/** Where each role lands after signing in. */
export const HOME_BY_ROLE: Record<Role, string> = {
  BUSINESS_CLIENT: '/business-client',
  SALES_REPRESENTATIVE: '/sales',
  EMBROIDERY_EMPLOYEE: '/embroidery',
  ADMINISTRATOR: '/admin',
};

export const ALL_ROLES = Object.keys(HOME_BY_ROLE) as Role[];

/** The role name shown to people, in the current language. */
export function roleLabel(role: Role): string {
  switch (role) {
    case 'BUSINESS_CLIENT':
      return $localize`:@@role.businessClient:Business Client`;
    case 'SALES_REPRESENTATIVE':
      return $localize`:@@role.salesRepresentative:Sales Representative`;
    case 'EMBROIDERY_EMPLOYEE':
      return $localize`:@@role.embroideryEmployee:Embroidery Employee`;
    case 'ADMINISTRATOR':
      return $localize`:@@role.administrator:Administrator`;
  }
}
