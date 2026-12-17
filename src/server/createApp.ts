import { randomInt } from 'node:crypto';
import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import type { AuthUser, TimeSlot, UserRole } from '../types';

function createSupabaseAdmin(): SupabaseClient | null {
  const url = process.env.SUPABASE_URL?.trim();
  const key = (
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY
  )?.trim();

  if (!url || !key) return null;

  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    return createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  } catch {
    return null;
  }
}

const SESSION_COOKIE_NAME = 'esm_session';
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7;

const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'adminamoe@gmail.com').trim().toLowerCase();
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD?.trim() || '';

const PHONE_EMAIL_DOMAIN = 'phone.eainshinma.app';
const MEMBER_EMAIL_DOMAIN = 'family.eainshinma.app';

const ALLOWED_FORUM_CATEGORIES = new Set([
  'cooking',
  'parenting',
  'household',
  'finance',
  'wellness',
  'business',
]);
const ALLOWED_TASK_CATEGORIES = new Set(['Cleaning', 'Cooking', 'Laundry', 'Shopping']);
const ALLOWED_TASK_PRIORITIES = new Set(['High Priority', 'Medium', 'Low']);
const ALLOWED_TASK_STATUSES = new Set(['pending', 'in-progress', 'completed']);
const ALLOWED_AVAILABILITY = new Set(['available', 'partially', 'busy', 'rest']);
const ALLOWED_AVATAR_KEYS = new Set(['thiri', 'maymay', 'koaung', 'maungmaung', 'hinn', 'anon']);
const ALLOWED_DAYS = new Set(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']);
const ALLOWED_FINANCE_CATEGORIES = new Set([
  'Food',
  'Utilities',
  'Education',
  'Savings',
  'Household',
]);
const ALLOWED_NOTIF_VIEWS = new Set([
  'landing',
  'community',
  'household',
  'history',
  'finance',
  'alerts',
  'profile',
]);

function extractErrorDetails(err: unknown): { code: string; message: string } {
  if (err && typeof err === 'object') {
    const rec = err as { code?: unknown; message?: unknown; details?: unknown };
    const code = typeof rec.code === 'string' ? rec.code : '';
    const message =
      typeof rec.message === 'string' && rec.message.trim()
        ? rec.message.trim()
        : typeof rec.details === 'string'
        ? rec.details.trim()
        : '';
    return { code, message };
  }
  return { code: '', message: '' };
}

function normalizePollForClient(rawPoll: unknown, userId: string) {
  if (!rawPoll || typeof rawPoll !== 'object') return undefined;
  const pollObj = rawPoll as { options?: unknown; votesByUser?: unknown };
  if (!Array.isArray(pollObj.options) || pollObj.options.length === 0) return undefined;

  const votesByUser =
    pollObj.votesByUser &&
    typeof pollObj.votesByUser === 'object' &&
    !Array.isArray(pollObj.votesByUser)
      ? (pollObj.votesByUser as Record<string, string>)
      : {};

  const options = pollObj.options.map((o: unknown, idx: number) => {
    const item = (o && typeof o === 'object' ? o : {}) as {
      id?: unknown;
      label?: unknown;
      votes?: unknown;
    };
    return {
      id: typeof item.id === 'string' && item.id.trim() ? item.id.trim() : `opt-${idx + 1}`,
      label: typeof item.label === 'string' ? item.label : String(item.label ?? ''),
      votes: Math.max(0, Math.floor(Number(item.votes) || 0)),
    };
  });

  const totalVotes = options.reduce((sum, o) => sum + o.votes, 0);
  const userPick = votesByUser[userId];
  const votedOptionId =
    typeof userPick === 'string' && options.some((o) => o.id === userPick) ? userPick : undefined;

  return {
    totalVotes,
    votedOptionId,
    options,
  };
}

const CATEGORY_LABELS: Record<string, string> = {
  cooking: 'Cooking & Food',
  parenting: 'Parenting & Children',
  household: 'Household Management',
  finance: 'Family Finance',
  wellness: "Women's Wellness",
  business: 'Home Business',
};

function sanitizeImageUrl(url: unknown): string | null {
  if (typeof url !== 'string' || !url.trim()) return null;
  const trimmed = url.trim();
  if (trimmed.startsWith('/src/assets/images/')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') return trimmed;
  } catch {
    return null;
  }
  return null;
}

function sanitizeFinanceImage(image: unknown): string | null {
  if (typeof image !== 'string' || !image.trim()) return null;
  const trimmed = image.trim();
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) {
    return trimmed.length <= 1_600_000 ? trimmed : null;
  }
  return sanitizeImageUrl(trimmed);
}

function isValidId(id: unknown): id is string {
  return typeof id === 'string' && id.trim().length > 0 && id.length <= 100;
}

function isValidEmail(email: unknown): email is string {
  return (
    typeof email === 'string' &&
    email.trim().length >= 5 &&
    email.trim().length <= 160 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
  );
}

function isValidDateString(val: unknown): val is string {
  return typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val.trim());
}

function sanitizeTimeSlots(raw: unknown): TimeSlot[] | null {
  if (!Array.isArray(raw)) return null;
  const slots: TimeSlot[] = [];
  for (let i = 0; i < Math.min(raw.length, 10); i++) {
    const item = raw[i] as Record<string, unknown> | null;
    if (!item || typeof item !== 'object') return null;
    const from = typeof item.from === 'string' ? item.from.trim() : '';
    const to = typeof item.to === 'string' ? item.to.trim() : '';
    if (!/^\d{2}:\d{2}$/.test(from) || !/^\d{2}:\d{2}$/.test(to)) return null;
    if (from >= to) return null;
    slots.push({
      id: typeof item.id === 'string' && item.id.trim() ? item.id.trim().slice(0, 40) : `slot-${i + 1}`,
      from,
      to,
    });
  }
  return slots;
}

type ParsedAuthIdentifier =
  | { kind: 'email'; authEmail: string; displayEmail: string; phone: ''; loginId: '' }
  | { kind: 'phone'; authEmail: string; displayEmail: ''; phone: string; loginId: '' }
  | { kind: 'loginId'; authEmail: string; displayEmail: ''; phone: ''; loginId: string };

function normalizePhoneNumber(raw: string): string | null {
  const cleaned = raw.trim().replace(/[\s\-().]/g, '');
  if (!/^\+?\d+$/.test(cleaned)) return null;

  let digits = cleaned.startsWith('+') ? cleaned.slice(1) : cleaned;
  if (digits.startsWith('09') && digits.length >= 9 && digits.length <= 12) {
    digits = `95${digits.slice(1)}`;
  } else if (digits.startsWith('0') && digits.length >= 8 && digits.length <= 11) {
    digits = `95${digits.slice(1)}`;
  }

  if (digits.length < 8 || digits.length > 15) return null;
  return `+${digits}`;
}

function parseLoginIdentifier(raw: unknown): ParsedAuthIdentifier | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (trimmed.includes('@')) {
    if (!isValidEmail(trimmed)) return null;
    const lower = trimmed.toLowerCase();
    return { kind: 'email', authEmail: lower, displayEmail: lower, phone: '', loginId: '' };
  }

  const normalizedPhone = normalizePhoneNumber(trimmed);
  if (normalizedPhone) {
    const digitsOnly = normalizedPhone.slice(1);
    return {
      kind: 'phone',
      authEmail: `ph_${digitsOnly}@${PHONE_EMAIL_DOMAIN}`,
      displayEmail: '',
      phone: normalizedPhone,
      loginId: '',
    };
  }

  // Family member Login ID (e.g. aung_01)
  if (/^[a-zA-Z0-9._-]{3,40}$/.test(trimmed)) {
    const loginId = trimmed.toLowerCase();
    return {
      kind: 'loginId',
      authEmail: `mem_${loginId}@${MEMBER_EMAIL_DOMAIN}`,
      displayEmail: '',
      phone: '',
      loginId,
    };
  }

  return null;
}

function generateLoginId(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 10);
  const suffix = String(randomInt(100, 9999));
  return `${base || 'family'}${suffix}`;
}

function generateMemberPassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  let result = '';
  for (let i = 0; i < 8; i++) {
    result += chars[randomInt(0, chars.length)];
  }
  return result;
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const eqIdx = part.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = part.slice(0, eqIdx).trim();
    const rawVal = part.slice(eqIdx + 1).trim();
    try {
      result[key] = decodeURIComponent(rawVal);
    } catch {
      result[key] = rawVal;
    }
  }
  return result;
}

function isHttpsRequest(req: Request): boolean {
  const forwardedProto = req.headers['x-forwarded-proto'];
  if (typeof forwardedProto === 'string') {
    return forwardedProto.split(',')[0].trim() === 'https';
  }
  return req.secure || req.protocol === 'https';
}

