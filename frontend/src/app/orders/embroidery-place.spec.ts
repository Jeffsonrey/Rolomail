import { isEmbroidered, placeDescription, placeName } from './embroidery-place';

describe('embroidery place names', () => {
  it('says the place is set by L’Équipeur (BR-20)', () => {
    expect(placeDescription('FRONT_TOP_LEFT')).toBe("Front top left, set by L'Équipeur");
    expect(placeName('BIG_BACK')).toBe('Big back');
    expect(isEmbroidered('LEFT_SLEEVE')).toBe(true);
  });

  it('says when a product is not embroidered', () => {
    expect(placeDescription('NONE')).toBe('No embroidery');
    expect(placeName('NONE')).toBe('No embroidery');
    expect(isEmbroidered('NONE')).toBe(false);
  });
});
