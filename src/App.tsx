import React from 'react';
import { AlertsView } from './components/AlertsView';
import { AppHeader } from './components/AppHeader';
import { AuthScreen } from './components/AuthModal';
import { CommunityView } from './components/CommunityView';
import { FinanceView } from './components/ExtrasViews';
import { FamilyHistoryView } from './components/FamilyHistoryView';
import { HouseholdView } from './components/HouseholdView';
import { MobileBottomNav } from './components/MobileBottomNav';
import { DetailModal } from './components/ModalsAndDrawers';
import { ProfileView } from './components/ProfileView';
import { CATEGORY_LABELS, TRANSLATIONS, type Language } from './i18n/translations';
import { api } from './services/api';
import type {
  AppView,
  AuthUser,
  AvailabilityStatus,
  AvatarKey,
  FamilyHistoryItem,
  FamilyMember,
  FinanceBudgetPlan,
  FinanceEntry,
  ForumCategoryId,
  ForumPost,
  GeneratedMemberCredentials,
  HouseholdTask,
  MotherDirectoryItem,
  NotificationItem,
  OccupationRole,
  TaskStatus,
  TimeSlot,
} from './types';

function useUiPreference<T>(
  key: string,
  initialValue: T
): [T, React.Dispatch<React.SetStateAction<T>>] {
  const [state, setState] = React.useState<T>(() => {
    try {
      const saved = window.localStorage.getItem(key);
      if (saved) return JSON.parse(saved) as T;
    } catch {
      // Ignore storage errors and use initialValue
    }
    return initialValue;
  });

  React.useEffect(() => {
    try {
      window.localStorage.setItem(key, JSON.stringify(state));
    } catch {
      // Ignore quota errors
    }
  }, [key, state]);

  return [state, setState];
}

const VALID_VIEWS = new Set<AppView>([
  'community',
  'household',
  'history',
  'finance',
  'alerts',
  'profile',
]);

const DEFAULT_BUDGET_PLAN: FinanceBudgetPlan = {
  monthlyBudgetMmk: 600000,
  priorities: {
    Food: 'high',
    Utilities: 'high',
    Education: 'high',
    Household: 'medium',
    Savings: 'medium',
  },
};

type DbStatus = 'idle' | 'loading' | 'ready' | 'not-configured' | 'schema-error';

