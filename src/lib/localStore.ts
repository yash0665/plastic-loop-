/**
 * Local store. Used when Supabase environment variables are not set.
 * Data is saved in this browser only (localStorage). It has the same shape as
 * the Postgres schema in supabase/migrations, so the app code does not change.
 *
 * The saved data is read again before every operation, and other tabs are
 * notified through the `storage` event, so two tabs in the same browser stay
 * in step instead of overwriting each other.
 */
import type { Filter, Profile, SelectOptions, Store, Table } from './types';

type Row = Record<string, any>;

interface LocalDB {
  version: number;
  session: string | null;
  // True once the setup account has been created. Only the very first account
  // of a local workspace can be an administrator, and only once.
  bootstrapped?: boolean;
  users: { id: string; email: string; password_hash: string; created_at: string }[];
  tables: Record<Table, Row[]>;
}

const KEY = 'plasticloop.db.v2';
const EMPTY_TABLES: Record<Table, Row[]> = {
  profiles: [],
  reports: [],
  report_images: [],
  recycling_centres: [],
  centre_materials: [],
  collection_assignments: [],
  volunteers: [],
  campaigns: [],
  campaign_registrations: [],
  collections: [],
  point_transactions: [],
  achievements: [],
  user_achievements: [],
  notifications: [],
  audit_logs: [],
};

const ACHIEVEMENTS = [
  { key: 'first_report', title: 'First Step', description: 'Submit your first plastic waste report.', icon: 'sprout', points_required: 0 },
  { key: 'reporter_10', title: 'Loop Reporter', description: 'Get 10 reports approved.', icon: 'file', points_required: 0 },
  { key: 'points_100', title: 'Green Starter', description: 'Earn 100 green points.', icon: 'leaf', points_required: 100 },
  { key: 'points_500', title: 'Loop Builder', description: 'Earn 500 green points.', icon: 'layers', points_required: 500 },
  { key: 'points_1000', title: 'Community Champion', description: 'Earn 1,000 green points.', icon: 'award', points_required: 1000 },
  { key: 'volunteer', title: 'Helping Hand', description: 'Join the volunteer network.', icon: 'hand', points_required: 0 },
  { key: 'campaign', title: 'Clean-up Crew', description: 'Attend a community clean-up campaign.', icon: 'users', points_required: 0 },
  { key: 'collector_50', title: 'Half a Quintal', description: 'Help collect 50 kg of plastic.', icon: 'recycle', points_required: 0 },
];

function fresh(): LocalDB {
  return {
    version: 2,
    session: null,
    bootstrapped: false,
    users: [],
    tables: JSON.parse(JSON.stringify(EMPTY_TABLES)) as Record<Table, Row[]>,
  };
}

