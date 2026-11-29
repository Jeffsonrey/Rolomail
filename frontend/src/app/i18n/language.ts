import { loadTranslations } from '@angular/localize';

/** Languages of RoloMail. English is the source language written in the templates. */
export type Language = 'en' | 'fr';

export const LANGUAGE_STORAGE_KEY = 'rolomail.language';

/** Saved choice first, then the browser language, then English. */
export function readLanguage(storage: Pick<Storage, 'getItem'>, browserLanguage: string): Language {
  const saved = storage.getItem(LANGUAGE_STORAGE_KEY);
  if (saved === 'en' || saved === 'fr') {
    return saved;
  }
  return browserLanguage.toLowerCase().startsWith('fr') ? 'fr' : 'en';
}

/**
 * Loads public/i18n/<lang>.json into $localize. Must run before the app starts,
 * because Angular reads the translations when it first renders a template.
 */
export async function applyLanguage(
  language: Language,
  fetchFile: typeof fetch,
  root: HTMLElement,
): Promise<void> {
  root.lang = language;
  if (language === 'en') {
    return;
  }
  const response = await fetchFile(`i18n/${language}.json`);
  if (!response.ok) {
    console.warn(`Translations for "${language}" not found, showing English.`);
    root.lang = 'en';
    return;
  }
  const file: { translations: Record<string, string> } = await response.json();
  loadTranslations(file.translations);
}
