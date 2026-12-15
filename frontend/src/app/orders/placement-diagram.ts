import { Component, computed, input } from '@angular/core';
import { placeName } from './embroidery-place';

interface Marker {
  garment: 'shirt-front' | 'shirt-back' | 'cap-front';
  left: number;
  top: number;
}

/** Where the marker sits on each garment (Figma component "Placement diagram", 378:289). */
const shirtMarkers: Record<string, Marker> = {
  FRONT_TOP_LEFT: { garment: 'shirt-front', left: 69, top: 65 },
  FRONT_TOP_RIGHT: { garment: 'shirt-front', left: 125, top: 65 },
  LEFT_SLEEVE: { garment: 'shirt-front', left: 33, top: 51 },
  RIGHT_SLEEVE: { garment: 'shirt-front', left: 161, top: 51 },
  BIG_FRONT: { garment: 'shirt-front', left: 97, top: 105 },
  // Figma draws only "Big back"; the smaller back place uses the same back view.
  BACK: { garment: 'shirt-back', left: 97, top: 97 },
  BIG_BACK: { garment: 'shirt-back', left: 97, top: 97 },
};
const capMarker: Marker = { garment: 'cap-front', left: 97, top: 73 };
/** Only tops and outerwear are drawn as a shirt; pants and footwear keep the place as text only. */
const shirtCategories = new Set(['TOPS', 'OUTERWEAR']);

/**
 * Shows where L'Équipeur embroiders the product (BR-20). It is a picture only: the client cannot move the place.
 * Caps (Accessories) use the Cap variant; a product without embroidery shows no diagram.
 */
@Component({
  selector: 'app-placement-diagram',
  template: `
    @if (marker(); as marker) {
      <figure class="diagram" role="img" [attr.aria-label]="label()">
        <img class="garment" [src]="'/placement/' + marker.garment + '.svg'" width="180" height="170" alt="" />
        <span class="marker" [style.left.px]="marker.left" [style.top.px]="marker.top" aria-hidden="true">
          <img src="/placement/marker.svg" width="26" height="26" alt="" />
          <span class="marker-number">1</span>
        </span>
        <figcaption aria-hidden="true">
          @if (marker.garment === 'shirt-back') {
            <ng-container i18n="@@orders.backView">Back view</ng-container>
          } @else {
            <ng-container i18n="@@orders.frontView">Front view</ng-container>
          }
        </figcaption>
      </figure>
    }
  `,
  styles: `
    :host { display: block; }
    .diagram { background: var(--bg-input); border-radius: 16px; height: 210px; margin: 0; position: relative; width: 220px; }
    .garment { display: block; left: 20px; position: absolute; top: 14px; }
    .marker { height: 26px; position: absolute; width: 26px; }
    .marker img { display: block; }
    .marker-number {
      color: var(--text-on-accent);
      font-size: 12px;
      font-weight: 700;
      left: 0;
      line-height: 26px;
      position: absolute;
      text-align: center;
      top: 0;
      width: 26px;
    }
    figcaption { color: var(--text-muted); font-size: 12px; left: 16px; line-height: 1.4; position: absolute; top: 188px; }
  `,
})
export class PlacementDiagram {
  /** The product's embroidery place, for example FRONT_TOP_LEFT. */
  readonly place = input.required<string>();
  /** The product's category: Accessories are drawn as a cap, Tops and Outerwear as a shirt, others not at all. */
  readonly category = input<string>('');

  protected readonly marker = computed<Marker | null>(() => {
    const place = this.place();
    if (this.category() === 'ACCESSORIES' && place === 'BIG_FRONT') {
      return capMarker;
    }
    if (!shirtCategories.has(this.category())) {
      return null;
    }
    return shirtMarkers[place] ?? null;
  });

  protected readonly label = computed(
    () => $localize`:@@orders.diagramLabel:Embroidery place: ${placeName(this.place())}:place:`,
  );
}