function uuid(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `id-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

async function hashPassword(password: string): Promise<string> {
  const data = new TextEncoder().encode(`plasticloop::${password}`);
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const buf = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  return btoa(`plasticloop::${password}`);
}

function read(): LocalDB {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return fresh();
    const parsed = JSON.parse(raw) as LocalDB;
    parsed.tables = { ...JSON.parse(JSON.stringify(EMPTY_TABLES)), ...(parsed.tables || {}) };
    parsed.users ||= [];
    // Workspaces created before this flag existed: keep the setup rule closed
    // if they already have an account.
    parsed.bootstrapped ??= parsed.tables.profiles.length > 0;
    return parsed;
  } catch {
    return fresh();
  }
}

function write(db: LocalDB) {
  try {
    localStorage.setItem(KEY, JSON.stringify(db));
  } catch {
    throw new Error('This browser storage is full. Delete some pictures or reports, then try again.');
  }
}

function matches(row: Row, filters: Filter[]): boolean {
  return filters.every((f) => {
    const v = row[f.col];
    switch (f.op) {
      case 'eq':
        return v === f.value;
      case 'neq':
        return v !== f.value;
      case 'in':
        return Array.isArray(f.value) && f.value.includes(v);
      case 'gte':
        return v != null && v >= (f.value as any);
      case 'lte':
        return v != null && v <= (f.value as any);
      default:
        return true;
    }
  });
}

function ensureSeed(db: LocalDB) {
  if (db.tables.achievements.length === 0) {
    db.tables.achievements = ACHIEVEMENTS.map((a) => ({
      id: uuid(),
      ...a,
      created_at: new Date().toISOString(),
    }));
    return true;
  }
  return false;
}

const listeners = new Set<() => void>();
function notify() {
  listeners.forEach((fn) => fn());
}

const dataListeners = new Set<() => void>();
function emitData() {
  dataListeners.forEach((fn) => fn());
}

if (typeof window !== 'undefined') {
  // Another tab changed the saved data. Reload it and tell the open pages.
  window.addEventListener('storage', (event) => {
    if (event.key !== KEY && event.key !== null) return;
    notify();
    emitData();
  });
}

export function createLocalStore(): Store {
  const load = (): LocalDB => {
    const next = read();
    if (ensureSeed(next)) write(next);
    return next;
  };
  let db = load();
  write(db);

  /** Read the latest saved state before every operation. */
  const sync = () => {
    db = load();
  };

  return {
    mode: 'local',

    async signUp(email, password, fullName) {
      sync();
      const clean = email.trim().toLowerCase();
      if (db.users.some((u) => u.email === clean)) throw new Error('An account with this email already exists.');
      const hash = await hashPassword(password);
      sync();
      if (db.users.some((u) => u.email === clean)) throw new Error('An account with this email already exists.');
      const id = uuid();
      const now = new Date().toISOString();
      db.users.push({ id, email: clean, password_hash: hash, created_at: now });
      // The setup account of a new local workspace becomes the administrator so
      // the platform can be configured. This happens once only: later accounts,
      // and accounts created after a deletion, are always citizens.
      const isSetupAccount = !db.bootstrapped;
      db.bootstrapped = true;
      const profile: Profile = {
        id,
        email: clean,
        full_name: fullName.trim(),
        phone: null,
        city: null,
        avatar_url: null,
        role: isSetupAccount ? 'admin' : 'citizen',
        points: 0,
        suspended: false,
        created_at: now,
      };
      db.tables.profiles.push(profile);
      db.session = id;
      write(db);
      notify();
      emitData();
    },

    async signIn(email, password) {
      sync();
      const clean = email.trim().toLowerCase();
      const user = db.users.find((u) => u.email === clean);
      if (!user) throw new Error('No account found with this email.');
      if (user.password_hash !== (await hashPassword(password))) throw new Error('Incorrect password.');
      sync();
      const profile = db.tables.profiles.find((p) => p.id === user.id);
      if (profile?.suspended) throw new Error('This account is suspended. Contact the PlasticLoop team.');
      db.session = user.id;
      write(db);
      notify();
      emitData();
    },

    async signOut() {
      sync();
      db.session = null;
      write(db);
      notify();
      emitData();
    },

    sessionUserId() {
      sync();
      return db.session;
    },

    async loadProfile() {
      sync();
      if (!db.session) return null;
      const row = db.tables.profiles.find((p) => p.id === db.session);
      return (row as Profile) || null;
    },

    onAuthChange(cb) {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },

    onDataChange(cb) {
      dataListeners.add(cb);
      return () => dataListeners.delete(cb);
    },

    async resetPassword(email) {
      sync();
      const clean = email.trim().toLowerCase();
      if (!db.users.some((u) => u.email === clean)) throw new Error('No account found with this email.');
      // The local store has no mail server. The caller shows the next-step message.
    },

    async updatePassword(password) {
      sync();
      const user = db.users.find((u) => u.id === db.session);
      if (!user) throw new Error('Please sign in again.');
      user.password_hash = await hashPassword(password);
      write(db);
    },

    async deleteAccount() {
      sync();
      const id = db.session;
      if (!id) throw new Error('Please sign in again.');
      db.users = db.users.filter((u) => u.id !== id);
      // Remove the pictures of this member's reports too, so nothing is left behind.
      const myReports = db.tables.reports.filter((row) => row.user_id === id).map((row) => row.id);
      db.tables.report_images = db.tables.report_images.filter((image) => !myReports.includes(image.report_id));
      (Object.keys(db.tables) as Table[]).forEach((t) => {
        db.tables[t] = db.tables[t].filter((row) => row.id !== id && row.user_id !== id && row.manager_id !== id && row.report_id !== id);
      });
      db.session = null;
      write(db);
      notify();
      emitData();
    },

    async select<T>(table: Table, opts: SelectOptions = {}): Promise<T[]> {
      sync();
      const rows = db.tables[table].filter((row) => matches(row, opts.where ?? []));
      if (opts.order) {
        const { col, asc = true } = opts.order;
        rows.sort((a, b) => {
          const x = a[col];
          const y = b[col];
          if (x === y) return 0;
          return (x > y ? 1 : -1) * (asc ? 1 : -1);
        });
      }
      return (opts.limit ? rows.slice(0, opts.limit) : rows).map((r) => ({ ...r })) as T[];
    },

    async insert<T>(table: Table, row: Record<string, unknown>): Promise<T> {
      sync();
      const now = new Date().toISOString();
      const freshRow: Row = { id: uuid(), created_at: now, ...row };
      db.tables[table].push(freshRow);
      write(db);
      emitData();
      return { ...freshRow } as T;
    },

    async update<T>(table: Table, id: string, patch: Record<string, unknown>): Promise<T> {
      sync();
      const row = db.tables[table].find((r) => r.id === id);
      if (!row) throw new Error('Record not found.');
      Object.assign(row, patch);
      write(db);
      emitData();
      return { ...row } as T;
    },

    async remove(table: Table, id: string) {
      sync();
      db.tables[table] = db.tables[table].filter((r) => r.id !== id);
      write(db);
      emitData();
    },

    async upload(file: File, folder: string) {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('The picture could not be uploaded.'));
        reader.readAsDataURL(file);
      });
      return dataUrl;
    },

    async awardPoints(userId, amount, reason, refId) {
      sync();
      const profile = db.tables.profiles.find((p) => p.id === userId);
      if (!profile) return;
      profile.points = Number(profile.points || 0) + amount;
      db.tables.point_transactions.push({
        id: uuid(),
        user_id: userId,
        amount,
        reason,
        ref_id: refId ?? null,
        created_at: new Date().toISOString(),
      });
      write(db);
      emitData();
    },
  };
}
