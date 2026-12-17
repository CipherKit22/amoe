import React from 'react';
import {
  TRANSLATIONS,
  formatDigits,
  type Language,
} from '../i18n/translations';
import type {
  AuthUser,
  AvailabilityStatus,
  AvatarKey,
  FamilyMember,
  GeneratedMemberCredentials,
  TimeSlot,
} from '../types';
import { Avatar } from './Avatar';
import { LanguageSwitcher } from './LanguageSwitcher';

interface ProfileViewProps {
  language: Language;
  onChangeLanguage: (lang: Language) => void;
  authUser: AuthUser | null;
  members: FamilyMember[];
  currentUser: FamilyMember | null;
  myTasksCount: number;
  savedPostsCount: number;
  generatedCredentials: GeneratedMemberCredentials | null;
  sessionCredentials?: Record<string, GeneratedMemberCredentials>;
  onDismissCredentials: () => void;
  onCreateMember: (payload: {
    name: string;
    roleLabel: string;
    availableSlots: TimeSlot[];
    avatarKey: AvatarKey;
    loginId?: string;
    password?: string;
  }) => Promise<string | null> | string | null;
  onUpdateAvailability: (memberId: string, status: AvailabilityStatus, label: string) => void;
  onUpdateSchedule: (
    memberId: string,
    availableSlots: TimeSlot[]
  ) => Promise<boolean> | boolean;
  onResetCredentials: (memberId: string) => Promise<void> | void;
  onDeleteMember: (memberId: string) => Promise<void> | void;
  onLogout: () => void;
}

const FAMILY_RELATIONS: {
  id: 'father' | 'son' | 'daughter' | 'other';
  avatarKey: Exclude<AvatarKey, 'anon'>;
  label: { my: string; en: string };
}[] = [
  { id: 'father', avatarKey: 'koaung', label: { my: 'ဖေဖေ', en: 'Father' } },
  { id: 'son', avatarKey: 'maungmaung', label: { my: 'သား', en: 'Son' } },
  { id: 'daughter', avatarKey: 'hinn', label: { my: 'သမီး', en: 'Daughter' } },
  { id: 'other', avatarKey: 'thiri', label: { my: 'အခြား', en: 'Other' } },
];

const STATUS_DOTS: Record<AvailabilityStatus, string> = {
  available: 'bg-status-green',
  partially: 'bg-status-yellow',
  busy: 'bg-status-red',
  rest: 'bg-status-red',
};

const STATUS_PILLS: Record<AvailabilityStatus, string> = {
  available: 'bg-status-green-bg text-status-green-text border-status-green/40',
  partially: 'bg-status-yellow-bg text-status-yellow-text border-status-yellow/40',
  busy: 'bg-status-red-bg text-status-red-text border-status-red/40',
  rest: 'bg-status-red-bg text-status-red-text border-status-red/40',
};

