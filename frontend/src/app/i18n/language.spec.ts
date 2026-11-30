import { clearTranslations } from '@angular/localize';
import { LANGUAGE_STORAGE_KEY, applyLanguage, readLanguage } from './language';
import english from '../../locale/messages.json';
import french from '../../../public/i18n/fr.json';

const storageWith = (value: string | null) => ({ getItem: () => value });

describe('readLanguage', () => {
  it('uses the saved language first', () => {
    expect(readLanguage(storageWith('fr'), 'en-CA')).toBe('fr');
  });

  it('uses French when the browser is in French and nothing is saved', () => {
    expect(readLanguage(storageWith(null), 'fr-CA')).toBe('fr');
  });

  it('falls back to English for any other browser language or a bad saved value', () => {
    expect(readLanguage(storageWith('de'), 'es-ES')).toBe('en');
  });

  it('reads the RoloMail key', () => {
    const storage = { getItem: vi.fn().mockReturnValue(null) };
    readLanguage(storage, 'en');
    expect(storage.getItem).toHaveBeenCalledWith(LANGUAGE_STORAGE_KEY);
  });
});

describe('applyLanguage', () => {
  afterEach(() => clearTranslations());

  it('loads nothing for English, the source language', async () => {
    const fetchFile = vi.fn();
    const root = document.createElement('html');

    await applyLanguage('en', fetchFile, root);

    expect(fetchFile).not.toHaveBeenCalled();
    expect(root.lang).toBe('en');
  });

  it('loads the French file and translates $localize messages', async () => {
    const fetchFile = vi.fn().mockResolvedValue(new Response(JSON.stringify(french)));
    const root = document.createElement('html');

    await applyLanguage('fr', fetchFile, root);

    expect(fetchFile).toHaveBeenCalledWith('i18n/fr.json');
    expect(root.lang).toBe('fr');
    expect($localize`:@@home.title:Welcome to RoloMail`).toBe('Bienvenue dans RoloMail');
  });

  it('stays in English when the file is missing', async () => {
    const fetchFile = vi.fn().mockResolvedValue(new Response('', { status: 404 }));
    const root = document.createElement('html');
    vi.spyOn(console, 'warn').mockImplementation(() => {});

    await applyLanguage('fr', fetchFile, root);

    expect(root.lang).toBe('en');
  });
});

describe('translation files', () => {
  it('has a French text for every key used in the templates', () => {
    expect(Object.keys(french.translations).sort()).toEqual(Object.keys(english.translations).sort());
  });
});
