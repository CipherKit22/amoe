import React from 'react';
import { TRANSLATIONS, formatDigits, type Language } from '../i18n/translations';
import type { AppView, FamilyHistoryItem, FamilyMember } from '../types';
import { Avatar } from './Avatar';

interface FamilyHistoryViewProps {
  language: Language;
  history: FamilyHistoryItem[];
  members: FamilyMember[];
  onNavigate: (view: AppView) => void;
}

const ACTION_META: Record<
  FamilyHistoryItem['actionType'],
  { icon: string; badgeClass: string; label: { my: string; en: string } }
> = {
  task_completed: {
    icon: 'check_circle',
    badgeClass: 'bg-status-green-bg text-status-green-text',
    label: { my: 'ပြီးစီးပြီး', en: 'Completed' },
  },
  task_started: {
    icon: 'play_circle',
    badgeClass: 'bg-status-yellow-bg text-status-yellow-text',
    label: { my: 'စတင်လုပ်ဆောင်', en: 'Started' },
  },
  task_created: {
    icon: 'add_task',
    badgeClass: 'bg-info-container text-on-info-container',
    label: { my: 'တာဝန်အသစ်', en: 'Assigned' },
  },
  task_reopened: {
    icon: 'refresh',
    badgeClass: 'bg-light-surface-container text-light-on-surface',
    label: { my: 'ပြန်ဖွင့်', en: 'Reopened' },
  },
  task_deleted: {
    icon: 'delete',
    badgeClass: 'bg-status-red-bg text-status-red-text',
    label: { my: 'ဖျက်သိမ်း', en: 'Removed' },
  },
  swap_requested: {
    icon: 'swap_horiz',
    badgeClass: 'bg-warning-container text-on-warning-container',
    label: { my: 'လဲလှယ်တောင်းဆို', en: 'Swap Req' },
  },
  swap_approved: {
    icon: 'handshake',
    badgeClass: 'bg-status-green-bg text-status-green-text',
    label: { my: 'လဲလှယ်အတည်ပြု', en: 'Swap Done' },
  },
  availability_updated: {
    icon: 'schedule',
    badgeClass: 'bg-light-secondary-container text-light-on-secondary-container',
    label: { my: 'အခြေအနေပြောင်း', en: 'Status' },
  },
  member_added: {
    icon: 'person_add',
    badgeClass: 'bg-light-primary-container text-light-on-primary-container',
    label: { my: 'မိသားစုဝင်သစ်', en: 'Member' },
  },
};