function createEmptySlot(idx: number): TimeSlot {
  return {
    id: `slot-${Date.now()}-${idx}`,
    from: '17:00',
    to: '19:00',
  };
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  language,
  onChangeLanguage,
  authUser,
  members,
  currentUser,
  myTasksCount,
  savedPostsCount,
  generatedCredentials,
  sessionCredentials = {},
  onDismissCredentials,
  onCreateMember,
  onUpdateAvailability,
  onUpdateSchedule,
  onResetCredentials,
  onDeleteMember,
  onLogout,
}) => {
  const t = TRANSLATIONS[language];
  const isManager = authUser?.role === 'mother' || authUser?.role === 'admin';

  // Add Member Form State
  const [name, setName] = React.useState('');
  const [relationId, setRelationId] = React.useState<'father' | 'son' | 'daughter' | 'other'>('father');
  const [slots, setSlots] = React.useState<TimeSlot[]>([
    { id: 'slot-init-1', from: '07:00', to: '08:30' },
    { id: 'slot-init-2', from: '18:00', to: '20:00' },
  ]);
  const [customLoginId, setCustomLoginId] = React.useState('');
  const [customPassword, setCustomPassword] = React.useState('');
  const [error, setError] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);

  // Own Schedule Editor State
  const [editingOwnSchedule, setEditingOwnSchedule] = React.useState(false);
  const [ownSlots, setOwnSlots] = React.useState<TimeSlot[]>(
    currentUser?.availableSlots?.length
      ? currentUser.availableSlots
      : [{ id: 'own-slot-1', from: '09:00', to: '11:00' }]
  );
  const [ownScheduleError, setOwnScheduleError] = React.useState('');
  const [savingOwnSchedule, setSavingOwnSchedule] = React.useState(false);

  // Copy feedback state
  const [copiedField, setCopiedField] = React.useState<'id' | 'pw' | 'both' | null>(null);
  const [resettingMemberId, setResettingMemberId] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (currentUser) {
      setOwnSlots(
        currentUser.availableSlots?.length
          ? currentUser.availableSlots
          : [{ id: `own-${Date.now()}`, from: '09:00', to: '11:00' }]
      );
    }
  }, [currentUser]);

  const activeName = currentUser?.name ?? authUser?.name ?? '';
  const activeAvatar = currentUser?.avatarKey ?? authUser?.avatarKey ?? 'thiri';
  const contactText = authUser?.phone || authUser?.email || (authUser?.loginId ? `ID: ${authUser.loginId}` : '—');

  const statusLabelFor = (status: AvailabilityStatus) => {
    if (status === 'available') return t.statusAvailable;
    if (status === 'partially') return t.statusPartially;
    if (status === 'busy') return t.statusBusy;
    return t.statusRest;
  };

  const handleCopy = async (text: string, field: 'id' | 'pw' | 'both') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      window.setTimeout(() => setCopiedField(null), 2000);
    } catch {
      // Clipboard blocked; leave selectable text visible
    }
  };

  const validateSlots = (list: TimeSlot[]): string | null => {
    if (list.length === 0) {
      return language === 'my'
        ? 'အားလပ်ချိန် အနည်းဆုံး ၁ ခု ထည့်သွင်းပါ။'
        : 'Please add at least 1 available time slot.';
    }
    for (const s of list) {
      if (!s.from || !s.to || s.from >= s.to) {
        return language === 'my'
          ? 'အားလပ်ချိန် "မှ" သည် "ထိ" ထက် စောရပါမည်။'
          : 'Start time ("From") must be earlier than end time ("To").';
      }
    }
    return null;
  };

  const handleAddMemberSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError(
        language === 'my'
          ? 'အမည်ကို ဖြည့်သွင်းပါ။'
          : 'Please enter the family member name.'
      );
      return;
    }

    const slotErr = validateSlots(slots);
    if (slotErr) {
      setError(slotErr);
      return;
    }

    if (customLoginId.trim() && !/^[a-zA-Z0-9._-]{3,40}$/.test(customLoginId.trim())) {
      setError(
        language === 'my'
          ? 'Login ID သည် အင်္ဂလိပ်စာလုံးနှင့် ဂဏန်း ၃-၄၀ လုံးအတွင်း ဖြစ်ရပါမည်။'
          : 'Login ID must be 3–40 letters, numbers, dots, underscores, or hyphens.'
      );
      return;
    }

    if (customPassword.trim() && customPassword.trim().length < 6) {
      setError(
        language === 'my'
          ? 'စကားဝှက်သည် အနည်းဆုံး ၆ လုံး ရှိရပါမည်။'
          : 'Password must be at least 6 characters.'
      );
      return;
    }

    setError('');
    setSubmitting(true);
    const chosenRelation =
      FAMILY_RELATIONS.find((r) => r.id === relationId) ?? FAMILY_RELATIONS[0];
    const errMsg = await onCreateMember({
      name: name.trim(),
      roleLabel: chosenRelation.label[language],
      availableSlots: slots.map((s, idx) => ({
        id: s.id || `slot-${idx + 1}`,
        from: s.from,
        to: s.to,
      })),
      avatarKey: chosenRelation.avatarKey,
      loginId: customLoginId.trim() || undefined,
      password: customPassword.trim() || undefined,
    });
    setSubmitting(false);
    if (!errMsg) {
      setName('');
      setCustomLoginId('');
      setCustomPassword('');
      setSlots([
        { id: `slot-${Date.now()}-1`, from: '07:00', to: '08:30' },
        { id: `slot-${Date.now()}-2`, from: '18:00', to: '20:00' },
      ]);
    } else {
      setError(errMsg);
    }
  };

  const handleSaveOwnSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    const slotErr = validateSlots(ownSlots);
    if (slotErr) {
      setOwnScheduleError(slotErr);
      return;
    }
    setOwnScheduleError('');
    setSavingOwnSchedule(true);
    const ok = await onUpdateSchedule(currentUser.id, ownSlots);
    setSavingOwnSchedule(false);
    if (ok) {
      setEditingOwnSchedule(false);
    }
  };

  return (
    <main className="max-w-6xl mx-auto px-3 sm:px-4 md:px-8 py-6 sm:py-8 flex flex-col gap-6 pb-24 md:pb-12">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h1 className="font-display text-headline-lg-mobile md:text-headline-lg text-light-on-surface">
          {t.profileTitle}
        </h1>

        <button
          type="button"
          onClick={onLogout}
          className="self-start sm:self-auto inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-light-outline-variant text-error hover:bg-error/10 font-label text-label-md font-semibold transition-colors cursor-pointer shrink-0"
        >
          <span className="material-symbols-outlined text-title-md" aria-hidden="true">
            logout
          </span>
          <span>{t.authLogoutBtn}</span>
        </button>
      </div>

      {/* Main Account & Stats Card */}
      <section className="bg-white border border-light-outline-variant rounded-2xl p-5 sm:p-6 flex flex-col gap-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="flex items-center gap-4 min-w-0">
            <Avatar avatarKey={activeAvatar} alt={activeName || 'Member'} className="w-16 h-16" />
            <div className="flex flex-col min-w-0 gap-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-headline-sm text-light-on-surface truncate">
                  {activeName}
                </h2>
                {authUser && (authUser.role === 'admin' || authUser.role === 'mother') && (
                  <span className="px-2.5 py-0.5 rounded-lg bg-light-primary-container text-light-on-primary-container font-label text-label-sm font-semibold uppercase">
                    {authUser.role === 'admin'
                      ? 'Admin'
                      : language === 'my'
                      ? 'မိခင် (အကုန်သုံးနိုင်)'
                      : 'Mother'}
                  </span>
                )}
              </div>
              <p className="text-label-md text-light-on-surface-variant font-mono truncate">
                {contactText}
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 shrink-0">
            <div className="flex items-center gap-2.5">
              <span className="text-label-md text-light-on-surface-variant">
                {t.profileLanguageLabel}
              </span>
              <LanguageSwitcher language={language} onChangeLanguage={onChangeLanguage} />
            </div>
          </div>
        </div>

        {/* Green / Yellow / Red Availability Bar */}
        {currentUser && (
          <div className="flex flex-col gap-3 pt-4 border-t border-light-outline-variant">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-label text-label-md text-light-on-surface-variant mr-1">
                {t.yourStatusLabel}
              </span>
              {(
                [
                  { status: 'available' as const, label: t.statusAvailable, badge: 'Available now' },
                  { status: 'partially' as const, label: t.statusPartially, badge: 'Partly free' },
                  { status: 'busy' as const, label: t.statusBusy, badge: 'Busy right now' },
                  { status: 'rest' as const, label: t.statusRest, badge: 'Taking Rest' },
                ] as const
              ).map((opt) => {
                const active = currentUser.availability === opt.status;
                return (
                  <button
                    key={opt.status}
                    type="button"
                    onClick={() => onUpdateAvailability(currentUser.id, opt.status, opt.badge)}
                    className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl font-label text-label-md border transition-colors cursor-pointer ${
                      active
                        ? `${STATUS_PILLS[opt.status]} font-semibold`
                        : 'bg-light-surface-container-low border-light-outline-variant text-light-on-surface-variant hover:text-light-on-surface'
                    }`}
                  >
                    <span className={`w-2.5 h-2.5 rounded-full ${STATUS_DOTS[opt.status]}`} />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Own Time Slots Preview + Toggle Editor */}
            <div className="flex flex-wrap items-center justify-between gap-2 bg-light-surface-container-low rounded-xl p-3 border border-light-outline-variant">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  {t.memberSlotsLabel}:
                </span>
                {currentUser.availableSlots.length === 0 ? (
                  <span className="text-label-sm text-light-on-surface-variant">
                    {language === 'my' ? 'အချိန်ဇယား မသတ်မှတ်ရသေးပါ' : 'No time slots set yet'}
                  </span>
                ) : (
                  currentUser.availableSlots.map((slot) => (
                    <span
                      key={slot.id}
                      className="px-2.5 py-0.5 rounded-lg bg-white border border-light-outline-variant font-mono text-label-sm text-light-on-surface"
                    >
                      {slot.from} – {slot.to}
                    </span>
                  ))
                )}
              </div>
              <button
                type="button"
                onClick={() => setEditingOwnSchedule((prev) => !prev)}
                className="text-label-sm font-label font-semibold text-light-primary hover:underline cursor-pointer"
              >
                {editingOwnSchedule
                  ? t.cancelBtn
                  : language === 'my'
                  ? 'အချိန်ဇယား ပြင်မယ်'
                  : 'Edit Schedule'}
              </button>
            </div>

            {editingOwnSchedule && (
              <form
                onSubmit={(e) => void handleSaveOwnSchedule(e)}
                className="bg-light-surface-container-low rounded-xl p-4 border border-light-outline-variant flex flex-col gap-3"
              >
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <span className="font-label text-label-sm text-light-on-surface">
                      {t.memberSlotsLabel}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setOwnSlots((prev) => [...prev, createEmptySlot(prev.length + 1)])
                      }
                      className="inline-flex items-center gap-1 text-label-sm font-semibold text-light-primary hover:underline cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-body-md">add</span>
                      <span>{t.addTimeSlotBtn}</span>
                    </button>
                  </div>
                  <div className="flex flex-col gap-2">
                    {ownSlots.map((slot, index) => (
                      <div key={slot.id} className="flex flex-wrap items-center gap-2">
                        <input
                          type="time"
                          value={slot.from}
                          onChange={(e) =>
                            setOwnSlots((prev) =>
                              prev.map((item, i) =>
                                i === index ? { ...item, from: e.target.value } : item
                              )
                            )
                          }
                          className="px-3 py-1.5 rounded-xl bg-white border border-light-outline-variant text-body-md font-mono"
                        />
                        <span className="text-label-md text-light-on-surface-variant">–</span>
                        <input
                          type="time"
                          value={slot.to}
                          onChange={(e) =>
                            setOwnSlots((prev) =>
                              prev.map((item, i) =>
                                i === index ? { ...item, to: e.target.value } : item
                              )
                            )
                          }
                          className="px-3 py-1.5 rounded-xl bg-white border border-light-outline-variant text-body-md font-mono"
                        />
                        {ownSlots.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setOwnSlots((prev) => prev.filter((_, i) => i !== index))
                            }
                            aria-label="Remove slot"
                            className="p-1.5 rounded-lg text-light-on-surface-variant hover:text-error cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-body-lg">delete</span>
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {ownScheduleError && (
                  <p className="text-label-sm text-error">{ownScheduleError}</p>
                )}

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={savingOwnSchedule}
                    className="px-4 py-2 rounded-xl bg-light-primary text-light-on-primary font-label text-label-md font-semibold disabled:opacity-60 cursor-pointer"
                  >
                    {savingOwnSchedule ? t.savingBtn : t.saveBtn}
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {/* Clean 3-column metrics strip */}
        <div
          className={`grid ${
            isManager ? 'grid-cols-3' : 'grid-cols-2'
          } divide-x divide-light-outline-variant pt-4 border-t border-light-outline-variant`}
        >
          <div className="pr-3 sm:pr-6 flex flex-col gap-0.5">
            <span className="text-label-sm sm:text-label-md text-light-on-surface-variant">
              {t.profileStatsTasks}
            </span>
            <span className="font-display text-headline-sm text-light-on-surface tabular-nums">
              {formatDigits(myTasksCount, language)}
            </span>
          </div>
          <div className="px-3 sm:px-6 flex flex-col gap-0.5">
            <span className="text-label-sm sm:text-label-md text-light-on-surface-variant">
              {t.profileStatsHours}
            </span>
            <span className="font-display text-headline-sm text-light-on-surface tabular-nums">
              {formatDigits(currentUser?.weeklyHours ?? 0, language)}
            </span>
          </div>
          {isManager && (
            <div className="pl-3 sm:pl-6 flex flex-col gap-0.5">
              <span className="text-label-sm sm:text-label-md text-light-on-surface-variant">
                {t.profileStatsSaved}
              </span>
              <span className="font-display text-headline-sm text-light-on-surface tabular-nums">
                {formatDigits(savedPostsCount, language)}
              </span>
            </div>
          )}
        </div>
      </section>

      {/* Family Members & Add New Member */}
      <div className={`grid grid-cols-1 ${isManager ? 'lg:grid-cols-12' : ''} gap-6 items-start`}>
        {/* Family Members List */}
        <section
          className={`${
            isManager ? 'lg:col-span-7' : ''
          } bg-white border border-light-outline-variant rounded-2xl p-5 sm:p-6 flex flex-col gap-4`}
        >
          <h2 className="font-display text-title-lg text-light-on-surface">
            {t.profileModalTitle}
          </h2>

          {members.length === 0 ? (
            <p className="text-body-md text-light-on-surface-variant py-4">
              {t.noMembersProfileHint}
            </p>
          ) : (
            <div className="flex flex-col divide-y divide-light-outline-variant border-t border-light-outline-variant">
              {members.map((m) => {
                const selected = currentUser?.id === m.id;
                const canDelete = isManager && m.id !== authUser?.id && m.systemRole === 'member';
                const canResetCreds = isManager && m.systemRole === 'member';
                return (
                  <div
                    key={m.id}
                    className="py-4 flex flex-col gap-2.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="relative shrink-0">
                          <Avatar avatarKey={m.avatarKey} alt={m.name} className="w-11 h-11" />
                          <span
                            title={statusLabelFor(m.availability)}
                            className={`absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full border-2 border-white ${
                              STATUS_DOTS[m.availability]
                            }`}
                          />
                        </div>
                        <div className="flex flex-col min-w-0 gap-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-title text-title-md text-light-on-surface truncate">
                              {m.name}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[11px] font-label font-semibold ${
                                STATUS_PILLS[m.availability]
                              }`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                  STATUS_DOTS[m.availability]
                                }`}
                              />
                              {statusLabelFor(m.availability)}
                            </span>
                          </div>
                          <span className="text-label-md text-light-on-surface-variant truncate">
                            {m.roleLabel && m.roleLabel !== 'Member' && m.roleLabel !== 'Mother' && m.roleLabel !== 'Admin'
                              ? `${m.roleLabel} · `
                              : ''}
                            {formatDigits(m.weeklyHours, language)} {t.hoursPerWeek}
                          </span>
                          {m.loginId && (
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-label-sm font-mono">
                              <span className="text-light-primary break-all">
                                Login ID: {m.loginId}
                              </span>
                              {sessionCredentials[m.id]?.password && (
                                <span className="text-status-green-text bg-status-green-bg px-2 py-0.5 rounded-md font-semibold break-all">
                                  {t.authPasswordLabel}: {sessionCredentials[m.id].password}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {selected && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-light-primary-container/70 text-light-on-primary-container font-label text-label-sm font-semibold">
                            <span className="material-symbols-outlined text-body-md">
                              verified_user
                            </span>
                            <span>{language === 'my' ? 'သင်' : 'You'}</span>
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Available Time Slots Chips */}
                    {m.availableSlots && m.availableSlots.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 sm:pl-14">
                        <span className="text-label-sm text-light-on-surface-variant">
                          {language === 'my' ? 'အားလပ်ချိန်:' : 'Free:'}
                        </span>
                        {m.availableSlots.map((slot) => (
                          <span
                            key={slot.id}
                            className="px-2 py-0.5 rounded-lg bg-light-surface-container-low border border-light-outline-variant font-mono text-[11px] text-light-on-surface"
                          >
                            {slot.from}–{slot.to}
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Mother/Admin Account Management Buttons */}
                    {(canResetCreds || canDelete) && (
                      <div className="flex flex-wrap items-center gap-2 sm:pl-14">
                        {canResetCreds && (
                          <button
                            type="button"
                            disabled={resettingMemberId === m.id}
                            onClick={async () => {
                              setResettingMemberId(m.id);
                              await onResetCredentials(m.id);
                              setResettingMemberId(null);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-light-primary-container/60 text-light-on-primary-container text-label-sm font-label font-semibold hover:bg-light-primary-container cursor-pointer disabled:opacity-60"
                          >
                            <span className="material-symbols-outlined text-body-md">key</span>
                            <span>
                              {resettingMemberId === m.id ? t.savingBtn : t.generateCredsBtn}
                            </span>
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => void onDeleteMember(m.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-light-outline-variant text-error hover:bg-error/10 text-label-sm font-label cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-body-md">delete</span>
                            <span>{t.deletePost}</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Add Member Card — Strictly for Mother / Admin */}
        {isManager && (
          <form
            onSubmit={handleAddMemberSubmit}
            className="lg:col-span-5 bg-white border border-light-outline-variant rounded-2xl p-5 sm:p-6 flex flex-col gap-4"
          >
            <h2 className="font-display text-title-lg text-light-on-surface">
              {t.addNewMemberHeading}
            </h2>

            <label className="flex flex-col gap-1">
              <span className="font-label text-label-md text-light-on-surface">
                {t.memberNameLabel}
              </span>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={language === 'my' ? 'ဥပမာ - ကိုအောင်' : 'e.g. Ko Aung'}
                className="px-3.5 py-2.5 rounded-xl bg-light-surface-container-low border border-light-outline-variant text-body-md focus:border-light-primary focus:outline-none"
              />
            </label>

            {/* Father / Son / Daughter Relation Selector */}
            <div className="flex flex-col gap-1.5">
              <span className="font-label text-label-md text-light-on-surface">
                {t.memberRoleLabel}
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {FAMILY_RELATIONS.map((rel) => {
                  const active = relationId === rel.id;
                  return (
                    <button
                      key={rel.id}
                      type="button"
                      onClick={() => setRelationId(rel.id)}
                      className={`py-2 px-3 rounded-xl font-label text-label-md border transition-colors cursor-pointer ${
                        active
                          ? 'bg-light-primary text-light-on-primary border-light-primary font-semibold'
                          : 'bg-light-surface-container-low text-light-on-surface border-light-outline-variant hover:border-light-primary/50'
                      }`}
                    >
                      {rel.label[language]}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Multiple Available Time Slots */}
            <div className="flex flex-col gap-2 pt-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-label text-label-md text-light-on-surface">
                  {t.memberSlotsLabel}
                </span>
                <button
                  type="button"
                  onClick={() => setSlots((prev) => [...prev, createEmptySlot(prev.length + 1)])}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-light-primary-container/60 text-light-on-primary-container font-label text-label-sm font-semibold hover:bg-light-primary-container cursor-pointer"
                >
                  <span className="material-symbols-outlined text-body-md">add</span>
                  <span>{t.addTimeSlotBtn}</span>
                </button>
              </div>

              <div className="flex flex-col gap-2">
                {slots.map((slot, idx) => (
                  <div
                    key={slot.id}
                    className="flex flex-wrap sm:flex-nowrap items-center gap-2 bg-light-surface-container-low border border-light-outline-variant rounded-xl px-2.5 py-2"
                  >
                    <span className="text-label-sm text-light-on-surface-variant shrink-0">
                      #{formatDigits(idx + 1, language)}
                    </span>
                    <input
                      type="time"
                      aria-label="From time"
                      value={slot.from}
                      onChange={(e) =>
                        setSlots((prev) =>
                          prev.map((s, i) => (i === idx ? { ...s, from: e.target.value } : s))
                        )
                      }
                      className="min-w-0 flex-1 px-2 py-1 rounded-lg bg-white border border-light-outline-variant text-body-md font-mono"
                    />
                    <span className="text-label-md text-light-on-surface-variant">–</span>
                    <input
                      type="time"
                      aria-label="To time"
                      value={slot.to}
                      onChange={(e) =>
                        setSlots((prev) =>
                          prev.map((s, i) => (i === idx ? { ...s, to: e.target.value } : s))
                        )
                      }
                      className="min-w-0 flex-1 px-2 py-1 rounded-lg bg-white border border-light-outline-variant text-body-md font-mono"
                    />
                    {slots.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setSlots((prev) => prev.filter((_, i) => i !== idx))}
                        aria-label="Remove time slot"
                        className="p-1 rounded-lg text-light-on-surface-variant hover:text-error cursor-pointer shrink-0"
                      >
                        <span className="material-symbols-outlined text-body-lg">delete</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Optional Custom Login ID & Password */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-light-outline-variant">
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  {t.memberLoginIdLabel}
                </span>
                <input
                  type="text"
                  value={customLoginId}
                  onChange={(e) => setCustomLoginId(e.target.value)}
                  placeholder="aung123"
                  className="px-3 py-2 rounded-xl bg-light-surface-container-low border border-light-outline-variant text-body-md font-mono"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  {t.memberPasswordLabel}
                </span>
                <input
                  type="text"
                  value={customPassword}
                  onChange={(e) => setCustomPassword(e.target.value)}
                  placeholder="auto-generate"
                  className="px-3 py-2 rounded-xl bg-light-surface-container-low border border-light-outline-variant text-body-md font-mono"
                />
              </label>
            </div>

            {error && <p className="text-label-md text-error">{error}</p>}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-5 rounded-xl bg-saffron hover:bg-saffron-hover text-on-saffron font-label text-label-lg font-semibold disabled:opacity-60 cursor-pointer"
            >
              {submitting ? t.savingBtn : t.addMemberBtn}
            </button>
          </form>
        )}
      </div>

      {/* Immediate Member Creation / Credentials Modal Box */}
      {generatedCredentials && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="creds-modal-title"
          className="fixed inset-0 z-50 bg-light-on-surface/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-fade-slide"
        >
          <div className="bg-white border-2 border-status-green/50 rounded-2xl max-w-md w-full p-5 sm:p-6 shadow-2xl flex flex-col gap-4 max-h-[90dvh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-xl bg-status-green-bg text-status-green flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-headline-sm" aria-hidden="true">
                    {generatedCredentials.mode === 'reset' ? 'key' : 'check_circle'}
                  </span>
                </div>
                <div className="min-w-0">
                  <h2
                    id="creds-modal-title"
                    className="font-display text-title-lg font-bold text-light-on-surface"
                  >
                    {generatedCredentials.mode === 'reset'
                      ? language === 'my'
                        ? `${generatedCredentials.name} အတွက် Login အသစ်`
                        : `Login updated for ${generatedCredentials.name}`
                      : language === 'my'
                      ? `${generatedCredentials.name} ကို အောင်မြင်စွာ ဖန်တီးပြီးပါပြီ`
                      : `Successfully created ${generatedCredentials.name}`}
                  </h2>
                  <p className="text-label-sm text-light-on-surface-variant mt-0.5">
                    {t.credentialsCardHint}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onDismissCredentials}
                aria-label="Close"
                className="p-1 rounded-lg text-light-on-surface-variant hover:bg-light-surface-container cursor-pointer shrink-0"
              >
                <span className="material-symbols-outlined text-title-lg">close</span>
              </button>
            </div>

            <div className="flex flex-col gap-3">
              <div className="bg-light-surface-container-low border border-light-outline-variant rounded-xl px-4 py-3 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="block text-[11px] font-label text-light-on-surface-variant">
                    Login ID
                  </span>
                  <span className="font-mono text-title-md font-bold text-light-on-surface select-all break-all">
                    {generatedCredentials.loginId}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopy(generatedCredentials.loginId, 'id')}
                  className="px-3 py-1.5 rounded-lg bg-white border border-light-outline-variant text-label-sm font-label text-light-on-surface hover:bg-light-surface-container cursor-pointer shrink-0"
                >
                  {copiedField === 'id' ? '✓' : t.copyBtn}
                </button>
              </div>

              <div className="bg-light-surface-container-low border border-light-outline-variant rounded-xl px-4 py-3 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="block text-[11px] font-label text-light-on-surface-variant">
                    {t.authPasswordLabel}
                  </span>
                  <span className="font-mono text-title-md font-bold text-light-on-surface select-all break-all">
                    {generatedCredentials.password}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopy(generatedCredentials.password, 'pw')}
                  className="px-3 py-1.5 rounded-lg bg-white border border-light-outline-variant text-label-sm font-label text-light-on-surface hover:bg-light-surface-container cursor-pointer shrink-0"
                >
                  {copiedField === 'pw' ? '✓' : t.copyBtn}
                </button>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2 pt-2 border-t border-light-outline-variant">
              <button
                type="button"
                onClick={() =>
                  void handleCopy(
                    `Login ID: ${generatedCredentials.loginId}\nPassword: ${generatedCredentials.password}`,
                    'both'
                  )
                }
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-light-secondary-container text-light-on-secondary-container font-label text-label-md font-semibold cursor-pointer"
              >
                <span className="material-symbols-outlined text-body-lg">content_copy</span>
                <span>
                  {copiedField === 'both'
                    ? language === 'my'
                      ? 'ကူးယူပြီးပါပြီ'
                      : 'Copied both!'
                    : language === 'my'
                    ? 'ID နှင့် စကားဝှက် ကူးယူမယ်'
                    : 'Copy ID & Password'}
                </span>
              </button>
              <button
                type="button"
                onClick={onDismissCredentials}
                className="px-5 py-2.5 rounded-xl bg-light-primary text-light-on-primary font-label text-label-md font-semibold cursor-pointer"
              >
                {t.credentialsModalCloseBtn}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
};
