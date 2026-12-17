import type {
  AuthUser,
  AvailabilityStatus,
  AvatarKey,
  FamilyHistoryItem,
  FamilyMember,
  FinanceBudgetPlan,
  FinanceEntry,
  ForumPost,
  GeneratedMemberCredentials,
  HouseholdTask,
  MotherDirectoryItem,
  NotificationItem,
  PublicSummary,
  TaskStatus,
  TimeSlot,
} from '../types';

export interface BootstrapResponse {
  configured: boolean;
  schemaReady?: boolean;
  unauthorized?: boolean;
  error?: string;
  data?: {
    members: FamilyMember[];
    otherMoms?: MotherDirectoryItem[];
    posts: ForumPost[];
    tasks: HouseholdTask[];
    history: FamilyHistoryItem[];
    financeEntries: FinanceEntry[];
    budgetPlan?: FinanceBudgetPlan;
    notifications: NotificationItem[];
  };
}

let inMemoryAccessToken: string | null = null;

async function requestJson<T = unknown>(url: string, options?: RequestInit): Promise<T> {
  const headers = new Headers(options?.headers);
  if (!headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  headers.set('X-Requested-With', 'XMLHttpRequest');
  if (inMemoryAccessToken) {
    headers.set('Authorization', `Bearer ${inMemoryAccessToken}`);
  }

  const res = await fetch(url, {
    credentials: 'same-origin',
    ...options,
    headers,
  });
  const payload = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(payload?.error || `Request failed (${res.status})`);
  }
  return payload as T;
}