function formatHistoryTimestamp(iso: string, lang: Language): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString(lang === 'my' ? 'my-MM' : 'en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export const FamilyHistoryView: React.FC<FamilyHistoryViewProps> = ({
  language,
  history,
  members,
  onNavigate,
}) => {
  const t = TRANSLATIONS[language];
  const [selectedMemberId, setSelectedMemberId] = React.useState<string>('all');
  const [actionFilter, setActionFilter] = React.useState<'all' | 'completed'>('all');

  const filtered = React.useMemo(() => {
    return history.filter((item) => {
      if (selectedMemberId !== 'all' && item.actorId !== selectedMemberId) return false;
      if (actionFilter === 'completed' && item.actionType !== 'task_completed') return false;
      return true;
    });
  }, [history, selectedMemberId, actionFilter]);

  const completedCounts = React.useMemo(() => {
    const map = new Map<string, number>();
    for (const h of history) {
      if (h.actionType === 'task_completed') {
        map.set(h.actorId, (map.get(h.actorId) ?? 0) + 1);
      }
    }
    return map;
  }, [history]);

  return (
    <main className="max-w-6xl mx-auto px-3 sm:px-4 md:px-8 py-6 flex flex-col gap-6 pb-24 md:pb-12">
      {/* Header with Tasks Switcher */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-display text-headline-lg-mobile md:text-headline-lg text-light-on-surface">
            {t.historyTitle}
          </h1>
        </div>

        <div className="inline-flex flex-wrap items-center p-1 rounded-xl bg-light-surface-container border border-light-outline-variant self-start md:self-auto max-w-full">
          <button
            type="button"
            onClick={() => onNavigate('household')}
            className="px-3 py-1.5 rounded-lg text-light-on-surface-variant hover:text-light-on-surface font-label text-label-md cursor-pointer"
          >
            {t.tasksTabBoard}
          </button>
          <button
            type="button"
            className="px-3 py-1.5 rounded-lg bg-white text-light-on-surface font-label text-label-md font-semibold shadow-xs"
          >
            {t.tasksTabHistory}
          </button>
        </div>
      </div>

      {/* Member Contribution Summary Strip */}
      {members.length > 0 && (
        <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {members.map((m) => {
            const done = completedCounts.get(m.id) ?? 0;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() =>
                  setSelectedMemberId((prev) => (prev === m.id ? 'all' : m.id))
                }
                className={`text-left bg-white border rounded-2xl p-3.5 flex items-center gap-3 transition-colors cursor-pointer ${
                  selectedMemberId === m.id
                    ? 'border-light-primary bg-light-primary-container/30'
                    : 'border-light-outline-variant hover:border-light-primary/60'
                }`}
              >
                <Avatar avatarKey={m.avatarKey} alt={m.name} className="w-9 h-9" />
                <div className="flex flex-col min-w-0">
                  <span className="font-title text-title-md text-light-on-surface truncate">
                    {m.name}
                  </span>
                  <span className="text-label-sm text-light-on-surface-variant tabular-nums">
                    {formatDigits(done, language)}{' '}
                    {language === 'my' ? 'ခု ပြီးစီး' : 'tasks done'}
                  </span>
                </div>
              </button>
            );
          })}
        </section>
      )}

      {/* Filter Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-light-surface-container border border-light-outline-variant">
          {[
            { id: 'all' as const, label: t.allLabel },
            { id: 'completed' as const, label: t.colCompleted },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActionFilter(tab.id)}
              className={`px-3 py-1.5 rounded-lg font-label text-label-md cursor-pointer ${
                actionFilter === tab.id
                  ? 'bg-white text-light-on-surface font-semibold shadow-xs'
                  : 'text-light-on-surface-variant'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {selectedMemberId !== 'all' && (
          <button
            type="button"
            onClick={() => setSelectedMemberId('all')}
            className="text-label-md font-label text-light-primary hover:underline cursor-pointer"
          >
            {t.showAllBtn}
          </button>
        )}
      </div>

      {/* History Feed */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-light-outline-variant rounded-2xl p-10 flex flex-col items-center text-center gap-3">
          <span className="material-symbols-outlined text-headline-lg text-light-on-surface-variant">
            history
          </span>
          <h2 className="font-title text-title-lg text-light-on-surface">{t.historyEmptyTitle}</h2>
        </div>
      ) : (
        <div className="bg-white border border-light-outline-variant rounded-2xl divide-y divide-light-outline-variant overflow-hidden">
          {filtered.map((item) => {
            const meta = ACTION_META[item.actionType] ?? ACTION_META.task_created;
            const actorMember = members.find((m) => m.id === item.actorId);
            return (
              <div key={item.id} className="p-4 flex items-start gap-3.5">
                <Avatar
                  avatarKey={actorMember?.avatarKey ?? 'thiri'}
                  alt={item.actorName}
                  className="w-9 h-9"
                />
                <div className="flex-1 min-w-0 flex flex-col gap-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-title text-title-md text-light-on-surface">
                        {item.actorName}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-label-sm font-label ${meta.badgeClass}`}
                      >
                        <span className="material-symbols-outlined text-sm" aria-hidden="true">
                          {meta.icon}
                        </span>
                        {meta.label[language]}
                      </span>
                    </div>
                    <span className="text-label-sm text-light-on-surface-variant tabular-nums">
                      {formatHistoryTimestamp(item.createdAt, language)}
                    </span>
                  </div>
                  <p className="text-body-md text-light-on-surface-variant">{item.summary}</p>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </main>
  );
};
