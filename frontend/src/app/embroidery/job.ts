export const places = {
  BIG_FRONT: $localize`:@@products.embroideryBigFront:Big front`,
  BIG_BACK: $localize`:@@products.embroideryBigBack:Big back`,
  FRONT_TOP_LEFT: $localize`:@@products.embroideryFrontLeft:Front top left`,
  FRONT_TOP_RIGHT: $localize`:@@products.embroideryFrontRight:Front top right`,
  LEFT_SLEEVE: $localize`:@@products.embroideryLeftSleeve:Left sleeve`,
  RIGHT_SLEEVE: $localize`:@@products.embroideryRightSleeve:Right sleeve`,
  BACK: $localize`:@@products.embroideryBack:Back`,
};

export interface Job {
  id: number;
  client: string;
  orderId: number;
  colour: string | null;
  salesRep: string | null;
  needsSheet: string | null;
  dstFilename: string | null;
  dstSource: 'CLIENT' | 'SALES' | 'DEMO' | null;
  category: string;
  orderStatus: 'DRAFT' | 'REVIEWED' | 'APPROVED' | 'IN_PRODUCTION' | 'READY';
  product: string;
  size: string;
  quantity: number;
  place: keyof typeof places;
  stitchText: string | null;
  logoPreview: string | null;
  receivedAt: string;
  status: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED';
}

export const steps = [
    { key: 'PENDING', label: $localize`:@@emb.pending:Pending`, color: '#756963' },
    { key: 'IN_PROGRESS', label: $localize`:@@emb.progress:In progress`, color: 'var(--bg-accent)' },
    { key: 'COMPLETED', label: $localize`:@@emb.completed:Completed`, color: '#288c4b' },
  ] as const;

export function logoAlt(job: Job) {
  return $localize`:@@emb.logo:Logo preview for ${job.client}:client: on ${job.product}:product:`;
}
