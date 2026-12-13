import { formatCadCurrency } from './cad-currency.pipe';

describe('formatCadCurrency', () => {
  it('uses the Canadian English and French currency formats', () => {
    expect(formatCadCurrency(1234.5, 'en')).toBe('$1,234.50');
    expect(formatCadCurrency(1234.5, 'fr')).toBe('1\u00a0234,50\u00a0$');
  });

  it('renders no currency for blank or non-numeric values', () => {
    expect(formatCadCurrency(null, 'en')).toBe('');
    expect(formatCadCurrency('', 'fr')).toBe('');
    expect(formatCadCurrency('invalid', 'en')).toBe('');
  });
});