export default function App() {
  const [language, setLanguage] = useUiPreference<Language>('esm_lang', 'my');
  const [currentView, setCurrentView] = useUiPreference<AppView>('esm_view', 'community');

  const t = TRANSLATIONS[language];

  // Auth state (tokens held strictly in memory via api.setAccessToken + HttpOnly cookie)
  const [authUser, setAuthUser] = React.useState<AuthUser | null>(null);
  const [authLoading, setAuthLoading] = React.useState(true);

  // Live Supabase state (loaded ONLY when authenticated)
  const [members, setMembers] = React.useState<FamilyMember[]>([]);
  const [otherMoms, setOtherMoms] = React.useState<MotherDirectoryItem[]>([]);
  const [posts, setPosts] = React.useState<ForumPost[]>([]);
  const [tasks, setTasks] = React.useState<HouseholdTask[]>([]);
  const [history, setHistory] = React.useState<FamilyHistoryItem[]>([]);
  const [financeEntries, setFinanceEntries] = React.useState<FinanceEntry[]>([]);
  const [budgetPlan, setBudgetPlan] = React.useState<FinanceBudgetPlan>(DEFAULT_BUDGET_PLAN);
  const [notifications, setNotifications] = React.useState<NotificationItem[]>([]);

  const [generatedCredentials, setGeneratedCredentials] =
    React.useState<GeneratedMemberCredentials | null>(null);
  const [sessionCredentials, setSessionCredentials] = React.useState<
    Record<string, GeneratedMemberCredentials>
  >({});

  const [dbStatus, setDbStatus] = React.useState<DbStatus>('idle');
  const [dbError, setDbError] = React.useState<string | null>(null);

  // Global action & navigation loader animation counter
  const [activeActions, setActiveActions] = React.useState(0);
  const [navLoading, setNavLoading] = React.useState(false);
  const navTimerRef = React.useRef<number | null>(null);

  // Transient UI state
  const [searchQuery, setSearchQuery] = React.useState('');
  const [activeCategory, setActiveCategory] = React.useState<ForumCategoryId>('all');
  const [isComposerOpen, setIsComposerOpen] = React.useState(false);
  const [composerPreset, setComposerPreset] = React.useState<
    'default' | 'photo' | 'poll' | 'anonymous'
  >('default');

  const [activeInfoTopic, setActiveInfoTopic] = React.useState<string | null>(null);
  const [toastMessage, setToastMessage] = React.useState<string | null>(null);

  const isActionBusy = activeActions > 0 || navLoading;

  const canAccessFullApp = authUser?.role === 'admin' || authUser?.role === 'mother';

  // Strictly lock currentUser to the signed-in account's own member record (no switching)
  const currentUser = React.useMemo(() => {
    if (!authUser) return null;
    return (
      (authUser.memberId ? members.find((m) => m.id === authUser.memberId) : undefined) ??
      members.find((m) => m.id === authUser.id) ??
      members.find((m) => m.authUserId === authUser.id) ??
      null
    );
  }, [authUser, members]);

  const unreadNotifications = notifications.filter((n) => !n.read).length;

  const showToast = React.useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  const withActionLoader = React.useCallback(async <T,>(fn: () => Promise<T>): Promise<T> => {
    setActiveActions((c) => c + 1);
    try {
      return await fn();
    } finally {
      setActiveActions((c) => Math.max(0, c - 1));
    }
  }, []);

  React.useEffect(() => {
    return () => {
      if (navTimerRef.current !== null) {
        window.clearTimeout(navTimerRef.current);
      }
    };
  }, []);

  const refreshHistory = React.useCallback(() => {
    api
      .getHistory()
      .then((res) => {
        if (Array.isArray(res.history)) {
          setHistory(res.history);
        }
      })
      .catch(() => {});
  }, []);

  const clearSessionData = React.useCallback(() => {
    api.setAccessToken(null);
    setAuthUser(null);
    setMembers([]);
    setOtherMoms([]);
    setPosts([]);
    setTasks([]);
    setHistory([]);
    setFinanceEntries([]);
    setBudgetPlan(DEFAULT_BUDGET_PLAN);
    setNotifications([]);
    setGeneratedCredentials(null);
    setSessionCredentials({});
    setDbStatus('idle');
    setCurrentView('community');
    setIsComposerOpen(false);
  }, [setCurrentView]);

  const pushNotification = React.useCallback(
    (title: string, body: string, targetView: AppView) => {
      const created: NotificationItem = {
        id: `notif-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        title,
        body,
        timeLabel: language === 'my' ? 'ယခုလေးတင်' : 'Just now',
        createdAt: new Date().toISOString(),
        read: false,
        targetView,
      };
      setNotifications((prev) => [created, ...prev]);
      api.createNotification(created).catch(() => {});
    },
    [language]
  );

  const loadDatabase = React.useCallback(async () => {
    setDbStatus('loading');
    setDbError(null);
    const res = await api.bootstrap();
    if (res.unauthorized) {
      clearSessionData();
      return;
    }
    if (!res.configured) {
      setDbStatus('not-configured');
      setDbError(res.error ?? null);
      return;
    }
    if (!res.schemaReady || !res.data) {
      setDbStatus('schema-error');
      setDbError(res.error ?? null);
      return;
    }
    setDbStatus('ready');
    setMembers(res.data.members);
    setOtherMoms(res.data.otherMoms ?? []);
    setPosts(res.data.posts);
    setTasks(res.data.tasks);
    setHistory(res.data.history);
    setFinanceEntries(res.data.financeEntries);
    if (res.data.budgetPlan) {
      setBudgetPlan(res.data.budgetPlan);
    }
    setNotifications(res.data.notifications);
  }, [clearSessionData]);

  React.useEffect(() => {
    try {
      window.localStorage.removeItem('esm_user_id');
    } catch {
      // Ignore storage errors
    }
    let active = true;
    (async () => {
      setAuthLoading(true);
      const meRes = await api.getMe();
      if (!active) return;
      if (meRes.authenticated && meRes.user) {
        api.setAccessToken(meRes.token ?? null);
        setAuthUser(meRes.user);
        await loadDatabase();
      } else {
        api.setAccessToken(null);
        setAuthUser(null);
      }
      if (active) setAuthLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [loadDatabase]);

  // Enforce valid & role-permitted view whenever authUser or currentView changes
  React.useEffect(() => {
    if (!authUser) return;
    if (!VALID_VIEWS.has(currentView)) {
      setCurrentView(canAccessFullApp ? 'community' : 'household');
      return;
    }
    if (
      authUser.role === 'member' &&
      (currentView === 'community' || currentView === 'finance')
    ) {
      setCurrentView('household');
    }
  }, [authUser, currentView, canAccessFullApp, setCurrentView]);

  React.useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  const handleAuthSuccess = async (user: AuthUser, token: string) => {
    api.setAccessToken(token);
    setAuthUser(user);
    await loadDatabase();
    const isFull = user.role === 'admin' || user.role === 'mother';
    setCurrentView(isFull ? 'community' : 'household');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    showToast(
      language === 'my' ? `ကြိုဆိုပါတယ် ${user.name}!` : `Welcome back, ${user.name}!`
    );
  };

  const handleLogout = async () => {
    await withActionLoader(async () => {
      try {
        await api.logout();
      } catch {
        // Ignore network errors and clear local session state
      }
      clearSessionData();
      showToast(language === 'my' ? 'အကောင့်မှ ထွက်ပြီးပါပြီ။' : 'You have logged out.');
    });
  };

  const handleNavigate = (view: AppView) => {
    if (!authUser) return;
    if (
      authUser.role === 'member' &&
      (view === 'community' || view === 'finance')
    ) {
      showToast(
        language === 'my'
          ? 'မိသားစုဝင်များသည် အိမ်မှုတာဝန်နှင့် မိသားစုမှတ်တမ်းကိုသာ ကြည့်ရှုနိုင်ပါသည်။'
          : 'Family members can only access Tasks, History, Alerts, and Profile.'
      );
      setCurrentView('household');
      return;
    }
    if (view !== currentView) {
      if (navTimerRef.current !== null) {
        window.clearTimeout(navTimerRef.current);
      }
      setNavLoading(true);
      navTimerRef.current = window.setTimeout(() => {
        setNavLoading(false);
        navTimerRef.current = null;
      }, 240);
    }
    setCurrentView(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenComposer = (
    preset: 'default' | 'photo' | 'poll' | 'anonymous' = 'default'
  ) => {
    if (!authUser || !canAccessFullApp) return;
    setComposerPreset(preset);
    if (currentView !== 'community') {
      setCurrentView('community');
    }
    setIsComposerOpen(true);
  };

  // Family Member Management Handlers (Mother & Admin)
  const handleCreateMember = async (payload: {
    name: string;
    roleLabel?: string;
    occupationRole?: OccupationRole;
    availableSlots: TimeSlot[];
    avatarKey: AvatarKey;
    loginId?: string;
    password?: string;
  }): Promise<string | null> => {
    const id = `member-${Date.now()}`;
    const handleBase = payload.name
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, '')
      .slice(0, 20);
    const handle = `@${handleBase || `member_${id.slice(-4)}`}`;
    const cleanRoleLabel = payload.roleLabel ?? 'Member';
    const cleanOccupationRole = payload.occupationRole ?? 'other';

    try {
      const res = await withActionLoader(() =>
        api.createMember({
          id,
          name: payload.name,
          roleLabel: cleanRoleLabel,
          occupationRole: cleanOccupationRole,
          availableSlots: payload.availableSlots,
          handle,
          avatarKey: payload.avatarKey,
          loginId: payload.loginId,
          password: payload.password,
        })
      );

      const newMember: FamilyMember = {
        id,
        householdId: authUser?.householdId,
        authUserId: res.authUserId,
        loginId: res.credentials.loginId,
        systemRole: 'member',
        name: payload.name,
        roleLabel: cleanRoleLabel,
        occupationRole: cleanOccupationRole,
        availableSlots: payload.availableSlots,
        handle,
        avatarKey: payload.avatarKey,
        availability: 'available',
        availabilityLabel: 'Available now',
        weeklyHours: 0,
        isRestDay: false,
      };
      setMembers((prev) => [...prev, newMember]);
      setGeneratedCredentials({ ...res.credentials, mode: 'created' });
      setSessionCredentials((prev) => ({
        ...prev,
        [res.credentials.memberId]: { ...res.credentials, mode: 'created' },
      }));
      refreshHistory();
      showToast(
        language === 'my'
          ? `${payload.name} အတွက် Login ID နှင့် စကားဝှက် ထုတ်ပေးပြီးပါပြီ။`
          : `Added ${payload.name} and generated login credentials.`
      );
      return null;
    } catch (err) {
      const errMsg =
        err instanceof Error
          ? err.message
          : language === 'my'
          ? 'မိသားစုဝင် ထည့်သွင်း၍ မရပါ။'
          : 'Could not add family member.';
      showToast(errMsg);
      return errMsg;
    }
  };

  const handleResetCredentials = async (memberId: string) => {
    try {
      const res = await withActionLoader(() => api.resetMemberCredentials(memberId));
      setGeneratedCredentials({ ...res.credentials, mode: 'reset' });
      setSessionCredentials((prev) => ({
        ...prev,
        [res.credentials.memberId]: { ...res.credentials, mode: 'reset' },
      }));
      setMembers((prev) =>
        prev.map((m) =>
          m.id === memberId ? { ...m, loginId: res.credentials.loginId } : m
        )
      );
      showToast(
        language === 'my'
          ? `${res.credentials.name} အတွက် Login အချက်အလက်အသစ် ထုတ်ပေးပြီးပါပြီ။`
          : `Generated fresh login for ${res.credentials.name}.`
      );
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : language === 'my'
          ? 'Login ID ထုတ်၍ မရပါ။'
          : 'Could not reset member credentials.'
      );
    }
  };

  const handleDeleteMember = async (memberId: string) => {
    const prevMembers = members;
    setMembers((prev) => prev.filter((m) => m.id !== memberId));
    try {
      await withActionLoader(() => api.deleteMember(memberId));
      setSessionCredentials((prev) => {
        const next = { ...prev };
        delete next[memberId];
        return next;
      });
      showToast(
        language === 'my' ? 'မိသားစုဝင်ကို ဖယ်ရှားပြီးပါပြီ။' : 'Family member removed.'
      );
    } catch (err) {
      setMembers(prevMembers);
      showToast(
        err instanceof Error
          ? err.message
          : language === 'my'
          ? 'ဖယ်ရှား၍ မရပါ။'
          : 'Could not remove family member.'
      );
    }
  };

  const handleUpdateSchedule = async (
    memberId: string,
    availableSlots: TimeSlot[]
  ): Promise<boolean> => {
    const prevMembers = members;
    setMembers((prev) =>
      prev.map((m) => (m.id === memberId ? { ...m, availableSlots } : m))
    );
    try {
      await withActionLoader(() => api.updateMember(memberId, { availableSlots }));
      showToast(
        language === 'my'
          ? 'အားလပ်ချိန်ဇယားကို သိမ်းဆည်းပြီးပါပြီ။'
          : 'Schedule updated.'
      );
      return true;
    } catch {
      setMembers(prevMembers);
      showToast(
        language === 'my' ? 'အချိန်ဇယား ပြင်ဆင်၍ မရပါ။' : 'Could not update schedule.'
      );
      return false;
    }
  };

  // Forum Handlers
  const handleToggleLike = (postId: string) => {
    const target = posts.find((p) => p.id === postId);
    if (!target) return;
    const nextLiked = !target.likedByMe;
    const nextLikes = nextLiked ? target.likes + 1 : Math.max(0, target.likes - 1);

    setPosts((prev) =>
      prev.map((p) => (p.id === postId ? { ...p, likedByMe: nextLiked, likes: nextLikes } : p))
    );
    api.updatePostLike(postId, nextLikes, nextLiked).catch(() => {
      setPosts((prev) =>
        prev.map((p) =>
          p.id === postId ? { ...p, likedByMe: target.likedByMe, likes: target.likes } : p
        )
      );
      showToast(
        language === 'my' ? 'Database တွင် မှတ်တမ်းတင်၍ မရပါ။' : 'Failed to update like.'
      );
    });
  };

  const handleToggleSave = (postId: string) => {
    const target = posts.find((p) => p.id === postId);
    if (!target) return;
    const nextSaved = !target.savedByMe;

    setPosts((prev) =>
      prev.map((p) => (p.id === postId ? { ...p, savedByMe: nextSaved } : p))
    );
    api.updatePostSave(postId, nextSaved).catch(() => {
      setPosts((prev) =>
        prev.map((p) => (p.id === postId ? { ...p, savedByMe: target.savedByMe } : p))
      );
      showToast(
        language === 'my' ? 'Database တွင် သိမ်းဆည်း၍ မရပါ။' : 'Failed to update bookmark.'
      );
    });
  };

  const handleVotePoll = (postId: string, optionId: string) => {
    const target = posts.find((p) => p.id === postId);
    if (!target || !target.poll) return;
    const prevVoted = target.poll.votedOptionId;
    if (prevVoted === optionId) return;

    const updatedOptions = target.poll.options.map((o) => {
      if (o.id === optionId) return { ...o, votes: o.votes + 1 };
      if (o.id === prevVoted) return { ...o, votes: Math.max(0, o.votes - 1) };
      return o;
    });
    const totalVotes = updatedOptions.reduce((sum, o) => sum + o.votes, 0);
    const nextPoll = {
      ...target.poll,
      votedOptionId: optionId,
      totalVotes,
      options: updatedOptions,
    };

    setPosts((prev) => prev.map((p) => (p.id === postId ? { ...p, poll: nextPoll } : p)));
    api
      .votePostPoll(postId, optionId)
      .then((res) => {
        if (res.poll) {
          setPosts((prev) => prev.map((p) => (p.id === postId ? { ...p, poll: res.poll } : p)));
        }
      })
      .catch((err) => {
        setPosts((prev) => prev.map((p) => (p.id === postId ? { ...p, poll: target.poll } : p)));
        showToast(
          err instanceof Error
            ? err.message
            : language === 'my'
            ? 'မဲပေးမှုကို သိမ်းဆည်း၍ မရပါ။'
            : 'Could not save poll vote.'
        );
      });
  };

  const handleAddComment = (postId: string, text: string) => {
    if (!currentUser) {
      showToast(
        language === 'my'
          ? 'မှတ်ချက်ပေးရန် ပရိုဖိုင်တစ်ခု ရွေးချယ်ပါ။'
          : 'Select a profile to comment.'
      );
      setCurrentView('profile');
      return;
    }
    const targetPost = posts.find((p) => p.id === postId);
    const nowIso = new Date().toISOString();
    const newComment = {
      id: `c-${Date.now()}`,
      authorId: currentUser.id,
      authorName: currentUser.name,
      avatarKey: currentUser.avatarKey,
      timeLabel: language === 'my' ? 'ယခုလေးတင်' : 'Just now',
      createdAt: nowIso,
      text,
    };
    setPosts((prev) =>
      prev.map((p) => (p.id === postId ? { ...p, comments: [...p.comments, newComment] } : p))
    );
    api
      .addComment(postId, newComment)
      .then((res) => {
        if (res.createdAt) {
          setPosts((prev) =>
            prev.map((p) =>
              p.id === postId
                ? {
                    ...p,
                    comments: p.comments.map((c) =>
                      c.id === newComment.id ? { ...c, createdAt: res.createdAt } : c
                    ),
                  }
                : p
            )
          );
        }
        if (targetPost) {
          pushNotification(
            language === 'my' ? 'မှတ်ချက်အသစ်' : 'New Comment',
            language === 'my'
              ? `${currentUser.name} မှ "${targetPost.title}" တွင် မှတ်ချက်ပေးခဲ့ပါသည်။`
              : `${currentUser.name} commented on "${targetPost.title}".`,
            'community'
          );
        }
      })
      .catch(() => {
        setPosts((prev) =>
          prev.map((p) =>
            p.id === postId
              ? { ...p, comments: p.comments.filter((c) => c.id !== newComment.id) }
              : p
          )
        );
        showToast(
          language === 'my'
            ? 'မှတ်ချက်ကို Database တွင် သိမ်းဆည်း၍ မရပါ။'
            : 'Could not save comment.'
        );
      });
  };

  const handleCreatePost = async (payload: {
    category: Exclude<ForumCategoryId, 'all'>;
    title: string;
    body: string;
    isAnonymous: boolean;
    image?: string;
    tags?: string[];
    pollOptions?: string[];
  }): Promise<boolean> => {
    const authorId = currentUser?.id ?? 'anon';
    const nowIso = new Date().toISOString();
    const newPost: ForumPost = {
      id: `post-${Date.now()}`,
      authorId,
      authorName: payload.isAnonymous
        ? language === 'my'
          ? 'အမည်မဖော်လိုသူ'
          : 'Anonymous Member'
        : currentUser?.name ?? 'AMoe-အမိုး',
      authorHandle: payload.isAnonymous ? 'Anonymous' : currentUser?.handle ?? '@member',
      avatarKey: payload.isAnonymous ? 'anon' : currentUser?.avatarKey ?? 'thiri',
      isAnonymous: payload.isAnonymous,
      timeLabel: language === 'my' ? 'ယခုလေးတင်' : 'Just now',
      createdAt: nowIso,
      minutesAgo: 0,
      category: payload.category,
      categoryLabel: CATEGORY_LABELS[payload.category][language],
      title: payload.title,
      body: payload.body,
      image: payload.image,
      imageAlt: payload.title,
      tags: payload.tags ?? [],
      likes: 0,
      likedByMe: false,
      savedByMe: false,
      comments: [],
      poll:
        payload.pollOptions && payload.pollOptions.length >= 2
          ? {
              totalVotes: 0,
              options: payload.pollOptions.map((label, idx) => ({
                id: `opt-${Date.now()}-${idx}`,
                label,
                votes: 0,
              })),
            }
          : undefined,
    };

    try {
      const createdRes = await withActionLoader(() => api.createPost(newPost));
      const finalPost = createdRes.createdAt
        ? { ...newPost, createdAt: createdRes.createdAt }
        : newPost;
      setPosts((prev) => [finalPost, ...prev]);
      showToast(
        language === 'my'
          ? 'ဆွေးနွေးမှုအသစ်ကို အောင်မြင်စွာ တင်ပြီးပါပြီ။'
          : 'New discussion published.'
      );
      return true;
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : language === 'my'
          ? 'ပို့စ်တင်၍ မရပါ။'
          : 'Could not publish discussion.'
      );
      return false;
    }
  };

  const handleDeletePost = (postId: string) => {
    const prevPosts = posts;
    setPosts((prev) => prev.filter((p) => p.id !== postId));
    withActionLoader(() => api.deletePost(postId))
      .then(() => {
        showToast(
          language === 'my' ? 'ပို့စ်ကို ဖျက်သိမ်းပြီးပါပြီ။' : 'Discussion deleted.'
        );
      })
      .catch(() => {
        setPosts(prevPosts);
        showToast(
          language === 'my' ? 'ပို့စ်ကို ဖျက်သိမ်း၍ မရပါ။' : 'Could not delete discussion.'
        );
      });
  };

  // Household & Smart Coordination Handlers
  const handleUpdateTaskStatus = (taskId: string, status: TaskStatus) => {
    const prevTasks = tasks;
    setTasks((prev) =>
      prev.map((task) =>
        task.id === taskId
          ? { ...task, status, isOverdue: status === 'completed' ? false : task.isOverdue }
          : task
      )
    );
    withActionLoader(() => api.updateTaskStatus(taskId, status))
      .then(() => {
        refreshHistory();
      })
      .catch(() => {
        setTasks(prevTasks);
        showToast(
          language === 'my'
            ? 'တာဝန်အခြေအနေ ပြောင်းလဲ၍ မရပါ။'
            : 'Could not update task status.'
        );
      });
  };

  const handleCreateTask = (task: Omit<HouseholdTask, 'id'>) => {
    const created: HouseholdTask = {
      ...task,
      id: `task-${Date.now()}`,
    };
    const assignee = members.find((m) => m.id === created.assigneeId);
    withActionLoader(() => api.createTask(created))
      .then(() => {
        setTasks((prev) => [created, ...prev]);
        refreshHistory();
        showToast(
          language === 'my' ? 'တာဝန်အသစ်ကို ထည့်သွင်းပြီးပါပြီ။' : 'New task added.'
        );
        pushNotification(
          language === 'my' ? 'အိမ်မှုတာဝန်အသစ်' : 'New Household Task',
          language === 'my'
            ? `${assignee?.name ?? 'မိသားစုဝင်'} အတွက် "${created.title}" တာဝန် ထည့်သွင်းပြီးပါပြီ။`
            : `Assigned "${created.title}" to ${assignee?.name ?? 'Member'}.`,
          'household'
        );
      })
      .catch((err) => {
        showToast(
          err instanceof Error
            ? err.message
            : language === 'my'
            ? 'တာဝန်အသစ် ထည့်သွင်း၍ မရပါ။'
            : 'Could not add task.'
        );
      });
  };

  const handleDeleteTask = (taskId: string) => {
    const prevTasks = tasks;
    setTasks((prev) => prev.filter((task) => task.id !== taskId));
    withActionLoader(() => api.deleteTask(taskId))
      .then(() => {
        refreshHistory();
        showToast(language === 'my' ? 'တာဝန်ကို ဖျက်သိမ်းပြီးပါပြီ။' : 'Task deleted.');
      })
      .catch(() => {
        setTasks(prevTasks);
        showToast(
          language === 'my' ? 'တာဝန်ကို ဖျက်သိမ်း၍ မရပါ။' : 'Could not delete task.'
        );
      });
  };

  const handleUpdateAvailability = (
    memberId: string,
    status: AvailabilityStatus,
    label: string
  ) => {
    const prevMembers = members;
    setMembers((prev) =>
      prev.map((m) =>
        m.id === memberId
          ? { ...m, availability: status, availabilityLabel: label, isRestDay: status === 'rest' }
          : m
      )
    );
    withActionLoader(() =>
      api.updateMember(memberId, {
        availability: status,
        availabilityLabel: label,
        isRestDay: status === 'rest',
      })
    )
      .then(() => {
        refreshHistory();
        showToast(
          language === 'my'
            ? 'သင့်အားလပ်ချိန် အခြေအနေကို ပြောင်းလဲပြီးပါပြီ။'
            : 'Availability status updated.'
        );
      })
      .catch(() => {
        setMembers(prevMembers);
        showToast(
          language === 'my'
            ? 'အားလပ်ချိန် ပြောင်းလဲ၍ မရပါ။'
            : 'Could not update availability.'
        );
      });
  };

  const handleToggleRestDay = (memberId: string) => {
    const target = members.find((m) => m.id === memberId);
    if (!target) return;
    const nextRest = !target.isRestDay;
    const nextAvailability: AvailabilityStatus = nextRest ? 'rest' : 'available';
    const nextLabel = nextRest ? 'Rest Day Active' : 'Available now';

    setMembers((prev) =>
      prev.map((m) =>
        m.id === memberId
          ? {
              ...m,
              isRestDay: nextRest,
              availability: nextAvailability,
              availabilityLabel: nextLabel,
            }
          : m
      )
    );
    api
      .updateMember(memberId, {
        isRestDay: nextRest,
        availability: nextAvailability,
        availabilityLabel: nextLabel,
      })
      .then(() => refreshHistory())
      .catch(() =>
        showToast(
          language === 'my' ? 'Rest Day ပြောင်းလဲ၍ မရပါ။' : 'Could not toggle Rest Day.'
        )
      );
  };

  return (
    <div className="min-h-screen bg-light-surface text-light-on-surface font-body overflow-x-hidden">
      {/* Whole-App Global Action & Navigation Loader */}
      {isActionBusy && !authLoading && dbStatus !== 'loading' && (
        <>
          <div
            aria-hidden="true"
            className="fixed top-0 inset-x-0 z-50 h-1 bg-light-primary/20 overflow-hidden pointer-events-none"
          >
            <div className="h-full bg-saffron animate-loader-bar rounded-full" />
          </div>
          <div
            role="status"
            aria-live="polite"
            className="fixed top-18 left-1/2 -translate-x-1/2 z-50 pointer-events-none px-4 py-2 rounded-full bg-white/95 backdrop-blur-md border border-light-outline-variant shadow-lg flex items-center gap-2.5 animate-fade-slide"
          >
            <span className="w-4 h-4 rounded-full border-2 border-light-primary border-t-aqua-splash animate-loader-ring" />
            <span className="font-label text-label-sm text-light-on-surface font-semibold">
              {t.actionLoadingText}
            </span>
          </div>
        </>
      )}

      {authUser && (dbStatus === 'not-configured' || dbStatus === 'schema-error') && (
        <div
          role="alert"
          className="bg-warning-container text-on-warning-container border-b border-light-outline-variant px-4 py-2.5"
        >
          <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <span className="text-label-md">
              {dbStatus === 'not-configured' ? t.dbNotConfigured : dbError ?? t.dbSchemaError}
            </span>
            <button
              type="button"
              onClick={() => void loadDatabase()}
              className="self-start sm:self-auto px-3.5 py-1.5 rounded-xl bg-white text-light-on-surface font-label text-label-md shrink-0 cursor-pointer"
            >
              {t.retryBtn}
            </button>
          </div>
        </div>
      )}

      {authLoading || (authUser && dbStatus === 'loading') ? (
        <div className="min-h-screen flex flex-col items-center justify-center gap-5 p-8 relative">
          <div
            aria-hidden="true"
            className="fixed top-0 inset-x-0 z-50 h-1 bg-light-primary/20 overflow-hidden pointer-events-none"
          >
            <div className="h-full bg-saffron animate-loader-bar rounded-full" />
          </div>
          <div className="relative w-16 h-16 flex items-center justify-center">
            <span
              aria-hidden="true"
              className="absolute inset-0 rounded-full border-[3px] border-surf-spray border-t-light-primary border-r-aqua-splash animate-loader-ring"
            />
            <div className="w-11 h-11 rounded-2xl bg-light-primary flex items-center justify-center text-light-on-primary shadow-card">
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                cottage
              </span>
            </div>
          </div>
          <div className="flex flex-col items-center gap-2">
            <span className="font-display text-title-md text-light-on-surface font-bold">
              {t.brandName}
            </span>
            <div className="flex items-center gap-1.5" aria-hidden="true">
              <span
                className="w-2 h-2 rounded-full bg-ocean-breeze animate-loader-wave"
                style={{ animationDelay: '0ms' }}
              />
              <span
                className="w-2 h-2 rounded-full bg-seaside-sky animate-loader-wave"
                style={{ animationDelay: '150ms' }}
              />
              <span
                className="w-2 h-2 rounded-full bg-sunlit-glow animate-loader-wave"
                style={{ animationDelay: '300ms' }}
              />
            </div>
            <p className="font-label text-label-md text-light-on-surface-variant">{t.loadingDb}</p>
          </div>
        </div>
      ) : !authUser ? (
        <AuthScreen
          language={language}
          onChangeLanguage={setLanguage}
          onAuthSuccess={(user, token) => void handleAuthSuccess(user, token)}
        />
      ) : (
        <>
          <AppHeader
            currentView={currentView}
            onNavigate={handleNavigate}
            unreadNotifications={unreadNotifications}
            onOpenComposer={() => handleOpenComposer('default')}
            authUser={authUser}
            currentUser={currentUser}
            language={language}
            onChangeLanguage={setLanguage}
          />

          {currentView === 'community' && canAccessFullApp && (
            <CommunityView
              language={language}
              posts={posts}
              otherMoms={otherMoms}
              currentUser={currentUser}
              activeCategory={activeCategory}
              onCategoryChange={setActiveCategory}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              onToggleLike={handleToggleLike}
              onToggleSave={handleToggleSave}
              onVotePoll={handleVotePoll}
              onAddComment={handleAddComment}
              onDeletePost={handleDeletePost}
              isComposerOpen={isComposerOpen}
              composerPreset={composerPreset}
              onOpenComposer={handleOpenComposer}
              onCloseComposer={() => setIsComposerOpen(false)}
              onCreatePost={handleCreatePost}
              onOpenProfile={() => handleNavigate('profile')}
              onShowToast={showToast}
            />
          )}

          {currentView === 'household' && (
            <HouseholdView
              language={language}
              tasks={tasks}
              members={members}
              currentUser={currentUser}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              onNavigate={handleNavigate}
              onUpdateTaskStatus={handleUpdateTaskStatus}
              onCreateTask={handleCreateTask}
              onDeleteTask={handleDeleteTask}
              onToggleRestDay={handleToggleRestDay}
              onOpenProfile={() => handleNavigate('profile')}
            />
          )}

          {currentView === 'history' && (
            <FamilyHistoryView
              language={language}
              history={history}
              members={members}
              onNavigate={handleNavigate}
            />
          )}

          {currentView === 'finance' && canAccessFullApp && (
            <FinanceView
              language={language}
              entries={financeEntries}
              budgetPlan={budgetPlan}
              onSaveBudgetPlan={async (plan) => {
                const prevPlan = budgetPlan;
                setBudgetPlan(plan);
                try {
                  await withActionLoader(() => api.saveBudgetPlan(plan));
                  showToast(
                    language === 'my'
                      ? 'လစဉ်ဘတ်ဂျက်နှင့် ဦးစားပေးများ သိမ်းဆည်းပြီးပါပြီ။'
                      : 'Monthly budget plan & priorities saved.'
                  );
                  return null;
                } catch (err) {
                  setBudgetPlan(prevPlan);
                  const errMsg =
                    err instanceof Error && err.message
                      ? err.message
                      : language === 'my'
                      ? 'ဘတ်ဂျက်အစီအစဉ် သိမ်းဆည်း၍ မရပါ။'
                      : 'Could not save budget plan.';
                  showToast(errMsg);
                  return errMsg;
                }
              }}
              onAddEntry={(entry) => {
                const created: FinanceEntry = { ...entry, id: `fin-${Date.now()}` };
                withActionLoader(() => api.createFinanceEntry(created))
                  .then(() => {
                    setFinanceEntries((prev) => [created, ...prev]);
                    showToast(
                      language === 'my'
                        ? 'ငွေစာရင်းမှတ်တမ်း ထည့်သွင်းပြီးပါပြီ။'
                        : 'Finance entry saved.'
                    );
                  })
                  .catch((err) => {
                    showToast(
                      err instanceof Error
                        ? err.message
                        : language === 'my'
                        ? 'ငွေစာရင်း သိမ်းဆည်း၍ မရပါ။'
                        : 'Could not save finance entry.'
                    );
                  });
              }}
              onUpdateEntry={async (id, updates) => {
                const prev = financeEntries;
                setFinanceEntries((list) =>
                  list.map((item) => (item.id === id ? { ...updates, id } : item))
                );
                try {
                  await withActionLoader(() => api.updateFinanceEntry(id, updates));
                  showToast(
                    language === 'my'
                      ? 'ငွေစာရင်း ပြင်ဆင်မှု သိမ်းဆည်းပြီးပါပြီ။'
                      : 'Finance entry updated.'
                  );
                  return true;
                } catch (err) {
                  setFinanceEntries(prev);
                  showToast(
                    err instanceof Error
                      ? err.message
                      : language === 'my'
                      ? 'ငွေစာရင်း ပြင်ဆင်၍ မရပါ။'
                      : 'Could not update finance entry.'
                  );
                  return false;
                }
              }}
              onDeleteEntry={(id) => {
                const prev = financeEntries;
                setFinanceEntries((list) => list.filter((e) => e.id !== id));
                withActionLoader(() => api.deleteFinanceEntry(id)).catch(() => {
                  setFinanceEntries(prev);
                  showToast(
                    language === 'my'
                      ? 'ငွေစာရင်း ဖျက်သိမ်း၍ မရပါ။'
                      : 'Could not delete finance entry.'
                  );
                });
              }}
            />
          )}

          {currentView === 'alerts' && (
            <AlertsView
              language={language}
              notifications={notifications}
              userRole={authUser?.role ?? 'member'}
              onMarkAllRead={() => {
                setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
                withActionLoader(() => api.markAllNotificationsRead()).catch(() => {});
              }}
              onSelectNotification={(targetView, id) => {
                setNotifications((prev) =>
                  prev.map((n) => (n.id === id ? { ...n, read: true } : n))
                );
                api.markNotificationRead(id).catch(() => {});
                handleNavigate(targetView);
              }}
              onNavigate={handleNavigate}
            />
          )}

          {currentView === 'profile' && (
            <ProfileView
              language={language}
              onChangeLanguage={setLanguage}
              authUser={authUser}
              members={members}
              currentUser={currentUser}
              myTasksCount={
                currentUser
                  ? tasks.filter(
                      (item) => item.assigneeId === currentUser.id && item.status !== 'completed'
                    ).length
                  : 0
              }
              savedPostsCount={canAccessFullApp ? posts.filter((p) => p.savedByMe).length : 0}
              generatedCredentials={generatedCredentials}
              sessionCredentials={sessionCredentials}
              onDismissCredentials={() => setGeneratedCredentials(null)}
              onCreateMember={handleCreateMember}
              onUpdateAvailability={handleUpdateAvailability}
              onUpdateSchedule={handleUpdateSchedule}
              onResetCredentials={handleResetCredentials}
              onDeleteMember={handleDeleteMember}
              onLogout={() => void handleLogout()}
            />
          )}

          {authUser && (
            <MobileBottomNav
              currentView={currentView}
              userRole={authUser.role}
              onNavigate={handleNavigate}
              unreadNotifications={unreadNotifications}
              language={language}
            />
          )}
        </>
      )}

      <DetailModal
        infoTopic={activeInfoTopic}
        language={language}
        onClose={() => {
          setActiveInfoTopic(null);
        }}
      />

      {/* Non-blocking Toast Banner */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 md:bottom-6 right-4 z-50 px-4 py-3 rounded-2xl bg-light-on-surface text-white shadow-xl font-label text-label-md flex items-center gap-2.5 max-w-[calc(100vw-2rem)]"
        >
          <span className="material-symbols-outlined text-title-md text-saffron shrink-0">
            check_circle
          </span>
          <span className="break-words">{toastMessage}</span>
        </div>
      )}
    </div>
  );
}
