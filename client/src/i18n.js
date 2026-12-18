import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import ar from './locales/ar.json';
import fr from './locales/fr.json';
import en from './locales/en.json';

const LANG_KEY = 'erp-otts:lang';

export const SUPPORTED_LANGUAGES = [
  { code: 'ar', label: 'العربية', dir: 'rtl' },
  { code: 'fr', label: 'Français', dir: 'ltr' },
  { code: 'en', label: 'English', dir: 'ltr' },
];

function normalizeLang(code) {
  return ['ar', 'fr', 'en'].includes(code) ? code : 'ar';
}

export function applyLanguageDirection(code) {
  const safe = normalizeLang(code);
  const meta = SUPPORTED_LANGUAGES.find((l) => l.code === safe) || SUPPORTED_LANGUAGES[0];
  document.documentElement.lang = safe;
  document.documentElement.dir = meta.dir;
  try {
    localStorage.setItem(LANG_KEY, safe);
  } catch {
    /* storage unavailable */
  }
  return safe;
}

export function setAppLanguage(code) {
  const safe = applyLanguageDirection(code);
  if (i18n.language !== safe) {
    i18n.changeLanguage(safe);
  }
  return safe;
}

let initialLang = 'ar';
try {
  initialLang = normalizeLang(localStorage.getItem(LANG_KEY));
} catch {
  initialLang = 'ar';
}

applyLanguageDirection(initialLang);

i18n.use(initReactI18next).init({
  resources: {
    ar: { translation: ar },
    fr: { translation: fr },
    en: { translation: en },
  },
  lng: initialLang,
  fallbackLng: 'ar',
  interpolation: { escapeValue: false },
  react: { useSuspense: false },
});

export default i18n;
