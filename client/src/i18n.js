import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import ar from './locales/ar.json';

const LANG_KEY = 'erp-otts:lang';

export const SUPPORTED_LANGUAGES = [
  { code: 'ar', label: 'العربية', dir: 'rtl' },
];

function applyDirection() {
  document.documentElement.lang = 'ar';
  document.documentElement.dir = 'rtl';
}

applyDirection();

try {
  localStorage.setItem(LANG_KEY, 'ar');
} catch {
  /* storage unavailable */
}

i18n.use(initReactI18next).init({
  resources: {
    ar: { translation: ar },
  },
  lng: 'ar',
  fallbackLng: 'ar',
  interpolation: { escapeValue: false },
  react: { useSuspense: false },
});

export default i18n;
