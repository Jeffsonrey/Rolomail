/// <reference types="@angular/localize" />

import { applyLanguage, readLanguage } from './app/i18n/language';

// 1. Load the translations of the saved language. 2. Only then import and start the app.
const language = readLanguage(localStorage, navigator.language);

applyLanguage(language, fetch.bind(window), document.documentElement)
  .then(() => import('./bootstrap'))
  .catch((err) => console.error(err));
