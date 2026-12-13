import { Pipe, PipeTransform, inject } from '@angular/core';
import { Language } from './language';
import { LanguageService } from './language.service';

export function formatCadCurrency(value: number | string | null | undefined, language: Language): string {
  if (value === null || value === undefined || value === '') {
    return '';
  }
  const amount = typeof value === 'string' ? Number(value) : value;
  if (!Number.isFinite(amount)) {
    return '';
  }
  return new Intl.NumberFormat(language === 'fr' ? 'fr-CA' : 'en-CA', {
    style: 'currency',
    currency: 'CAD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

@Pipe({ name: 'cadCurrency', standalone: true })
export class CadCurrencyPipe implements PipeTransform {
  private readonly language = inject(LanguageService);

  transform(value: number | string | null | undefined): string {
    return formatCadCurrency(value, this.language.current);
  }
}
