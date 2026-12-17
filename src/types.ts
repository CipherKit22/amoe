export type AppView =
  | 'community'
  | 'household'
  | 'history'
  | 'finance'
  | 'alerts'
  | 'profile';

export type UserRole = 'admin' | 'mother' | 'member';

export type ForumCategoryId =
  | 'all'
  | 'cooking'
  | 'parenting'
  | 'household'
  | 'finance'
  | 'wellness'
  | 'business';

export type ForumFeedTab = 'home' | 'saved' | 'my-discussions' | 'moms';
export type ForumSortTab = 'popular' | 'latest' | 'unanswered';

export interface TimeSlot {
  id: string;
  from: string; // HH:MM (24h)
  to: string;   // HH:MM (24h)
}

export type OccupationRole =
  | 'student'
  | 'office_worker'
  | 'homemaker'
  | 'self_employed'
  | 'rest'
  | 'other';

export interface AuthUser {
  id: string;
  email: string;
  phone?: string;
  loginId?: string;
  name: string;
  role: UserRole;
  roleLabel: string;
  householdId: string;
  memberId?: string;
  avatarKey: AvatarKey;
  handle?: string;
}

export interface PublicSummary {
  families?: number;
  members: number;
  posts: number;
  tasks: number;
}

export interface PollOption {
  id: string;
  label: string;
  votes: number;
}

export interface ForumComment {
  id: string;
  authorId: string;
  authorName: string;
  avatarKey: AvatarKey;
  timeLabel: string;
  createdAt?: string;
  text: string;
}

export interface ForumPost {
  id: string;
  authorId: string;
  authorName: string;
  authorHandle: string;
  avatarKey: AvatarKey;
  isAnonymous?: boolean;
  timeLabel: string;
  createdAt?: string;
  minutesAgo: number;
  category: Exclude<ForumCategoryId, 'all'>;
  categoryLabel: string;
  title: string;
  body: string;
  image?: string;
  imageAlt?: string;
  tags: string[];
  likes: number;
  likedByMe?: boolean;
  savedByMe?: boolean;
  comments: ForumComment[];
  poll?: {
    totalVotes: number;
    votedOptionId?: string;
    options: PollOption[];
  };
}

export type AvatarKey = 'thiri' | 'maymay' | 'koaung' | 'maungmaung' | 'hinn' | 'anon';

export type AvailabilityStatus = 'available' | 'partially' | 'busy' | 'rest';

export interface FamilyMember {
  id: string;
  householdId?: string;
  authUserId?: string;
  loginId?: string;
  systemRole: UserRole;
  name: string;
  roleLabel: string;
  occupationRole: string;
  availableSlots: TimeSlot[];
  handle: string;
  avatarKey: AvatarKey;
  availability: AvailabilityStatus;
  availabilityLabel: string;
  weeklyHours: number;
  isRestDay?: boolean;
}

export interface MotherDirectoryItem {
  id: string;
  name: string;
  handle: string;
  avatarKey: AvatarKey;
  availability: AvailabilityStatus;
  postsCount: number;
}

export type TaskStatus = 'pending' | 'in-progress' | 'completed';
export type TaskCategory = 'Cleaning' | 'Cooking' | 'Laundry' | 'Shopping';
export type TaskPriority = 'High Priority' | 'Medium' | 'Low';

export interface HouseholdTask {
  id: string;
  householdId?: string;
  title: string;
  category: TaskCategory;
  priority: TaskPriority;
  status: TaskStatus;
  timeLabel: string;
  durationMinutes: number;
  assigneeId: string;
  dayOfWeek: string;
  isOverdue?: boolean;
  completedById?: string;
  completedByName?: string;
  completedAt?: string;
}

export type FinancePriority = 'high' | 'medium' | 'low';

export interface FinanceBudgetPlan {
  monthlyBudgetMmk: number;
  priorities: Record<FinanceEntry['category'], FinancePriority>;
}

export interface FinanceEntry {
  id: string;
  householdId?: string;
  title: string;
  category: 'Food' | 'Utilities' | 'Education' | 'Savings' | 'Household';
  type: 'expense' | 'income';
  amountMmk: number;
  entryDate: string; // YYYY-MM-DD
  dateLabel: string;
  note?: string;
  image?: string;
}

export interface FamilyHistoryItem {
  id: string;
  householdId?: string;
  actorId: string;
  actorName: string;
  actionType:
    | 'task_created'
    | 'task_started'
    | 'task_completed'
    | 'task_reopened'
    | 'task_deleted'
    | 'swap_requested'
    | 'swap_approved'
    | 'availability_updated'
    | 'member_added';
  summary: string;
  targetTitle?: string;
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  householdId?: string;
  title: string;
  body: string;
  timeLabel: string;
  createdAt?: string;
  read: boolean;
  targetView: AppView;
}

export interface GeneratedMemberCredentials {
  memberId: string;
  name: string;
  loginId: string;
  password: string;
  mode?: 'created' | 'reset';
}