function setSessionCookie(req: Request, res: Response, token: string) {
  const encoded = encodeURIComponent(token);
  const parts = [
    `${SESSION_COOKIE_NAME}=${encoded}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${SESSION_MAX_AGE_SECONDS}`,
  ];
  if (isHttpsRequest(req)) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(req: Request, res: Response) {
  const parts = [`${SESSION_COOKIE_NAME}=`, 'Path=/', 'HttpOnly', 'Max-Age=0'];
  if (isHttpsRequest(req)) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function extractAuthToken(req: Request): { token: string | null; viaBearer: boolean } {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return { token: bearer, viaBearer: true };
  }
  const cookies = parseCookies(req.headers.cookie);
  const cookieToken = cookies[SESSION_COOKIE_NAME];
  return { token: cookieToken || null, viaBearer: false };
}

function hasValidCsrf(req: Request): boolean {
  const requestedWith = req.headers['x-requested-with'];
  if (typeof requestedWith === 'string' && requestedWith.toLowerCase() === 'xmlhttprequest') {
    return true;
  }
  const hostHeader = (req.headers['x-forwarded-host'] || req.headers.host || '')
    .toString()
    .split(',')[0]
    .trim();
  const origin = req.headers.origin;
  if (origin && hostHeader) {
    try {
      return new URL(origin).host === hostHeader;
    } catch {
      return false;
    }
  }
  return false;
}

function toAuthUserDto(sbUser: User): AuthUser {
  const meta = (sbUser.user_metadata ?? {}) as Record<string, unknown>;
  const rawEmail = (sbUser.email ?? '').trim();
  const lowerEmail = rawEmail.toLowerCase();
  const isSyntheticPhoneEmail = lowerEmail.endsWith(`@${PHONE_EMAIL_DOMAIN}`);
  const isSyntheticMemberEmail = lowerEmail.endsWith(`@${MEMBER_EMAIL_DOMAIN}`);
  const displayEmail = isSyntheticPhoneEmail || isSyntheticMemberEmail ? '' : rawEmail;

  const rawPhone =
    typeof meta.phone === 'string' && meta.phone.trim()
      ? meta.phone.trim()
      : sbUser.phone?.trim() ?? '';

  const loginId =
    typeof meta.loginId === 'string' && meta.loginId.trim()
      ? meta.loginId.trim()
      : isSyntheticMemberEmail
      ? lowerEmail.replace(/^mem_/, '').replace(`@${MEMBER_EMAIL_DOMAIN}`, '')
      : undefined;

  let role: UserRole;
  if (lowerEmail === ADMIN_EMAIL) {
    role = 'admin';
  } else if (meta.role === 'mother' || meta.role === 'member' || meta.role === 'admin') {
    role = meta.role;
  } else if (isSyntheticMemberEmail) {
    role = 'member';
  } else {
    role = 'mother';
  }

  const rawName = typeof meta.name === 'string' && meta.name.trim() ? meta.name.trim() : null;
  const fallbackName =
    role === 'admin'
      ? 'Admin'
      : displayEmail
      ? displayEmail.split('@')[0]
      : rawPhone || loginId || 'Member';
  const name = (rawName || fallbackName).slice(0, 100);

  const rawRoleLabel =
    role === 'admin'
      ? 'Admin'
      : typeof meta.roleLabel === 'string' && meta.roleLabel.trim()
      ? meta.roleLabel.trim()
      : role === 'mother'
      ? 'Mother'
      : 'Member';

  const avatarKey =
    typeof meta.avatarKey === 'string' && ALLOWED_AVATAR_KEYS.has(meta.avatarKey)
      ? (meta.avatarKey as AuthUser['avatarKey'])
      : 'thiri';

  const handleBase = name.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 20);
  const handle =
    typeof meta.handle === 'string' && meta.handle.trim()
      ? meta.handle.trim().slice(0, 60)
      : `@${handleBase || sbUser.id.slice(0, 6)}`;

  const householdId =
    typeof meta.householdId === 'string' && meta.householdId.trim()
      ? meta.householdId.trim()
      : sbUser.id;

  const memberId =
    typeof meta.memberId === 'string' && meta.memberId.trim()
      ? meta.memberId.trim()
      : undefined;

  return {
    id: sbUser.id,
    email: displayEmail,
    phone: rawPhone || undefined,
    loginId,
    name,
    role,
    roleLabel: rawRoleLabel.slice(0, 60),
    householdId,
    memberId,
    avatarKey,
    handle,
  };
}

async function ensureAdminAccount(supabase: SupabaseClient) {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || !ADMIN_PASSWORD) return;
  try {
    const { data: listData } = await supabase.auth.admin.listUsers({ page: 1, perPage: 200 });
    const existing = listData?.users?.find((u) => u.email?.toLowerCase() === ADMIN_EMAIL);
    const adminMeta = {
      role: 'admin',
      name: 'Admin',
      roleLabel: 'Admin',
      avatarKey: 'thiri',
      handle: '@admin',
    };
    if (!existing) {
      await supabase.auth.admin.createUser({
        email: ADMIN_EMAIL,
        password: ADMIN_PASSWORD,
        email_confirm: true,
        user_metadata: adminMeta,
      });
    } else {
      await supabase.auth.admin.updateUserById(existing.id, {
        password: ADMIN_PASSWORD,
        email_confirm: true,
        user_metadata: { ...(existing.user_metadata ?? {}), ...adminMeta },
      });
    }
  } catch (err) {
    console.warn('Could not sync admin account:', err);
  }
}

async function ensureFamilyMemberForAuthUser(
  supabase: SupabaseClient,
  authUser: AuthUser
) {
  // Admin does not need to force-insert a household member row unless absent
  if (authUser.role === 'member' && authUser.memberId) {
    try {
      await supabase
        .from('family_members')
        .update({ auth_user_id: authUser.id })
        .eq('id', authUser.memberId);
    } catch {
      // ignore non-critical sync
    }
    return;
  }

  try {
    const { data: existing } = await supabase
      .from('family_members')
      .select('id, household_id, system_role')
      .eq('id', authUser.id)
      .maybeSingle();

    if (!existing) {
      await supabase.from('family_members').insert({
        id: authUser.id,
        household_id: authUser.householdId,
        auth_user_id: authUser.id,
        system_role: authUser.role,
        name: authUser.name,
        role_label: authUser.roleLabel,
        occupation_role: authUser.role === 'mother' ? 'homemaker' : 'other',
        available_slots: [],
        handle: authUser.handle || '@member',
        avatar_key: authUser.avatarKey,
        availability: 'available',
        availability_label: 'Available now',
        weekly_hours: 0,
        is_rest_day: false,
      });
    } else if (!existing.household_id || existing.system_role !== authUser.role) {
      await supabase
        .from('family_members')
        .update({
          household_id: existing.household_id || authUser.householdId,
          auth_user_id: authUser.id,
          system_role: authUser.role,
        })
        .eq('id', authUser.id);
    }
  } catch (err) {
    console.warn('Could not sync family_members profile for auth user:', err);
  }
}

async function recordFamilyHistory(
  supabase: SupabaseClient,
  payload: {
    householdId: string;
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
  }
) {
  try {
    await supabase.from('family_history').insert({
      id: `hist-${Date.now()}-${randomInt(100, 999)}`,
      household_id: payload.householdId,
      actor_id: payload.actorId,
      actor_name: payload.actorName.slice(0, 100),
      action_type: payload.actionType,
      summary: payload.summary.slice(0, 500),
      target_title: payload.targetTitle ? payload.targetTitle.slice(0, 200) : null,
    });
  } catch (err) {
    console.warn('History log skipped:', err);
  }
}

