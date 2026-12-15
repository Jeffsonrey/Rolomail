/**
 * Names of the embroidery places (System Document, BR-20). They reuse the product form's texts, so a place has the
 * same name everywhere in the app.
 */
const placeNames: Record<string, string> = {
  FRONT_TOP_LEFT: $localize`:@@products.embroideryFrontLeft:Front top left`,
  FRONT_TOP_RIGHT: $localize`:@@products.embroideryFrontRight:Front top right`,
  LEFT_SLEEVE: $localize`:@@products.embroideryLeftSleeve:Left sleeve`,
  RIGHT_SLEEVE: $localize`:@@products.embroideryRightSleeve:Right sleeve`,
  BACK: $localize`:@@products.embroideryBack:Back`,
  BIG_FRONT: $localize`:@@products.embroideryBigFront:Big front`,
  BIG_BACK: $localize`:@@products.embroideryBigBack:Big back`,
};

/** True when L'Équipeur embroiders this product somewhere. */
export function isEmbroidered(place: string): boolean {
  return place in placeNames;
}

/** "Front top left, set by L'Équipeur" (Figma NS-S1 and NS-S2), or "No embroidery". */
export function placeDescription(place: string): string {
  const name = placeNames[place];
  return name === undefined
    ? $localize`:@@orders.noEmbroidery:No embroidery`
    : $localize`:@@orders.placeSetBy:${name}:place:, set by L'Équipeur`;
}

/** The place name alone, for the needs sheet lines (Figma NS-S4). */
export function placeName(place: string): string {
  return placeNames[place] ?? $localize`:@@orders.noEmbroidery:No embroidery`;
}
