import { DEFAULT_LOCALE, SUPPORTED_LOCALES, type Locale } from '@hr/shared';
import i18n from 'i18next';
import LanguageDetector from 'i18next-browser-languagedetector';
import { initReactI18next } from 'react-i18next';
import { en } from './en';
import { es } from './es';

// Idioma de esta instalación (APP_LANG, lo escribe el contenedor en config.js): se usa cuando el navegador
// pide uno que la app no tiene. La elección de cada persona en Ajustes sigue mandando.
const runtimeLang = (globalThis as { __HR_CONFIG__?: { appLang?: string } }).__HR_CONFIG__?.appLang;
const installLang: Locale = (SUPPORTED_LOCALES as readonly string[]).includes(runtimeLang ?? '') ? (runtimeLang as Locale) : DEFAULT_LOCALE;

void i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: { es: { translation: es }, en: { translation: en } },
    fallbackLng: installLang,
    supportedLngs: [...SUPPORTED_LOCALES],
    nonExplicitSupportedLngs: true,
    interpolation: { escapeValue: false },
    detection: { order: ['localStorage', 'navigator'], caches: ['localStorage'] },
  });

i18n.on('languageChanged', (lng) => {
  document.documentElement.lang = lng;
});

export default i18n;