export function createApiApp(): Express {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));

  const supabase = createSupabaseAdmin();
  if (supabase) {
    void ensureAdminAccount(supabase);
  }

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, supabaseConfigured: Boolean(supabase) });
  });

  app.get('/api/public-summary', async (_req, res) => {
    if (!supabase) {
      return res.json({ families: 0, members: 0, posts: 0, tasks: 0 });
    }
    try {
      const [fRes, mRes, pRes, tRes] = await Promise.all([
        supabase
          .from('family_members')
          .select('id', { count: 'exact', head: true })
          .eq('system_role', 'mother'),
        supabase.from('family_members').select('id', { count: 'exact', head: true }),
        supabase.from('forum_posts').select('id', { count: 'exact', head: true }),
        supabase.from('household_tasks').select('id', { count: 'exact', head: true }),
      ]);
      return res.json({
        families: fRes.count ?? 0,
        members: mRes.count ?? 0,
        posts: pRes.count ?? 0,
        tasks: tRes.count ?? 0,
      });
    } catch {
      return res.json({ families: 0, members: 0, posts: 0, tasks: 0 });
    }
  });

  // Mother-Only Sign Up
  app.post('/api/auth/signup', async (req, res) => {
    if (!supabase) return res.status(503).json({ error: 'Database not configured.' });
    const { identifier, email, phone, password, name, avatarKey } = req.body ?? {};
    const parsed = parseLoginIdentifier(identifier ?? email ?? phone);

    if (
      !parsed ||
      parsed.kind === 'loginId' ||
      parsed.authEmail === ADMIN_EMAIL ||
      typeof password !== 'string' ||
      password.length < 6 ||
      password.length > 128 ||
      typeof name !== 'string' ||
      !name.trim() ||
      name.trim().length > 100
    ) {
      return res.status(400).json({
        error:
          'Only Mothers can create an account here using a valid phone number or email address and password (min 6 characters). Other family members log in using the ID and password created by Mother.',
      });
    }

    const cleanName = name.trim();
    const cleanAvatar = ALLOWED_AVATAR_KEYS.has(avatarKey) ? avatarKey : 'thiri';
    const handleBase = cleanName.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 20);
    const cleanHandle = `@${handleBase || `mother_${Date.now().toString().slice(-4)}`}`;

    try {
      const metadata: Record<string, unknown> = {
        role: 'mother',
        name: cleanName,
        roleLabel: 'Mother',
        avatarKey: cleanAvatar,
        handle: cleanHandle,
        phone: parsed.phone,
        contactType: parsed.kind,
      };

      const hasServiceRole = Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY?.trim());
      if (hasServiceRole) {
        const { data: created, error: createErr } = await supabase.auth.admin.createUser({
          email: parsed.authEmail,
          password,
          email_confirm: true,
          user_metadata: metadata,
        });
        if (createErr) {
          const msg = createErr.message?.toLowerCase().includes('already')
            ? parsed.kind === 'phone'
              ? 'An account with this phone number already exists.'
              : 'An account with this email already exists.'
            : createErr.message || 'Sign up failed.';
          return res
            .status(createErr.message?.toLowerCase().includes('already') ? 409 : 400)
            .json({ error: msg });
        }
        if (!created.user) {
          return res.status(400).json({ error: 'Could not create user account.' });
        }
        await supabase.auth.admin.updateUserById(created.user.id, {
          user_metadata: { ...metadata, householdId: created.user.id },
        });
      } else {
        const { data: signUpData, error: signUpErr } = await supabase.auth.signUp({
          email: parsed.authEmail,
          password,
          options: { data: metadata },
        });
        if (signUpErr) {
          const msg = signUpErr.message?.toLowerCase().includes('already')
            ? parsed.kind === 'phone'
              ? 'An account with this phone number already exists.'
              : 'An account with this email already exists.'
            : signUpErr.message || 'Sign up failed.';
          return res
            .status(signUpErr.message?.toLowerCase().includes('already') ? 409 : 400)
            .json({ error: msg });
        }
        if (signUpData.session?.access_token && signUpData.user) {
          const userDto = toAuthUserDto(signUpData.user);
          await ensureFamilyMemberForAuthUser(supabase, userDto);
          setSessionCookie(req, res, signUpData.session.access_token);
          return res.status(201).json({
            user: userDto,
            token: signUpData.session.access_token,
          });
        }
      }

      const { data: loginData, error: loginErr } = await supabase.auth.signInWithPassword({
        email: parsed.authEmail,
        password,
      });
      if (loginErr || !loginData.session || !loginData.user) {
        return res.status(400).json({
          error: loginErr?.message || 'Account created. Please log in.',
        });
      }

      const userDto = toAuthUserDto(loginData.user);
      await ensureFamilyMemberForAuthUser(supabase, userDto);
      setSessionCookie(req, res, loginData.session.access_token);
      return res.status(201).json({
        user: userDto,
        token: loginData.session.access_token,
      });
    } catch (err) {
      console.error('Signup error:', err);
      return res.status(500).json({ error: 'Unable to create account right now.' });
    }
  });

  // Login (Email, Phone, or Family Member Login ID)
  app.post('/api/auth/login', async (req, res) => {
    if (!supabase) return res.status(503).json({ error: 'Database not configured.' });
    const { identifier, email, phone, password } = req.body ?? {};
    const parsed = parseLoginIdentifier(identifier ?? email ?? phone);
    if (!parsed || typeof password !== 'string' || !password) {
      return res
        .status(400)
        .json({ error: 'Please enter a valid phone number, email, or family Login ID and password.' });
    }

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: parsed.authEmail,
        password,
      });
      if (error || !data.session || !data.user) {
        return res
          .status(401)
          .json({ error: 'Invalid credentials. Please check your ID/phone/email and password.' });
      }
      const userDto = toAuthUserDto(data.user);
      await ensureFamilyMemberForAuthUser(supabase, userDto);
      setSessionCookie(req, res, data.session.access_token);
      return res.json({
        user: userDto,
        token: data.session.access_token,
      });
    } catch (err) {
      console.error('Login error:', err);
      return res.status(500).json({ error: 'Unable to sign in right now.' });
    }
  });

  app.get('/api/auth/me', async (req, res) => {
    if (!supabase) return res.json({ authenticated: false, user: null });
    const { token } = extractAuthToken(req);
    if (!token) return res.json({ authenticated: false, user: null });
    try {
      const { data, error } = await supabase.auth.getUser(token);
      if (error || !data.user) {
        clearSessionCookie(req, res);
        return res.json({ authenticated: false, user: null });
      }
      const userDto = toAuthUserDto(data.user);
      await ensureFamilyMemberForAuthUser(supabase, userDto);
      return res.json({ authenticated: true, user: userDto, token });
    } catch {
      return res.json({ authenticated: false, user: null });
    }
  });

  app.post('/api/auth/logout', (req, res) => {
    clearSessionCookie(req, res);
    return res.json({ ok: true });
  });

  // Strict Authentication Gate
  const requireAuth = async (req: Request, res: Response, next: NextFunction) => {
    if (!supabase) {
      return res.status(503).json({ configured: false, error: 'Database not configured.' });
    }
    const { token, viaBearer } = extractAuthToken(req);
    if (!token) {
      return res.status(401).json({ error: 'Authentication required. Please log in.' });
    }
    if (!viaBearer && req.method !== 'GET' && req.method !== 'HEAD' && !hasValidCsrf(req)) {
      return res.status(403).json({ error: 'Invalid request origin.' });
    }
    try {
      const { data, error } = await supabase.auth.getUser(token);
      if (error || !data.user) {
        clearSessionCookie(req, res);
        return res.status(401).json({ error: 'Session expired. Please log in again.' });
      }
      res.locals.authUser = toAuthUserDto(data.user);
      return next();
    } catch {
      return res.status(401).json({ error: 'Authentication verification failed.' });
    }
  };

  const requireRoles = (...allowed: UserRole[]) => {
    return (_req: Request, res: Response, next: NextFunction) => {
      const user = res.locals.authUser as AuthUser | undefined;
      if (!user || !allowed.includes(user.role)) {
        return res.status(403).json({
          error: 'Only Mothers and Admin can access this feature.',
        });
      }
      return next();
    };
  };

  app.use(
    [
      '/api/bootstrap',
      '/api/members',
      '/api/posts',
      '/api/tasks',
      '/api/history',
      '/api/finance',
      '/api/notifications',
    ],
    requireAuth
  );

  // Enforce RBAC on restricted modules
  app.use('/api/posts', requireRoles('admin', 'mother'));
  app.use('/api/finance', requireRoles('admin', 'mother'));

  app.get('/api/bootstrap', async (_req, res) => {
    if (!supabase) return res.json({ configured: false, schemaReady: false });
    const authUser = res.locals.authUser as AuthUser;
    const isMotherOrAdmin = authUser.role === 'admin' || authUser.role === 'mother';

    try {
      // Strict multi-family isolation: EVERY user (including admin) only receives their own family's private records.
      const scopeHousehold = (q: any) => q.eq('household_id', authUser.householdId);

      const [
        membersRes,
        otherMomsRes,
        postsRes,
        commentsRes,
        tasksRes,
        historyRes,
        financeRes,
        budgetRes,
        notificationsRes,
      ] = await Promise.all([
        scopeHousehold(supabase.from('family_members').select('*')).order('created_at', { ascending: true }),
        isMotherOrAdmin
          ? supabase
              .from('family_members')
              .select('id, name, handle, avatar_key, availability')
              .eq('system_role', 'mother')
              .order('created_at', { ascending: false })
          : Promise.resolve({ data: [], error: null }),
        isMotherOrAdmin
          ? supabase.from('forum_posts').select('*').order('created_at', { ascending: false })
          : Promise.resolve({ data: [], error: null }),
        isMotherOrAdmin
          ? supabase.from('forum_comments').select('*').order('created_at', { ascending: true })
          : Promise.resolve({ data: [], error: null }),
        scopeHousehold(supabase.from('household_tasks').select('*')).order('created_at', { ascending: false }),
        scopeHousehold(supabase.from('family_history').select('*')).order('created_at', { ascending: false }).limit(200),
        isMotherOrAdmin
          ? scopeHousehold(supabase.from('finance_entries').select('*')).order('entry_date', { ascending: false }).order('created_at', { ascending: false })
          : Promise.resolve({ data: [], error: null }),
        isMotherOrAdmin
          ? supabase
              .from('finance_budgets')
              .select('*')
              .eq('household_id', authUser.householdId)
              .maybeSingle()
          : Promise.resolve({ data: null, error: null }),
        scopeHousehold(supabase.from('notifications').select('*')).order('created_at', { ascending: false }),
      ]);

      const anyError =
        membersRes.error ||
        otherMomsRes.error ||
        postsRes.error ||
        commentsRes.error ||
        tasksRes.error ||
        historyRes.error ||
        financeRes.error ||
        notificationsRes.error;

      if (anyError) throw anyError;

      const commentsByPost = new Map<string, any[]>();
      for (const c of commentsRes.data ?? []) {
        const list = commentsByPost.get(c.post_id) ?? [];
        list.push(c);
        commentsByPost.set(c.post_id, list);
      }

      const rawNotifications = notificationsRes.data ?? [];
      const filteredNotifications = isMotherOrAdmin
        ? rawNotifications
        : rawNotifications.filter(
            (n: any) => n.target_view !== 'community' && n.target_view !== 'finance'
          );

      const momPostCounts = new Map<string, number>();
      for (const p of postsRes.data ?? []) {
        if (!p.is_anonymous && typeof p.author_id === 'string') {
          momPostCounts.set(p.author_id, (momPostCounts.get(p.author_id) ?? 0) + 1);
        }
      }

      const otherMoms = isMotherOrAdmin
        ? (otherMomsRes.data ?? [])
            .filter((m: any) => m.id !== authUser.id && m.id !== authUser.memberId)
            .map((m: any) => ({
              id: m.id,
              name: m.name,
              handle: m.handle,
              avatarKey: ALLOWED_AVATAR_KEYS.has(m.avatar_key) ? m.avatar_key : 'thiri',
              availability: ALLOWED_AVAILABILITY.has(m.availability) ? m.availability : 'available',
              postsCount: momPostCounts.get(m.id) ?? 0,
            }))
        : [];

      return res.json({
        configured: true,
        schemaReady: true,
        data: {
          members: (membersRes.data ?? []).map((m: any) => ({
            id: m.id,
            householdId: m.household_id ?? authUser.householdId,
            authUserId: m.auth_user_id ?? undefined,
            loginId: m.login_id ?? undefined,
            systemRole: (m.system_role as UserRole) || 'member',
            name: m.name,
            roleLabel: m.role_label,
            occupationRole: m.occupation_role || 'other',
            availableSlots: Array.isArray(m.available_slots) ? m.available_slots : [],
            handle: m.handle,
            avatarKey: m.avatar_key,
            availability: m.availability,
            availabilityLabel: m.availability_label,
            weeklyHours: Number(m.weekly_hours),
            isRestDay: Boolean(m.is_rest_day),
          })),
          otherMoms,
          posts: (postsRes.data ?? []).map((p: any) => {
            const createdMs = p.created_at ? new Date(p.created_at).getTime() : Date.now();
            const computedMinutes = Number.isNaN(createdMs)
              ? Number(p.minutes_ago) || 0
              : Math.max(0, Math.floor((Date.now() - createdMs) / 60000));
            const likedByList = Array.isArray(p.liked_by) ? p.liked_by : null;
            const savedByList = Array.isArray(p.saved_by) ? p.saved_by : null;
            return {
              id: p.id,
              authorId: p.author_id,
              authorName: p.author_name,
              authorHandle: p.author_handle,
              avatarKey: p.avatar_key,
              isAnonymous: Boolean(p.is_anonymous),
              timeLabel: p.time_label,
              createdAt: p.created_at ?? undefined,
              minutesAgo: computedMinutes,
              category: p.category,
              categoryLabel: p.category_label,
              title: p.title,
              body: p.body,
              image: p.image ?? undefined,
              imageAlt: p.image_alt ?? undefined,
              tags: p.tags ?? [],
              likes: likedByList ? likedByList.length : p.likes,
              likedByMe: likedByList
                ? likedByList.includes(authUser.id)
                : Boolean(p.liked_by_me),
              savedByMe: savedByList
                ? savedByList.includes(authUser.id)
                : Boolean(p.saved_by_me),
              poll: normalizePollForClient(p.poll, authUser.id),
              comments: (commentsByPost.get(p.id) ?? []).map((c: any) => ({
                id: c.id,
                authorId: c.author_id,
                authorName: c.author_name,
                avatarKey: c.avatar_key,
                timeLabel: c.time_label,
                createdAt: c.created_at ?? undefined,
                text: c.text,
              })),
            };
          }),
          tasks: (tasksRes.data ?? []).map((t: any) => ({
            id: t.id,
            householdId: t.household_id ?? undefined,
            title: t.title,
            category: t.category,
            priority: t.priority,
            status: t.status,
            timeLabel: t.time_label,
            durationMinutes: t.duration_minutes,
            assigneeId: t.assignee_id,
            dayOfWeek: t.day_of_week,
            isOverdue: Boolean(t.is_overdue),
            completedById: t.completed_by_id ?? undefined,
            completedByName: t.completed_by_name ?? undefined,
            completedAt: t.completed_at ?? undefined,
          })),
          history: (historyRes.data ?? []).map((h: any) => ({
            id: h.id,
            householdId: h.household_id ?? undefined,
            actorId: h.actor_id,
            actorName: h.actor_name,
            actionType: h.action_type,
            summary: h.summary,
            targetTitle: h.target_title ?? undefined,
            createdAt: h.created_at,
          })),
          financeEntries: (financeRes.data ?? []).map((f: any) => ({
            id: f.id,
            householdId: f.household_id ?? undefined,
            title: f.title,
            category: f.category,
            type: f.type,
            amountMmk: f.amount_mmk,
            entryDate: f.entry_date
              ? String(f.entry_date).slice(0, 10)
              : f.created_at
              ? String(f.created_at).slice(0, 10)
              : new Date().toISOString().slice(0, 10),
            dateLabel: f.date_label,
            note: f.note || undefined,
            image: f.image || undefined,
          })),
          budgetPlan:
            !budgetRes.error && budgetRes.data
              ? {
                  monthlyBudgetMmk: Number(budgetRes.data.monthly_budget_mmk) || 0,
                  priorities: budgetRes.data.priorities || {
                    Food: 'high',
                    Utilities: 'high',
                    Education: 'high',
                    Household: 'medium',
                    Savings: 'medium',
                  },
                }
              : undefined,
          notifications: filteredNotifications.map((n: any) => ({
            id: n.id,
            householdId: n.household_id ?? undefined,
            title: n.title,
            body: n.body,
            timeLabel: n.time_label,
            createdAt: n.created_at ?? undefined,
            read: Boolean(n.read),
            targetView:
              n.target_view === 'smart'
                ? 'household'
                : ALLOWED_NOTIF_VIEWS.has(n.target_view)
                ? n.target_view
                : 'household',
          })),
        },
      });
    } catch (err) {
      console.error('Supabase bootstrap error:', err);
      return res.status(500).json({
        configured: true,
        schemaReady: false,
        error: 'Unable to load records from Supabase. Verify that supabase/schema.sql has been executed.',
      });
    }
  });

  // Family Members (Create & Credentials Generation: Mother & Admin only)
  app.post('/api/members', requireRoles('admin', 'mother'), async (req, res) => {
    if (!supabase) return res.status(503).json({ error: 'Database not configured.' });
    const authUser = res.locals.authUser as AuthUser;
    const {
      id,
      name,
      roleLabel,
      occupationRole,
      availableSlots,
      handle,
      avatarKey,
      loginId: rawLoginId,
      password: rawPassword,
    } = req.body ?? {};

    const cleanSlots = sanitizeTimeSlots(availableSlots);
    if (
      !isValidId(id) ||
      typeof name !== 'string' ||
      !name.trim() ||
      name.length > 100 ||
      !cleanSlots ||
      cleanSlots.length === 0
    ) {
      return res.status(400).json({
        error: 'Please enter name and at least one valid available time slot (From < To).',
      });
    }

    const cleanName = name.trim();
    const cleanRoleLabel =
      typeof roleLabel === 'string' && roleLabel.trim()
        ? roleLabel.trim().slice(0, 60)
        : 'Member';
    const cleanOccupation =
      typeof occupationRole === 'string' && occupationRole.trim()
        ? occupationRole.trim().slice(0, 60)
        : 'other';
    const safeAvatar = ALLOWED_AVATAR_KEYS.has(avatarKey) ? avatarKey : 'koaung';
    const safeHandle =
      typeof handle === 'string' && handle.trim()
        ? handle.trim().slice(0, 60)
        : `@${cleanName.toLowerCase().replace(/[^a-z0-9_]/g, '') || 'family'}`;

    const requestedLoginId =
      typeof rawLoginId === 'string' && rawLoginId.trim() ? rawLoginId.trim().toLowerCase() : '';
    if (requestedLoginId && !/^[a-z0-9._-]{3,40}$/.test(requestedLoginId)) {
      return res.status(400).json({
        error: 'Login ID must be 3–40 characters using letters, numbers, dots, underscores, or hyphens.',
      });
    }
    const finalLoginId = requestedLoginId || generateLoginId(cleanName);

    const requestedPassword = typeof rawPassword === 'string' ? rawPassword.trim() : '';
    if (requestedPassword && (requestedPassword.length < 6 || requestedPassword.length > 64)) {
      return res.status(400).json({ error: 'Password must be 6–64 characters.' });
    }
    const finalPassword = requestedPassword || generateMemberPassword();

    const hasServiceRole = Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY?.trim());
    if (!hasServiceRole) {
      return res.status(503).json({
        error: 'SUPABASE_SERVICE_ROLE_KEY is required on the server to generate family member accounts.',
      });
    }

    try {
      let finalLoginId = requestedLoginId;
      if (finalLoginId) {
        const { data: existingLogin } = await supabase
          .from('family_members')
          .select('id')
          .ilike('login_id', finalLoginId)
          .maybeSingle();
        if (existingLogin) {
          return res.status(409).json({
            error: 'This Login ID is already in use. Choose another Login ID or leave blank to auto-generate.',
          });
        }
      } else {
        for (let attempt = 0; attempt < 5; attempt++) {
          const candidate = generateLoginId(cleanName);
          const { data: existingLogin } = await supabase
            .from('family_members')
            .select('id')
            .ilike('login_id', candidate)
            .maybeSingle();
          if (!existingLogin) {
            finalLoginId = candidate;
            break;
          }
        }
        if (!finalLoginId) {
          finalLoginId = `${generateLoginId(cleanName)}${randomInt(10, 99)}`;
        }
      }

      const authEmail = `mem_${finalLoginId}@${MEMBER_EMAIL_DOMAIN}`;
      const { data: createdAuth, error: authErr } = await supabase.auth.admin.createUser({
        email: authEmail,
        password: finalPassword,
        email_confirm: true,
        user_metadata: {
          role: 'member',
          householdId: authUser.householdId,
          memberId: id,
          loginId: finalLoginId,
          name: cleanName,
          roleLabel: cleanRoleLabel,
          occupationRole: cleanOccupation,
          avatarKey: safeAvatar,
          handle: safeHandle,
        },
      });

      if (authErr || !createdAuth.user) {
        const isDuplicate = authErr?.message?.toLowerCase().includes('already');
        return res.status(isDuplicate ? 409 : 400).json({
          error: isDuplicate
            ? 'This Login ID is already in use. Choose another Login ID or leave blank to auto-generate.'
            : authErr?.message || 'Could not generate login credentials for member.',
        });
      }

      const initialAvailability = cleanOccupation === 'rest' ? 'rest' : 'available';
      const initialLabel = cleanOccupation === 'rest' ? 'Taking Rest' : 'Available now';

      const { error: insertErr } = await supabase.from('family_members').insert({
        id,
        household_id: authUser.householdId,
        auth_user_id: createdAuth.user.id,
        login_id: finalLoginId,
        system_role: 'member',
        name: cleanName,
        role_label: cleanRoleLabel,
        occupation_role: cleanOccupation,
        available_slots: cleanSlots,
        handle: safeHandle,
        avatar_key: safeAvatar,
        availability: initialAvailability,
        availability_label: initialLabel,
        weekly_hours: 0,
        is_rest_day: initialAvailability === 'rest',
      });

      if (insertErr) {
        console.error('Insert family_members error:', insertErr);
        await supabase.auth.admin.deleteUser(createdAuth.user.id).catch(() => {});
        const code = insertErr.code || '';
        const msg = insertErr.message || 'Database insert failed.';
        if (code === '23505') {
          return res.status(409).json({
            error: 'This member or Login ID already exists. Please use a different Login ID.',
          });
        }
        if (code === '42703' || code === 'PGRST204') {
          return res.status(500).json({
            error: `Database schema needs updating (${msg}). Please run supabase/schema.sql in Supabase SQL Editor.`,
          });
        }
        if (code === '23514' || code === '22P02' || code === '23502') {
          return res.status(400).json({
            error: `Invalid family member data: ${msg}`,
          });
        }
        return res.status(500).json({
          error: `Failed to create family member: ${msg}`,
        });
      }

      await recordFamilyHistory(supabase, {
        householdId: authUser.householdId,
        actorId: authUser.memberId || authUser.id,
        actorName: authUser.name,
        actionType: 'member_added',
        summary: `${authUser.name} added ${cleanName} (ID: ${finalLoginId})`,
        targetTitle: cleanName,
      });

      return res.status(201).json({
        ok: true,
        authUserId: createdAuth.user.id,
        credentials: {
          memberId: id,
          name: cleanName,
          loginId: finalLoginId,
          password: finalPassword,
        },
      });
    } catch (err) {
      console.error('Create member error:', err);
      const { message: errMsg } = extractErrorDetails(err);
      return res.status(500).json({
        error: errMsg ? `Failed to create family member: ${errMsg}` : 'Failed to create family member.',
      });
    }
  });

  // Generate or Reset Login ID & Password for an existing member (Mother & Admin only)
  app.post('/api/members/:id/credentials', requireRoles('admin', 'mother'), async (req, res) => {
    if (!supabase) return res.status(503).json({ error: 'Database not configured.' });
    const authUser = res.locals.authUser as AuthUser;
    const { id } = req.params;
    if (!isValidId(id)) return res.status(400).json({ error: 'Invalid member id.' });

    if (!process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()) {
      return res.status(503).json({
        error: 'SUPABASE_SERVICE_ROLE_KEY is required on the server to manage member logins.',
      });
    }

    const { password: rawPassword } = req.body ?? {};
    const customPassword = typeof rawPassword === 'string' && rawPassword.trim() ? rawPassword.trim() : '';
    if (customPassword && (customPassword.length < 6 || customPassword.length > 64)) {
      return res.status(400).json({ error: 'Password must be 6–64 characters.' });
    }
    const nextPassword = customPassword || generateMemberPassword();

    try {
      const { data: member, error: fetchErr } = await supabase
        .from('family_members')
        .select('*')
        .eq('id', id)
        .maybeSingle();

      if (fetchErr || !member) {
        return res.status(404).json({ error: 'Family member not found.' });
      }
      if (authUser.role !== 'admin' && member.household_id !== authUser.householdId) {
        return res.status(403).json({ error: 'Access denied for this family member.' });
      }
      if (member.system_role === 'admin' || member.system_role === 'mother') {
        return res.status(400).json({ error: 'Mother/Admin accounts manage their own login.' });
      }

      const loginId = member.login_id || generateLoginId(member.name);
      const authEmail = `mem_${loginId}@${MEMBER_EMAIL_DOMAIN}`;
      let authUserId = member.auth_user_id as string | null;

      if (authUserId) {
        const { error: updErr } = await supabase.auth.admin.updateUserById(authUserId, {
          password: nextPassword,
          email_confirm: true,
        });
        if (updErr) throw updErr;
      } else {
        const { data: created, error: createErr } = await supabase.auth.admin.createUser({
          email: authEmail,
          password: nextPassword,
          email_confirm: true,
          user_metadata: {
            role: 'member',
            householdId: member.household_id || authUser.householdId,
            memberId: member.id,
            loginId,
            name: member.name,
            roleLabel: member.role_label,
            occupationRole: member.occupation_role || 'other',
            avatarKey: member.avatar_key,
            handle: member.handle,
          },
        });
        if (createErr || !created.user) throw createErr || new Error('Failed to create login');
        authUserId = created.user.id;
      }

      await supabase
        .from('family_members')
        .update({ login_id: loginId, auth_user_id: authUserId })
        .eq('id', id);

      return res.json({
        ok: true,
        credentials: {
          memberId: member.id,
          name: member.name,
          loginId,
          password: nextPassword,
        },
      });
    } catch (err) {
      console.error('Reset member credentials error:', err);
      return res.status(500).json({ error: 'Failed to update member credentials.' });
    }
  });

  app.patch('/api/members/:id', async (req, res) => {
    if (!supabase) return res.status(503).json({ error: 'Database not configured.' });
    const authUser = res.locals.authUser as AuthUser;
    const { id } = req.params;
    const { availability, availabilityLabel, weeklyHours, isRestDay, occupationRole, availableSlots } =
      req.body ?? {};
    if (!isValidId(id)) return res.status(400).json({ error: 'Invalid member id.' });

    try {
      const { data: existing, error: fetchErr } = await supabase
        .from('family_members')
        .select('*')
        .eq('id', id)
        .maybeSingle();

      if (fetchErr || !existing) {
        return res.status(404).json({ error: 'Family member not found.' });
      }
      if (authUser.role !== 'admin' && existing.household_id !== authUser.householdId) {
        return res.status(403).json({ error: 'Access denied.' });
      }
      if (
        authUser.role === 'member' &&
        existing.id !== authUser.memberId &&
        existing.auth_user_id !== authUser.id
      ) {
        return res.status(403).json({ error: 'Members can only update their own status and schedule.' });
      }

      const updates: Record<string, unknown> = {};
      if (availability !== undefined) {
        if (!ALLOWED_AVAILABILITY.has(availability)) {
          return res.status(400).json({ error: 'Invalid availability status.' });
        }
        updates.availability = availability;
      }
      if (typeof availabilityLabel === 'string') {
        updates.availability_label = availabilityLabel.slice(0, 80);
      }
      if (typeof weeklyHours === 'number' && Number.isFinite(weeklyHours) && weeklyHours >= 0) {
        updates.weekly_hours = Number(weeklyHours.toFixed(1));
      }
      if (typeof isRestDay === 'boolean') {
        updates.is_rest_day = isRestDay;
      }
      if (typeof occupationRole === 'string' && occupationRole.trim()) {
        updates.occupation_role = occupationRole.trim().slice(0, 60);
      }
      if (availableSlots !== undefined) {
        const cleanSlots = sanitizeTimeSlots(availableSlots);
        if (!cleanSlots) {
          return res.status(400).json({ error: 'Invalid available time slots.' });
        }
        updates.available_slots = cleanSlots;
      }

      const { error } = await supabase.from('family_members').update(updates).eq('id', id);
      if (error) throw error;

      if (availability !== undefined && availability !== existing.availability) {
        await recordFamilyHistory(supabase, {
          householdId: existing.household_id || authUser.householdId,
          actorId: existing.id,
          actorName: existing.name,
          actionType: 'availability_updated',
          summary: `${existing.name} updated status to ${availabilityLabel || availability}`,
          targetTitle: existing.name,
        });
      }

      return res.json({ ok: true });
    } catch (err) {
      console.error('Update member error:', err);
      return res.status(500).json({ error: 'Failed to update member.' });
    }
  });

  app.delete('/api/members/:id', requireRoles('admin', 'mother'), async (req, res) => {
    if (!supabase) return res.status(503).json({ error: 'Database not configured.' });
    const authUser = res.locals.authUser as AuthUser;
    const { id } = req.params;
    if (!isValidId(id)) return res.status(400).json({ error: 'Invalid member id.' });

    try {
      const { data: existing } = await supabase
        .from('family_members')
        .select('*')
        .eq('id', id)
        .maybeSingle();

      if (!existing) return res.status(404).json({ error: 'Member not found.' });
      if (authUser.role !== 'admin' && existing.household_id !== authUser.householdId) {
        return res.status(403).json({ error: 'Access denied.' });
      }
      if (existing.system_role === 'mother' || existing.id === authUser.id) {
        return res.status(400).json({ error: 'Cannot delete the primary Mother account.' });
      }

      if (existing.auth_user_id && process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()) {
        await supabase.auth.admin.deleteUser(existing.auth_user_id).catch(() => {});
      }

      const { error } = await supabase.from('family_members').delete().eq('id', id);
      if (error) throw error;
      return res.json({ ok: true });
    } catch (err) {
      console.error('Delete member error:', err);
      return res.status(500).json({ error: 'Failed to remove member.' });
    }
  });

  // Forum Posts & Comments (Mother & Admin only — enforced via app.use('/api/posts', requireRoles))
  app.post('/api/posts', async (req, res) => {
    if (!supabase) return res.status(503).json({ error: 'Database not configured.' });
    const { id, authorId, authorName, authorHandle, avatarKey, isAnonymous, category, title, body, image, tags, poll } =
      req.body ?? {};

    if (
      !isValidId(id) ||
      !isValidId(authorId) ||
      typeof title !== 'string' ||
      !title.trim() ||
      title.length > 200 ||
      typeof body !== 'string' ||
      !body.trim() ||
      body.length > 4000 ||
      !ALLOWED_FORUM_CATEGORIES.has(category)
    ) {
      return res.status(400).json({ error: 'Invalid post payload.' });
    }

    const sanitizedTags = Array.isArray(tags)
      ? tags
          .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
          .map((t) => (t.trim().startsWith('#') ? t.trim() : `#${t.trim()}`).slice(0, 40))
          .slice(0, 8)
      : [];

    let sanitizedPoll: {
      totalVotes: number;
      votesByUser: Record<string, string>;
      options: { id: string; label: string; votes: number }[];
    } | null = null;
    if (poll && typeof poll === 'object' && Array.isArray((poll as { options?: unknown }).options)) {
      const cleanOpts = (poll as { options: unknown[] }).options
        .slice(0, 6)
        .map((o, idx) => {
          const item = (o && typeof o === 'object' ? o : {}) as { id?: unknown; label?: unknown };
          const label = typeof item.label === 'string' ? item.label.trim().slice(0, 120) : '';
          const optId =
            typeof item.id === 'string' && item.id.trim()
              ? item.id.trim().slice(0, 60)
              : `opt-${Date.now()}-${idx}`;
          return label ? { id: optId, label, votes: 0 } : null;
        })
        .filter((x): x is { id: string; label: string; votes: number } => Boolean(x));

      if (cleanOpts.length >= 2) {
        sanitizedPoll = {
          totalVotes: 0,
          votesByUser: {},
          options: cleanOpts,
        };
      }
    }

    try {
      const safeImage = sanitizeImageUrl(image);
      const { data: insertedRow, error } = await supabase
        .from('forum_posts')
        .insert({
          id,
          author_id: authorId,
          author_name: typeof authorName === 'string' ? authorName.slice(0, 100) : 'Mother',
          author_handle: typeof authorHandle === 'string' ? authorHandle.slice(0, 100) : '@mother',
          avatar_key: ALLOWED_AVATAR_KEYS.has(avatarKey) ? avatarKey : 'thiri',
          is_anonymous: Boolean(isAnonymous),
          time_label: 'ယခုလေးတင်',
          minutes_ago: 0,
          category,
          category_label: CATEGORY_LABELS[category],
          title: title.trim(),
          body: body.trim(),
          image: safeImage,
          image_alt: safeImage ? title.trim() : null,
          tags: sanitizedTags,
          likes: 0,
          liked_by_me: false,
          saved_by_me: false,
          poll: sanitizedPoll,
        })
        .select('created_at')
        .maybeSingle();
      if (error) throw error;
      return res.status(201).json({
        ok: true,
        createdAt: insertedRow?.created_at ?? new Date().toISOString(),
      });
    } catch (err) {
      console.error('Create post error:', err);
      return res.status(500).json({ error: 'Failed to save post.' });
    }
  });

  app.patch('/api/posts/:id/like', async (req, res) => {
    if (!supabase) return res.status(503).json({ error: 'Database not configured.' });
    const authUser = res.locals.authUser as AuthUser;
    const { id } = req.params;
    const { likes, likedByMe } = req.body ?? {};
    if (!isValidId(id) || typeof likes !== 'number' || typeof likedByMe !== 'boolean') {
      return res.status(400).json({ error: 'Invalid like payload.' });
    }
    try {
      const { data: existing } = await supabase
        .from('forum_posts')
        .select('id, likes, liked_by')
        .eq('id', id)
        .maybeSingle();

      if (existing && Array.isArray(existing.liked_by)) {
        const nextSet = new Set<string>(existing.liked_by as string[]);
        if (likedByMe) nextSet.add(authUser.id);
        else nextSet.delete(authUser.id);
        const nextList = [...nextSet];
        const { error } = await supabase
          .from('forum_posts')
          .update({ likes: nextList.length, liked_by: nextList })
          .eq('id', id);
        if (!error) return res.json({ ok: true });
      }

      const { error } = await supabase
        .from('forum_posts')
        .update({ likes: Math.max(0, Math.floor(likes)), liked_by_me: likedByMe })
        .eq('id', id);
      if (error) throw error;
      return res.json({ ok: true });
    } catch (err) {
      console.error('Like post error:', err);
      return res.status(500).json({ error: 'Failed to update reaction.' });
    }
  });

  app.patch('/api/posts/:id/save', async (req, res) => {
    if (!supabase) return res.status(503).json({ error: 'Database not configured.' });
    const authUser = res.locals.authUser as AuthUser;
    const { id } = req.params;
    const { savedByMe } = req.body ?? {};
    if (!isValidId(id) || typeof savedByMe !== 'boolean') {
      return res.status(400).json({ error: 'Invalid save payload.' });
    }
    try {
      const { data: existing } = await supabase
        .from('forum_posts')
        .select('id, saved_by')
        .eq('id', id)
        .maybeSingle();

      if (existing && Array.isArray(existing.saved_by)) {
        const nextSet = new Set<string>(existing.saved_by as string[]);
        if (savedByMe) nextSet.add(authUser.id);
        else nextSet.delete(authUser.id);
        const { error } = await supabase
          .from('forum_posts')
          .update({ saved_by: [...nextSet] })
          .eq('id', id);
        if (!error) return res.json({ ok: true });
      }

      const { error } = await supabase
        .from('forum_posts')
        .update({ saved_by_me: savedByMe })
        .eq('id', id);
      if (error) throw error;
      return res.json({ ok: true });
    } catch (err) {
      console.error('Save post error:', err);
      return res.status(500).json({ error: 'Failed to update saved state.' });
    }
  });

  app.patch('/api/posts/:id/poll', async (req, res) => {
    if (!supabase) return res.status(503).json({ error: 'Database not configured.' });
    const authUser = res.locals.authUser as AuthUser;
    const { id } = req.params;
    const { optionId, poll: fallbackPoll } = req.body ?? {};
    const targetOptionId =
      typeof optionId === 'string' && optionId.trim()
        ? optionId.trim()
        : typeof fallbackPoll?.votedOptionId === 'string'
        ? fallbackPoll.votedOptionId.trim()
        : '';

    if (!isValidId(id) || !targetOptionId) {
      return res.status(400).json({ error: 'Invalid poll option.' });
    }

    try {
      const { data: existing, error: fetchErr } = await supabase
        .from('forum_posts')
        .select('id, poll')
        .eq('id', id)
        .maybeSingle();

      if (fetchErr) throw fetchErr;
      if (!existing || !existing.poll || !Array.isArray(existing.poll.options)) {
        return res.status(404).json({ error: 'Poll not found on this post.' });
      }

      const rawPoll = existing.poll as {
        options: { id?: unknown; label?: unknown; votes?: unknown }[];
        votesByUser?: Record<string, string>;
      };
      const votesByUser: Record<string, string> =
        rawPoll.votesByUser && typeof rawPoll.votesByUser === 'object' && !Array.isArray(rawPoll.votesByUser)
          ? { ...rawPoll.votesByUser }
          : {};

      const options = rawPoll.options.map((o, idx) => ({
        id: typeof o?.id === 'string' && o.id.trim() ? o.id.trim() : `opt-${idx + 1}`,
        label: typeof o?.label === 'string' ? o.label : String(o?.label ?? ''),
        votes: Math.max(0, Math.floor(Number(o?.votes) || 0)),
      }));

      if (!options.some((o) => o.id === targetOptionId)) {
        return res.status(400).json({ error: 'Selected poll option does not exist.' });
      }

      const prevOptionId = votesByUser[authUser.id];
      if (prevOptionId === targetOptionId) {
        return res.json({
          ok: true,
          poll: normalizePollForClient({ options, votesByUser }, authUser.id),
        });
      }

      const updatedOptions = options.map((o) => {
        if (o.id === targetOptionId) return { ...o, votes: o.votes + 1 };
        if (prevOptionId && o.id === prevOptionId) return { ...o, votes: Math.max(0, o.votes - 1) };
        return o;
      });
      votesByUser[authUser.id] = targetOptionId;
      const totalVotes = updatedOptions.reduce((sum, o) => sum + o.votes, 0);

      const storedPoll = {
        options: updatedOptions,
        totalVotes,
        votesByUser,
      };

      const { error: updateErr } = await supabase
        .from('forum_posts')
        .update({ poll: storedPoll })
        .eq('id', id);
      if (updateErr) throw updateErr;

      return res.json({
        ok: true,
        poll: normalizePollForClient(storedPoll, authUser.id),
      });
    } catch (err) {
      console.error('Vote poll error:', err);
      const { message } = extractErrorDetails(err);
      return res.status(500).json({ error: message ? `Failed to record vote: ${message}` : 'Failed to record vote.' });
    }
  });

  app.post('/api/posts/:id/comments', async (req, res) => {
    if (!supabase) return res.status(503).json({ error: 'Database not configured.' });
    const { id: postId } = req.params;
    const { id, authorId, authorName, avatarKey, text } = req.body ?? {};
    if (
      !isValidId(postId) ||
      !isValidId(id) ||
      !isValidId(authorId) ||
      typeof text !== 'string' ||
      !text.trim() ||
      text.length > 1500
    ) {
      return res.status(400).json({ error: 'Invalid comment payload.' });
    }
    try {
      const { data: insertedComment, error } = await supabase
        .from('forum_comments')
        .insert({
          id,
          post_id: postId,
          author_id: authorId,
          author_name: typeof authorName === 'string' ? authorName.slice(0, 100) : 'Mother',
          avatar_key: ALLOWED_AVATAR_KEYS.has(avatarKey) ? avatarKey : 'thiri',
          time_label: 'ယခုလေးတင်',
          text: text.trim(),
        })
        .select('created_at')
        .maybeSingle();
      if (error) throw error;
      return res.status(201).json({
        ok: true,
        createdAt: insertedComment?.created_at ?? new Date().toISOString(),
      });
    } catch (err) {
      console.error('Create comment error:', err);
      return res.status(500).json({ error: 'Failed to add comment.' });
    }
  });

  app.delete('/api/posts/:id', async (req, res) => {
    if (!supabase) return res.status(503).json({ error: 'Database not configured.' });
    const authUser = res.locals.authUser as AuthUser;
    const { id } = req.params;
    if (!isValidId(id)) return res.status(400).json({ error: 'Invalid post id.' });
    try {
      const { data: existing } = await supabase
        .from('forum_posts')
        .select('id, author_id')
        .eq('id', id)
        .maybeSingle();

      if (!existing) return res.status(404).json({ error: 'Post not found.' });
      if (
        authUser.role !== 'admin' &&
        existing.author_id !== authUser.id &&
        existing.author_id !== authUser.memberId
      ) {
        return res.status(403).json({ error: 'You can only delete your own posts.' });
      }

      const { error } = await supabase.from('forum_posts').delete().eq('id', id);
      if (error) throw error;
      return res.json({ ok: true });
    } catch (err) {
      console.error('Delete post error:', err);
      return res.status(500).json({ error: 'Failed to delete post.' });
    }
  });

  // Household Tasks (All Authenticated Family Roles)
  app.post('/api/tasks', async (req, res) => {
    if (!supabase) return res.status(503).json({ error: 'Database not configured.' });
    const authUser = res.locals.authUser as AuthUser;
    const { id, title, category, priority, status, timeLabel, durationMinutes, assigneeId, dayOfWeek } =
      req.body ?? {};
    if (
      !isValidId(id) ||
      typeof title !== 'string' ||
      !title.trim() ||
      title.length > 200 ||
      !ALLOWED_TASK_CATEGORIES.has(category) ||
      !ALLOWED_TASK_PRIORITIES.has(priority) ||
      !ALLOWED_TASK_STATUSES.has(status) ||
      !isValidId(assigneeId)
    ) {
      return res.status(400).json({ error: 'Invalid task payload.' });
    }
    try {
      const { data: assigneeRow } = await supabase
        .from('family_members')
        .select('name, household_id')
        .eq('id', assigneeId)
        .maybeSingle();

      if (!assigneeRow || assigneeRow.household_id !== authUser.householdId) {
        return res.status(403).json({ error: 'Tasks can only be assigned to members of your own family.' });
      }

      const { error } = await supabase.from('household_tasks').insert({
        id,
        household_id: authUser.householdId,
        title: title.trim(),
        category,
        priority,
        status,
        time_label: typeof timeLabel === 'string' ? timeLabel.slice(0, 60) : 'ဒီနေ့',
        duration_minutes: Math.max(5, Math.min(300, Number(durationMinutes) || 20)),
        assignee_id: assigneeId,
        day_of_week: ALLOWED_DAYS.has(dayOfWeek) ? dayOfWeek : 'Mon',
        is_overdue: false,
      });
      if (error) throw error;

      await recordFamilyHistory(supabase, {
        householdId: authUser.householdId,
        actorId: authUser.memberId || authUser.id,
        actorName: authUser.name,
        actionType: 'task_created',
        summary: `${authUser.name} assigned "${title.trim()}" to ${assigneeRow.name || 'family member'}`,
        targetTitle: title.trim(),
      });

      return res.status(201).json({ ok: true });
    } catch (err) {
      console.error('Create task error:', err);
      return res.status(500).json({ error: 'Failed to create task.' });
    }
  });

  app.patch('/api/tasks/:id', async (req, res) => {
    if (!supabase) return res.status(503).json({ error: 'Database not configured.' });
    const authUser = res.locals.authUser as AuthUser;
    const { id } = req.params;
    const { status } = req.body ?? {};
    if (!isValidId(id) || !ALLOWED_TASK_STATUSES.has(status)) {
      return res.status(400).json({ error: 'Invalid task status.' });
    }
    try {
      const { data: existing } = await supabase
        .from('household_tasks')
        .select('*')
        .eq('id', id)
        .maybeSingle();

      if (!existing) return res.status(404).json({ error: 'Task not found.' });
      if (existing.household_id !== authUser.householdId) {
        return res.status(403).json({ error: 'Access denied.' });
      }

      const updateFields: Record<string, unknown> = { status };
      if (status === 'completed') {
        updateFields.is_overdue = false;
        updateFields.completed_by_id = authUser.memberId || authUser.id;
        updateFields.completed_by_name = authUser.name;
        updateFields.completed_at = new Date().toISOString();
      } else if (status === 'pending') {
        updateFields.completed_by_id = null;
        updateFields.completed_by_name = null;
        updateFields.completed_at = null;
      }

      const { error } = await supabase.from('household_tasks').update(updateFields).eq('id', id);
      if (error) throw error;

      const actionType =
        status === 'completed'
          ? 'task_completed'
          : status === 'in-progress'
          ? 'task_started'
          : 'task_reopened';
      const verb =
        status === 'completed' ? 'completed' : status === 'in-progress' ? 'started' : 'reopened';

      await recordFamilyHistory(supabase, {
        householdId: existing.household_id || authUser.householdId,
        actorId: authUser.memberId || authUser.id,
        actorName: authUser.name,
        actionType,
        summary: `${authUser.name} ${verb} "${existing.title}"`,
        targetTitle: existing.title,
      });

      return res.json({ ok: true });
    } catch (err) {
      console.error('Update task error:', err);
      return res.status(500).json({ error: 'Failed to update task.' });
    }
  });

  app.delete('/api/tasks/:id', async (req, res) => {
    if (!supabase) return res.status(503).json({ error: 'Database not configured.' });
    const authUser = res.locals.authUser as AuthUser;
    const { id } = req.params;
    if (!isValidId(id)) return res.status(400).json({ error: 'Invalid task id.' });
    try {
      const { data: existing } = await supabase
        .from('household_tasks')
        .select('*')
        .eq('id', id)
        .maybeSingle();

      if (!existing) return res.status(404).json({ error: 'Task not found.' });
      if (existing.household_id !== authUser.householdId) {
        return res.status(403).json({ error: 'Access denied.' });
      }

      const { error } = await supabase.from('household_tasks').delete().eq('id', id);
      if (error) throw error;

      await recordFamilyHistory(supabase, {
        householdId: existing.household_id || authUser.householdId,
        actorId: authUser.memberId || authUser.id,
        actorName: authUser.name,
        actionType: 'task_deleted',
        summary: `${authUser.name} removed task "${existing.title}"`,
        targetTitle: existing.title,
      });

      return res.json({ ok: true });
    } catch (err) {
      console.error('Delete task error:', err);
      return res.status(500).json({ error: 'Failed to delete task.' });
    }
  });

  // Family History Feed (Strictly scoped to caller's household)
  app.get('/api/history', async (_req, res) => {
    if (!supabase) return res.status(503).json({ error: 'Database not configured.' });
    const authUser = res.locals.authUser as AuthUser;
    try {
      const { data, error } = await supabase
        .from('family_history')
        .select('*')
        .eq('household_id', authUser.householdId)
        .order('created_at', { ascending: false })
        .limit(200);
      if (error) throw error;
      return res.json({
        history: (data ?? []).map((h: any) => ({
          id: h.id,
          householdId: h.household_id ?? undefined,
          actorId: h.actor_id,
          actorName: h.actor_name,
          actionType: h.action_type,
          summary: h.summary,
          targetTitle: h.target_title ?? undefined,
          createdAt: h.created_at,
        })),
      });
    } catch (err) {
      console.error('History fetch error:', err);
      return res.status(500).json({ error: 'Failed to load family history.' });
    }
  });

  // Finance (Mother & Admin only — enforced via app.use('/api/finance', requireRoles))
  app.post('/api/finance', async (req, res) => {
    if (!supabase) return res.status(503).json({ error: 'Database not configured.' });
    const authUser = res.locals.authUser as AuthUser;
    const { id, title, category, type, amountMmk, entryDate, dateLabel, note, image } = req.body ?? {};
    if (
      !isValidId(id) ||
      typeof title !== 'string' ||
      !title.trim() ||
      title.length > 200 ||
      !ALLOWED_FINANCE_CATEGORIES.has(category) ||
      (type !== 'expense' && type !== 'income') ||
      typeof amountMmk !== 'number' ||
      !Number.isFinite(amountMmk) ||
      amountMmk <= 0
    ) {
      return res.status(400).json({ error: 'Invalid finance entry payload.' });
    }

    const cleanDate = isValidDateString(entryDate)
      ? entryDate.trim()
      : new Date().toISOString().slice(0, 10);
    const cleanNote = typeof note === 'string' ? note.trim().slice(0, 1000) : '';
    const safeImage = image ? sanitizeFinanceImage(image) : null;
    if (image && !safeImage) {
      return res.status(400).json({
        error: 'Image must be a PNG/JPEG/WEBP file under 1.5MB or an https:// URL.',
      });
    }

    try {
      const { error } = await supabase.from('finance_entries').insert({
        id,
        household_id: authUser.householdId,
        title: title.trim(),
        category,
        type,
        amount_mmk: Math.round(amountMmk),
        entry_date: cleanDate,
        date_label: typeof dateLabel === 'string' ? dateLabel.slice(0, 40) : cleanDate,
        note: cleanNote,
        image: safeImage,
      });
      if (error) throw error;
      return res.status(201).json({ ok: true });
    } catch (err) {
      console.error('Create finance entry error:', err);
      return res.status(500).json({ error: 'Failed to save finance entry.' });
    }
  });

  app.patch('/api/finance/:id', async (req, res) => {
    if (!supabase) return res.status(503).json({ error: 'Database not configured.' });
    const authUser = res.locals.authUser as AuthUser;
    const { id } = req.params;
    if (!isValidId(id)) return res.status(400).json({ error: 'Invalid entry id.' });

    const { title, category, type, amountMmk, entryDate, dateLabel, note, image } = req.body ?? {};
    if (
      typeof title !== 'string' ||
      !title.trim() ||
      title.length > 200 ||
      !ALLOWED_FINANCE_CATEGORIES.has(category) ||
      (type !== 'expense' && type !== 'income') ||
      typeof amountMmk !== 'number' ||
      !Number.isFinite(amountMmk) ||
      amountMmk <= 0
    ) {
      return res.status(400).json({ error: 'Invalid finance entry payload.' });
    }

    const cleanDate = isValidDateString(entryDate)
      ? entryDate.trim()
      : new Date().toISOString().slice(0, 10);
    const cleanNote = typeof note === 'string' ? note.trim().slice(0, 1000) : '';

    let safeImage: string | null = null;
    if (typeof image === 'string' && image.trim()) {
      safeImage = sanitizeFinanceImage(image);
      if (!safeImage) {
        return res.status(400).json({
          error: 'Image must be a PNG/JPEG/WEBP file under 1.5MB or an https:// URL.',
        });
      }
    }

    try {
      const { data: existing } = await supabase
        .from('finance_entries')
        .select('id, household_id')
        .eq('id', id)
        .maybeSingle();
      if (!existing) return res.status(404).json({ error: 'Entry not found.' });
      if (authUser.role !== 'admin' && existing.household_id && existing.household_id !== authUser.householdId) {
        return res.status(403).json({ error: 'Access denied.' });
      }

      const { error } = await supabase
        .from('finance_entries')
        .update({
          title: title.trim(),
          category,
          type,
          amount_mmk: Math.round(amountMmk),
          entry_date: cleanDate,
          date_label: typeof dateLabel === 'string' ? dateLabel.slice(0, 40) : cleanDate,
          note: cleanNote,
          image: safeImage,
        })
        .eq('id', id);
      if (error) throw error;
      return res.json({ ok: true });
    } catch (err) {
      console.error('Update finance entry error:', err);
      return res.status(500).json({ error: 'Failed to update finance entry.' });
    }
  });

  app.delete('/api/finance/:id', async (req, res) => {
    if (!supabase) return res.status(503).json({ error: 'Database not configured.' });
    const authUser = res.locals.authUser as AuthUser;
    const { id } = req.params;
    if (!isValidId(id)) return res.status(400).json({ error: 'Invalid entry id.' });
    try {
      const { data: existing } = await supabase
        .from('finance_entries')
        .select('id, household_id')
        .eq('id', id)
        .maybeSingle();
      if (!existing) return res.status(404).json({ error: 'Entry not found.' });
      if (authUser.role !== 'admin' && existing.household_id && existing.household_id !== authUser.householdId) {
        return res.status(403).json({ error: 'Access denied.' });
      }
      const { error } = await supabase.from('finance_entries').delete().eq('id', id);
      if (error) throw error;
      return res.json({ ok: true });
    } catch (err) {
      console.error('Delete finance entry error:', err);
      return res.status(500).json({ error: 'Failed to delete entry.' });
    }
  });

  app.put('/api/finance/budget', async (req, res) => {
    if (!supabase) return res.status(503).json({ error: 'Database not configured.' });
    const authUser = res.locals.authUser as AuthUser;
    const { monthlyBudgetMmk, priorities } = req.body ?? {};
    const parsedNum = Number(monthlyBudgetMmk);
    if (!Number.isFinite(parsedNum) || parsedNum < 0) {
      return res.status(400).json({ error: 'Please enter a valid monthly budget amount.' });
    }
    const cleanBudget = Math.min(9_000_000_000, Math.round(parsedNum));
    const allowedPrio = new Set(['high', 'medium', 'low']);
    const cleanPriorities: Record<string, string> = {};
    for (const cat of ALLOWED_FINANCE_CATEGORIES) {
      const val = priorities?.[cat];
      cleanPriorities[cat] = allowedPrio.has(val) ? val : 'medium';
    }
    try {
      const { data: existing, error: fetchErr } = await supabase
        .from('finance_budgets')
        .select('household_id')
        .eq('household_id', authUser.householdId)
        .maybeSingle();

      if (fetchErr) throw fetchErr;

      if (existing) {
        const { error: updateErr } = await supabase
          .from('finance_budgets')
          .update({
            monthly_budget_mmk: cleanBudget,
            priorities: cleanPriorities,
          })
          .eq('household_id', authUser.householdId);
        if (updateErr) throw updateErr;
      } else {
        const { error: insertErr } = await supabase.from('finance_budgets').insert({
          household_id: authUser.householdId,
          monthly_budget_mmk: cleanBudget,
          priorities: cleanPriorities,
        });
        if (insertErr) throw insertErr;
      }
      return res.json({ ok: true });
    } catch (err) {
      console.error('Save budget plan error:', err);
      const { code, message } = extractErrorDetails(err);
      if (code === '42P01' || code === 'PGRST205') {
        return res.status(500).json({
          error:
            "Missing table 'finance_budgets'. Please run the SQL changes in Supabase SQL Editor first.",
        });
      }
      if (code === '42703' || code === 'PGRST204') {
        return res.status(500).json({
          error: `Table 'finance_budgets' is missing a column (${message}). Please run the SQL migration.`,
        });
      }
      return res.status(500).json({
        error: message
          ? `Failed to save monthly budget plan: ${message}`
          : 'Failed to save monthly budget plan.',
      });
    }
  });

  // Notifications
  app.post('/api/notifications', async (req, res) => {
    if (!supabase) return res.status(503).json({ error: 'Database not configured.' });
    const authUser = res.locals.authUser as AuthUser;
    const { id, title, body, targetView, timeLabel } = req.body ?? {};
    if (
      !isValidId(id) ||
      typeof title !== 'string' ||
      !title.trim() ||
      typeof body !== 'string' ||
      !body.trim() ||
      !ALLOWED_NOTIF_VIEWS.has(targetView)
    ) {
      return res.status(400).json({ error: 'Invalid notification payload.' });
    }
    try {
      const { error } = await supabase.from('notifications').insert({
        id,
        household_id: authUser.householdId,
        title: title.trim().slice(0, 200),
        body: body.trim().slice(0, 1000),
        time_label: typeof timeLabel === 'string' ? timeLabel.slice(0, 40) : 'ယခုလေးတင်',
        read: false,
        target_view: targetView,
      });
      if (error) throw error;
      return res.status(201).json({ ok: true });
    } catch (err) {
      console.error('Create notification error:', err);
      return res.status(500).json({ error: 'Failed to create notification.' });
    }
  });

  app.patch('/api/notifications/read-all', async (_req, res) => {
    if (!supabase) return res.status(503).json({ error: 'Database not configured.' });
    const authUser = res.locals.authUser as AuthUser;
    try {
      const { error } = await supabase
        .from('notifications')
        .update({ read: true })
        .eq('household_id', authUser.householdId)
        .neq('read', true);
      if (error) throw error;
      return res.json({ ok: true });
    } catch (err) {
      console.error('Mark all notifications error:', err);
      return res.status(500).json({ error: 'Failed to update notifications.' });
    }
  });

  app.patch('/api/notifications/:id', async (req, res) => {
    if (!supabase) return res.status(503).json({ error: 'Database not configured.' });
    const authUser = res.locals.authUser as AuthUser;
    const { id } = req.params;
    if (!isValidId(id)) return res.status(400).json({ error: 'Invalid notification id.' });
    try {
      const { error } = await supabase
        .from('notifications')
        .update({ read: true })
        .eq('id', id)
        .eq('household_id', authUser.householdId);
      if (error) throw error;
      return res.json({ ok: true });
    } catch (err) {
      console.error('Update notification error:', err);
      return res.status(500).json({ error: 'Failed to update notification.' });
    }
  });

  return app;
}
