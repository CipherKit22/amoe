import React from 'react';
import { TRANSLATIONS, formatDigits, type Language } from '../i18n/translations';
import type { AppView, AuthUser, FamilyMember } from '../types';
import { Avatar } from './Avatar';
import { LanguageSwitcher } from './LanguageSwitcher';

interface AppHeaderProps {
  currentView: AppView;
  onNavigate: (view: AppView) => void;
  unreadNotifications: number;
  onOpenComposer: () => void;
  authUser: AuthUser | null;
  currentUser: FamilyMember | null;
  language: Language;
  onChangeLanguage: (lang: Language) => void;
}

export const AppHeader: React.FC<AppHeaderProps> = ({
  currentView,
  onNavigate,
  unreadNotifications,
  onOpenComposer,
  authUser,
  currentUser,
  language,
  onChangeLanguage,
}) => {
  const t = TRANSLATIONS[language];
  const isHouseholdActive = currentView === 'household';
  const canAccessFullApp = authUser?.role === 'admin' || authUser?.role === 'mother';

  const navItems: { id: AppView; label: string }[] = canAccessFullApp
    ? [
        { id: 'community', label: t.navCommunity },
        { id: 'household', label: t.navHousehold },
        { id: 'history', label: t.navHistory },
        { id: 'finance', label: t.navFinance },
        { id: 'alerts', label: t.navAlerts },
      ]
    : [
        { id: 'household', label: t.navHousehold },
        { id: 'history', label: t.navHistory },
        { id: 'alerts', label: t.navAlerts },
      ];

  const displayName = currentUser?.name ?? authUser?.name ?? t.navProfile;

  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-light-outline-variant">
      <div className="max-w-7xl mx-auto px-3 sm:px-4 md:px-8 h-16 flex items-center justify-between gap-3">
        {/* Zone 1: Brand Wordmark (Press logo or text to reach Home screen) */}
        <button
          type="button"
          onClick={() => onNavigate(canAccessFullApp ? 'community' : 'household')}
          className="flex items-center gap-2.5 min-w-0 shrink text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary rounded-xl cursor-pointer"
        >
          <div className="w-9 h-9 rounded-xl bg-light-primary flex items-center justify-center text-light-on-primary shrink-0">
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              cottage
            </span>
          </div>
          <span className="font-display text-title-md text-light-on-surface truncate font-bold">
            {t.brandName}
          </span>
        </button>

        {/* Zone 2: Role-Filtered Navigation */}
        <nav aria-label="Main navigation" className="hidden md:flex items-center gap-1">
          {navItems.map((item) => {
            const active =
              item.id === 'household' ? isHouseholdActive : currentView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`px-3 py-1.5 rounded-xl font-label text-label-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-light-primary-container text-light-on-primary-container font-semibold'
                    : 'text-light-on-surface-variant hover:text-light-on-surface hover:bg-light-surface-container-low'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Actions & Profile Link */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <div className="hidden sm:block">
            <LanguageSwitcher language={language} onChangeLanguage={onChangeLanguage} />
          </div>

          <button
            type="button"
            onClick={() => onNavigate('alerts')}
            aria-label={t.navAlerts}
            aria-current={currentView === 'alerts' ? 'page' : undefined}
            className={`relative inline-flex items-center justify-center w-9 h-9 rounded-xl border transition-colors cursor-pointer shrink-0 ${
              currentView === 'alerts'
                ? 'bg-light-primary-container border-light-primary text-light-on-primary-container'
                : 'bg-light-surface-container-low border-light-outline-variant text-light-on-surface hover:bg-light-surface-container'
            }`}
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              notifications
            </span>
            {unreadNotifications > 0 && (
              <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-light-primary text-light-on-primary text-[10px] font-label flex items-center justify-center tabular-nums">
                {formatDigits(unreadNotifications, language)}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => onNavigate('profile')}
            aria-label={t.navProfile}
            aria-current={currentView === 'profile' ? 'page' : undefined}
            title={displayName}
            className={`w-9 h-9 rounded-full shrink-0 cursor-pointer flex items-center justify-center transition-all ${
              currentView === 'profile'
                ? 'ring-2 ring-light-primary ring-offset-2'
                : 'hover:opacity-90'
            }`}
          >
            <Avatar
              avatarKey={currentUser?.avatarKey ?? authUser?.avatarKey ?? 'thiri'}
              alt={displayName}
              className="w-9 h-9"
            />
          </button>

          {canAccessFullApp && (
            <button
              type="button"
              onClick={onOpenComposer}
              aria-label={t.newPostBtn}
              className="inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3.5 h-9 rounded-xl bg-saffron hover:bg-saffron-hover text-on-saffron font-label text-label-md font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                add
              </span>
              <span className="hidden sm:inline">{t.newPostBtn}</span>
            </button>
          )}
        </div>
      </div>

      {/* Slim Mobile Quick Strip */}
      <div className="md:hidden border-t border-light-outline-variant bg-light-surface-container-low px-3 h-10 flex items-center justify-between gap-2 overflow-x-auto">
        <div className="flex items-center gap-1">
          {navItems.map((item) => {
            const active =
              item.id === 'household' ? isHouseholdActive : currentView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`px-2.5 py-1 rounded-lg font-label text-label-sm whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-white text-light-primary font-semibold shadow-xs'
                    : 'text-light-on-surface-variant'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>
    </header>
  );
};
