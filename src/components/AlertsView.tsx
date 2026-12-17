import React from 'react';
import {
  TRANSLATIONS,
  formatDigits,
  formatRelativeTime,
  type Language,
} from '../i18n/translations';
import type { AppView, NotificationItem, UserRole } from '../types';

interface AlertsViewProps {
  language: Language;
  notifications: NotificationItem[];
  userRole: UserRole;
  onMarkAllRead: () => void;
  onSelectNotification: (targetView: AppView, id: string) => void;
  onNavigate: (view: AppView) => void;
}

function getAlertIcon(targetView: AppView): string {
  switch (targetView) {
    case 'household':
      return 'checklist';
    case 'history':
      return 'history';
    case 'finance':
      return 'account_balance_wallet';
    case 'community':
      return 'forum';
    case 'profile':
      return 'person';
    default:
      return 'notifications';
  }
}

function getTargetLabel(targetView: AppView, language: Language): string {
  const t = TRANSLATIONS[language];
  switch (targetView) {
    case 'household':
      return t.navHousehold;
    case 'history':
      return t.navHistory;
    case 'finance':
      return t.navFinance;
    case 'community':
      return t.navCommunity;
    case 'profile':
      return t.navProfile;
    default:
      return t.navAlerts;
  }
}

export const AlertsView: React.FC<AlertsViewProps> = ({
  language,
  notifications,
  userRole,
  onMarkAllRead,
  onSelectNotification,
  onNavigate,
}) => {
  const t = TRANSLATIONS[language];
  const [filterTab, setFilterTab] = React.useState<'all' | 'unread'>('all');

  const unreadCount = notifications.filter((n) => !n.read).length;
  const visibleAlerts =
    filterTab === 'unread' ? notifications.filter((n) => !n.read) : notifications;

  const resolveTargetView = (targetView: AppView): AppView => {
    if (
      userRole === 'member' &&
      targetView !== 'household' &&
      targetView !== 'history' &&
      targetView !== 'profile' &&
      targetView !== 'alerts'
    ) {
      return 'household';
    }
    return targetView;
  };

  return (
    <main className="max-w-4xl mx-auto px-3 sm:px-4 md:px-8 py-6 flex flex-col gap-6 pb-24 md:pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2.5">
            <h1 className="font-display text-headline-lg-mobile md:text-headline-lg text-light-on-surface">
              {t.notificationsTitle}
            </h1>
            {unreadCount > 0 && (
              <span className="px-2.5 py-0.5 rounded-lg bg-light-primary text-light-on-primary font-label text-label-sm font-semibold tabular-nums">
                {formatDigits(unreadCount, language)}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={onMarkAllRead}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-light-secondary-container text-light-on-secondary-container font-label text-label-md font-semibold hover:opacity-90 cursor-pointer"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                done_all
              </span>
              <span>{t.markAllRead}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate('household')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-light-outline-variant text-light-on-surface font-label text-label-md hover:bg-light-surface-container-low cursor-pointer"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              checklist
            </span>
            <span>{t.navHousehold}</span>
          </button>
        </div>
      </div>

      {/* Filter Switcher */}
      <div className="flex items-center justify-between gap-3">
        <div className="inline-flex items-center p-1 rounded-xl bg-light-surface-container border border-light-outline-variant">
          <button
            type="button"
            onClick={() => setFilterTab('all')}
            className={`px-3.5 py-1.5 rounded-lg font-label text-label-md cursor-pointer ${
              filterTab === 'all'
                ? 'bg-white text-light-on-surface font-semibold shadow-xs'
                : 'text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            {t.alertsAllTab} ({formatDigits(notifications.length, language)})
          </button>
          <button
            type="button"
            onClick={() => setFilterTab('unread')}
            className={`px-3.5 py-1.5 rounded-lg font-label text-label-md cursor-pointer ${
              filterTab === 'unread'
                ? 'bg-white text-light-on-surface font-semibold shadow-xs'
                : 'text-light-on-surface-variant hover:text-light-on-surface'
            }`}
          >
            {t.alertsUnreadTab} ({formatDigits(unreadCount, language)})
          </button>
        </div>
      </div>

      {/* Alerts List */}
      {visibleAlerts.length === 0 ? (
        <section className="bg-white border border-light-outline-variant rounded-2xl p-10 text-center flex flex-col items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-light-surface-container-low flex items-center justify-center text-light-on-surface-variant">
            <span className="material-symbols-outlined text-headline-sm" aria-hidden="true">
              notifications_none
            </span>
          </div>
          <p className="font-title text-title-md text-light-on-surface">{t.noNotificationsHint}</p>
        </section>
      ) : (
        <section className="flex flex-col gap-3">
          {visibleAlerts.map((item) => {
            const safeTarget = resolveTargetView(item.targetView);
            return (
              <article
                key={item.id}
                className={`rounded-2xl border p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors ${
                  item.read
                    ? 'bg-white border-light-outline-variant'
                    : 'bg-light-primary-container/25 border-light-primary/35'
                }`}
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <div
                    className={`w-10 h-10 rounded-xl shrink-0 flex items-center justify-center ${
                      item.read
                        ? 'bg-light-surface-container-low text-light-on-surface-variant'
                        : 'bg-light-primary text-light-on-primary'
                    }`}
                  >
                    <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                      {getAlertIcon(safeTarget)}
                    </span>
                  </div>
                  <div className="flex flex-col gap-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      {!item.read && (
                        <span
                          className="w-2 h-2 rounded-full bg-saffron shrink-0"
                          aria-label="Unread"
                        />
                      )}
                      <h2 className="font-title text-title-md text-light-on-surface">
                        {item.title}
                      </h2>
                      <span className="px-2 py-0.5 rounded-md bg-light-surface-container text-label-sm font-label text-light-on-surface-variant">
                        {getTargetLabel(safeTarget, language)}
                      </span>
                    </div>
                    <p className="text-body-md text-light-on-surface-variant">{item.body}</p>
                    <span className="text-label-sm text-light-on-surface-variant">
                      {formatRelativeTime(item.createdAt, item.timeLabel, language)}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onSelectNotification(safeTarget, item.id)}
                  className="self-start sm:self-center shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-light-outline-variant hover:border-light-primary text-light-on-surface font-label text-label-md font-medium cursor-pointer"
                >
                  <span>{t.openAlertTargetBtn}</span>
                  <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
                    arrow_forward
                  </span>
                </button>
              </article>
            );
          })}
        </section>
      )}
    </main>
  );
};
