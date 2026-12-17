import React from 'react';
import type { Language } from '../i18n/translations';

interface LanguageSwitcherProps {
  language: Language;
  onChangeLanguage: (lang: Language) => void;
}

export const LanguageSwitcher: React.FC<LanguageSwitcherProps> = ({
  language,
  onChangeLanguage,
}) => {
  return (
    <div
      role="group"
      aria-label="Language switch"
      className="inline-flex items-center p-0.5 rounded-xl bg-light-surface-container border border-light-outline-variant shrink-0"
    >
      <button
        type="button"
        onClick={() => onChangeLanguage('my')}
        aria-pressed={language === 'my'}
        className={`px-2.5 py-1 rounded-lg font-label text-label-sm transition-colors cursor-pointer whitespace-nowrap ${
          language === 'my'
            ? 'bg-white text-light-primary shadow-xs font-semibold'
            : 'text-light-on-surface-variant hover:text-light-on-surface'
        }`}
      >
        မြန်မာ
      </button>
      <button
        type="button"
        onClick={() => onChangeLanguage('en')}
        aria-pressed={language === 'en'}
        className={`px-2.5 py-1 rounded-lg font-label text-label-sm transition-colors cursor-pointer whitespace-nowrap ${
          language === 'en'
            ? 'bg-white text-light-primary shadow-xs font-semibold'
            : 'text-light-on-surface-variant hover:text-light-on-surface'
        }`}
      >
        EN
      </button>
    </div>
  );
};