export const api = {
  setAccessToken(token: string | null) {
    inMemoryAccessToken = token;
  },

  async publicSummary(): Promise<PublicSummary> {
    try {
      return await requestJson<PublicSummary>('/api/public-summary');
    } catch {
      return { members: 0, posts: 0, tasks: 0 };
    }
  },

  async getMe(): Promise<{ authenticated: boolean; user: AuthUser | null; token?: string }> {
    try {
      return await requestJson<{ authenticated: boolean; user: AuthUser | null; token?: string }>(
        '/api/auth/me'
      );
    } catch {
      return { authenticated: false, user: null };
    }
  },

  signup(payload: {
    identifier: string;
    password: string;
    name: string;
    avatarKey: AvatarKey;
  }) {
    return requestJson<{ user: AuthUser; token: string }>('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  login(payload: { identifier: string; password: string }) {
    return requestJson<{ user: AuthUser; token: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  logout() {
    return requestJson<{ ok: boolean }>('/api/auth/logout', {
      method: 'POST',
    });
  },

  async bootstrap(): Promise<BootstrapResponse> {
    try {
      const headers = new Headers({
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      });
      if (inMemoryAccessToken) {
        headers.set('Authorization', `Bearer ${inMemoryAccessToken}`);
      }
      const res = await fetch('/api/bootstrap', {
        credentials: 'same-origin',
        headers,
      });
      if (res.status === 401) {
        return { configured: true, schemaReady: false, unauthorized: true };
      }
      const payload = (await res.json().catch(() => null)) as BootstrapResponse | null;
      if (payload) return payload;
      return { configured: false, schemaReady: false, error: 'Unable to reach API server.' };
    } catch {
      return { configured: false, schemaReady: false, error: 'Unable to reach API server.' };
    }
  },

  createMember(member: {
    id: string;
    name: string;
    roleLabel?: string;
    occupationRole?: string;
    availableSlots: TimeSlot[];
    handle?: string;
    avatarKey: AvatarKey;
    loginId?: string;
    password?: string;
  }) {
    return requestJson<{
      ok: boolean;
      authUserId: string;
      credentials: GeneratedMemberCredentials;
    }>('/api/members', {
      method: 'POST',
      body: JSON.stringify(member),
    });
  },

  resetMemberCredentials(memberId: string, password?: string) {
    return requestJson<{ ok: boolean; credentials: GeneratedMemberCredentials }>(
      `/api/members/${encodeURIComponent(memberId)}/credentials`,
      {
        method: 'POST',
        body: JSON.stringify({ password }),
      }
    );
  },

  updateMember(
    memberId: string,
    updates: {
      availability?: AvailabilityStatus;
      availabilityLabel?: string;
      weeklyHours?: number;
      isRestDay?: boolean;
      occupationRole?: string;
      availableSlots?: TimeSlot[];
    }
  ) {
    return requestJson(`/api/members/${encodeURIComponent(memberId)}`, {
      method: 'PATCH',
      body: JSON.stringify(updates),
    });
  },

  deleteMember(memberId: string) {
    return requestJson(`/api/members/${encodeURIComponent(memberId)}`, {
      method: 'DELETE',
    });
  },

  createPost(post: ForumPost) {
    return requestJson<{ ok: boolean; createdAt?: string }>('/api/posts', {
      method: 'POST',
      body: JSON.stringify(post),
    });
  },

  updatePostLike(postId: string, likes: number, likedByMe: boolean) {
    return requestJson(`/api/posts/${encodeURIComponent(postId)}/like`, {
      method: 'PATCH',
      body: JSON.stringify({ likes, likedByMe }),
    });
  },

  updatePostSave(postId: string, savedByMe: boolean) {
    return requestJson(`/api/posts/${encodeURIComponent(postId)}/save`, {
      method: 'PATCH',
      body: JSON.stringify({ savedByMe }),
    });
  },

  votePostPoll(postId: string, optionId: string) {
    return requestJson<{ ok: boolean; poll?: ForumPost['poll'] }>(
      `/api/posts/${encodeURIComponent(postId)}/poll`,
      {
        method: 'PATCH',
        body: JSON.stringify({ optionId }),
      }
    );
  },

  addComment(
    postId: string,
    comment: { id: string; authorId: string; authorName: string; avatarKey: string; text: string }
  ) {
    return requestJson<{ ok: boolean; createdAt?: string }>(
      `/api/posts/${encodeURIComponent(postId)}/comments`,
      {
        method: 'POST',
        body: JSON.stringify(comment),
      }
    );
  },

  deletePost(postId: string) {
    return requestJson(`/api/posts/${encodeURIComponent(postId)}`, {
      method: 'DELETE',
    });
  },

  createTask(task: HouseholdTask) {
    return requestJson('/api/tasks', {
      method: 'POST',
      body: JSON.stringify(task),
    });
  },

  updateTaskStatus(taskId: string, status: TaskStatus) {
    return requestJson(`/api/tasks/${encodeURIComponent(taskId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
  },

  deleteTask(taskId: string) {
    return requestJson(`/api/tasks/${encodeURIComponent(taskId)}`, {
      method: 'DELETE',
    });
  },

  getHistory() {
    return requestJson<{ history: FamilyHistoryItem[] }>('/api/history');
  },

  createFinanceEntry(entry: FinanceEntry) {
    return requestJson('/api/finance', {
      method: 'POST',
      body: JSON.stringify(entry),
    });
  },

  updateFinanceEntry(entryId: string, updates: Omit<FinanceEntry, 'id'>) {
    return requestJson(`/api/finance/${encodeURIComponent(entryId)}`, {
      method: 'PATCH',
      body: JSON.stringify(updates),
    });
  },

  deleteFinanceEntry(entryId: string) {
    return requestJson(`/api/finance/${encodeURIComponent(entryId)}`, {
      method: 'DELETE',
    });
  },

  saveBudgetPlan(plan: FinanceBudgetPlan) {
    return requestJson<{ ok: boolean }>('/api/finance/budget', {
      method: 'PUT',
      body: JSON.stringify(plan),
    });
  },

  createNotification(notification: NotificationItem) {
    return requestJson('/api/notifications', {
      method: 'POST',
      body: JSON.stringify(notification),
    });
  },

  markAllNotificationsRead() {
    return requestJson('/api/notifications/read-all', {
      method: 'PATCH',
    });
  },

  markNotificationRead(notificationId: string) {
    return requestJson(`/api/notifications/${encodeURIComponent(notificationId)}`, {
      method: 'PATCH',
    });
  },
};
