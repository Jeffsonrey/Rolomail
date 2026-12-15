import { TestBed } from '@angular/core/testing';
import { PlacementDiagram } from './placement-diagram';

describe('PlacementDiagram', () => {
  function render(place: string, category = 'TOPS') {
    const fixture = TestBed.createComponent(PlacementDiagram);
    fixture.componentRef.setInput('place', place);
    fixture.componentRef.setInput('category', category);
    fixture.detectChanges();
    const element: HTMLElement = fixture.nativeElement;
    const marker = element.querySelector<HTMLElement>('.marker');
    return {
      element,
      garment: element.querySelector('.garment')?.getAttribute('src'),
      position: marker ? [marker.style.left, marker.style.top] : null,
      label: element.querySelector('figure')?.getAttribute('aria-label'),
      caption: element.querySelector('figcaption')?.textContent?.trim(),
    };
  }

  it.each([
    ['FRONT_TOP_LEFT', 'shirt-front', '69px', '65px', 'Front view'],
    ['FRONT_TOP_RIGHT', 'shirt-front', '125px', '65px', 'Front view'],
    ['LEFT_SLEEVE', 'shirt-front', '33px', '51px', 'Front view'],
    ['RIGHT_SLEEVE', 'shirt-front', '161px', '51px', 'Front view'],
    ['BIG_FRONT', 'shirt-front', '97px', '105px', 'Front view'],
    ['BACK', 'shirt-back', '97px', '97px', 'Back view'],
    ['BIG_BACK', 'shirt-back', '97px', '97px', 'Back view'],
  ])('puts the %s marker where Figma draws it', (place, garment, left, top, caption) => {
    const diagram = render(place);

    expect(diagram.garment).toBe(`/placement/${garment}.svg`);
    expect(diagram.position).toEqual([left, top]);
    expect(diagram.caption).toBe(caption);
  });

  it('draws accessories with a big front place as a cap', () => {
    const diagram = render('BIG_FRONT', 'ACCESSORIES');

    expect(diagram.garment).toBe('/placement/cap-front.svg');
    expect(diagram.position).toEqual(['97px', '73px']);
  });

  it('draws outerwear as a shirt too', () => {
    expect(render('BACK', 'OUTERWEAR').garment).toBe('/placement/shirt-back.svg');
  });

  it.each(['BOTTOMS', 'FOOTWEAR', 'ACCESSORIES'])('draws no shirt for %s, which keep the place as text', (category) => {
    expect(render('FRONT_TOP_LEFT', category).element.querySelector('figure')).toBeNull();
  });

  it('names the place for screen readers', () => {
    expect(render('FRONT_TOP_LEFT').label).toBe('Embroidery place: Front top left');
  });

  it('shows nothing for a product without embroidery', () => {
    expect(render('NONE', 'FOOTWEAR').element.querySelector('figure')).toBeNull();
  });
});
