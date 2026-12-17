import React from 'react';
import { TRANSLATIONS, type Language } from '../i18n/translations';
import type { AppView, UserRole } from '../types';

interface MobileBottomNavProps {
  currentView: AppView;
  userRole: UserRole;
  onNavigate: (view: AppView) => void;
  unreadNotifications: number;
  language: Language;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  currentView,
  userRole,
  onNavigate,
  unreadNotifications,
  language,
}) => {
  const t = TRANSLATIONS[language];
  const isHousehold = currentView === 'household';
  const canAccessFullApp = userRole === 'admin' || userRole === 'mother';

  return (
    <nav
      aria-label="Mobile bottom navigation"
      className={`md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-light-outline-variant min-h-16 grid ${
        canAccessFullApp ? 'grid-cols-5' : 'grid-cols-4'
      } items-center px-1 pb-[env(safe-area-inset-bottom)] shadow-sm`}
    >
      {canAccessFullApp && (
        <button
          type="button"
          onClick={() => onNavigate('community')}
          className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl cursor-pointer transition-colors ${
            currentView === 'community'
              ? 'text-light-primary font-semibold'
              : 'text-light-on-surface-variant'
          }`}
        >
          <span className="material-symbols-outlined text-title-md" aria-hidden="true">
            forum
          </span>
          <span className="text-[11px] leading-tight truncate max-w-full px-1">
            {t.navCommunity}
          </span>
        </button>
      )}

      <button
        type="button"
        onClick={() => onNavigate('household')}
        className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl cursor-pointer transition-colors ${
          isHousehold ? 'text-light-primary font-semibold' : 'text-light-on-surface-variant'
        }`}
      >
        <span className="material-symbols-outlined text-title-md" aria-hidden="true">
          checklist
        </span>
        <span className="text-[11px] leading-tight truncate max-w-full px-1">{t.navHousehold}</span>
      </button>

      <button
        type="button"
        onClick={() => onNavigate('history')}
        className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl cursor-pointer transition-colors ${
          currentView === 'history'
            ? 'text-light-primary font-semibold'
            : 'text-light-on-surface-variant'
        }`}
      >
        <span className="material-symbols-outlined text-title-md" aria-hidden="true">
          history
        </span>
        <span className="text-[11px] leading-tight truncate max-w-full px-1">{t.navHistory}</span>
      </button>

      {canAccessFullApp ? (
        <button
          type="button"
          onClick={() => onNavigate('finance')}
          className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl cursor-pointer transition-colors ${
            currentView === 'finance'
              ? 'text-light-primary font-semibold'
              : 'text-light-on-surface-variant'
          }`}
        >
          <span className="material-symbols-outlined text-title-md" aria-hidden="true">
            account_balance_wallet
          </span>
          <span className="text-[11px] leading-tight truncate max-w-full px-1">
            {t.navFinance}
          </span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => onNavigate('alerts')}
          aria-current={currentView === 'alerts' ? 'page' : undefined}
          className={`relative flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl cursor-pointer transition-colors ${
            currentView === 'alerts'
              ? 'text-light-primary font-semibold'
              : 'text-light-on-surface-variant'
          }`}
        >
          <span className="material-symbols-outlined text-title-md" aria-hidden="true">
            notifications
          </span>
          {unreadNotifications > 0 && (
            <span className="absolute top-1.5 right-6 w-2 h-2 rounded-full bg-light-primary" />
          )}
          <span className="text-[11px] leading-tight truncate max-w-full px-1">{t.navAlerts}</span>
        </button>
      )}

      <button
        type="button"
        onClick={() => onNavigate('profile')}
        aria-current={currentView === 'profile' ? 'page' : undefined}
        className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl cursor-pointer transition-colors ${
          currentView === 'profile'
            ? 'text-light-primary font-semibold'
            : 'text-light-on-surface-variant'
        }`}
      >
        <span className="material-symbols-outlined text-title-md" aria-hidden="true">
          person
        </span>
        <span className="text-[11px] leading-tight truncate max-w-full px-1">{t.navProfile}</span>
      </button>
    </nav>
  );
};
