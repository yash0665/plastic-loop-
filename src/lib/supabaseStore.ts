/**
 * Supabase store. Selected when VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY
 * are set. Uses the public anon key only; access control is enforced by RLS.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Profile, SelectOptions, Store, Table } from './types';

const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim();
const anon = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim();

export const supabaseEnabled = Boolean(url && anon);

let client: SupabaseClient | null = null;
export function getSupabase(): SupabaseClient {
  if (!client) client = createClient(url as string, anon as string, { auth: { persistSession: true, autoRefreshToken: true } });
  return client;
}

let cachedUserId: string | null = null;
const listeners = new Set<() => void>();
function notify() {
  listeners.forEach((fn) => fn());
}

if (supabaseEnabled) {
  const sb = getSupabase();
  sb.auth.getSession().then(({ data }) => {
    cachedUserId = data.session?.user.id ?? null;
    notify();
  });
  sb.auth.onAuthStateChange((_event, session) => {
    cachedUserId = session?.user.id ?? null;
    notify();
  });
}

function raise(error: { message: string } | null, fallback: string) {
  if (error) throw new Error(error.message || fallback);
}

export function createSupabaseStore(): Store {
  const sb = getSupabase();

  return {
    mode: 'supabase',

    async signUp(email, password, fullName) {
      const { data, error } = await sb.auth.signUp({
        email: email.trim().toLowerCase(),
        password,
        options: {
          data: { full_name: fullName.trim() },
          emailRedirectTo: `${window.location.origin}/app`,
        },
      });
      raise(error, 'Could not create the account.');
      if (data.session) {
        cachedUserId = data.session.user.id;
        notify();
      }
    },

    async signIn(email, password) {
      const { data, error } = await sb.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
      raise(error, 'Could not sign in.');
      cachedUserId = data.session?.user.id ?? null;
      notify();
    },

    async signOut() {
      await sb.auth.signOut();
      cachedUserId = null;
      notify();
    },

    sessionUserId() {
      return cachedUserId;
    },

    async loadProfile() {
      const { data: sessionData } = await sb.auth.getSession();
      const user = sessionData.session?.user;
      cachedUserId = user?.id ?? null;
      if (!user) return null;
      const { data, error } = await sb.from('profiles').select('*').eq('id', user.id).maybeSingle();
      raise(error, 'Could not load your profile.');
      if (data) return data as Profile;
      // Profile row is normally created by a database trigger. Create it here if it is missing.
      const fallback = {
        id: user.id,
        email: user.email ?? '',
        full_name: (user.user_metadata?.full_name as string) || (user.email ?? '').split('@')[0],
      };
      const { data: created, error: insErr } = await sb.from('profiles').insert(fallback).select().single();
      raise(insErr, 'Could not create your profile.');
      return created as Profile;
    },

    onAuthChange(cb) {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },

    onDataChange() {
      // Supabase pages refresh by polling and on window focus.
      return () => {};
    },

    async resetPassword(email) {
      const { error } = await sb.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
        redirectTo: `${window.location.origin}/reset`,
      });
      raise(error, 'Could not send the reset email.');
    },

    async updatePassword(password) {
      const { error } = await sb.auth.updateUser({ password });
      raise(error, 'Could not update the password.');
    },

    async deleteAccount() {
      const { error } = await sb.rpc('delete_my_account');
      raise(error, 'Could not delete the account.');
      await sb.auth.signOut();
      cachedUserId = null;
      notify();
    },

    async select<T>(table: Table, opts: SelectOptions = {}): Promise<T[]> {
      let q: any = sb.from(table).select('*');
      for (const f of opts.where ?? []) {
        if (f.op === 'eq') q = q.eq(f.col, f.value);
        else if (f.op === 'neq') q = q.neq(f.col, f.value);
        else if (f.op === 'in') q = q.in(f.col, f.value as unknown[]);
        else if (f.op === 'gte') q = q.gte(f.col, f.value);
        else if (f.op === 'lte') q = q.lte(f.col, f.value);
      }
      if (opts.order) q = q.order(opts.order.col, { ascending: opts.order.asc ?? true });
      if (opts.limit) q = q.limit(opts.limit);
      const { data, error } = await q;
      raise(error, 'Could not read data.');
      return (data ?? []) as T[];
    },

    async insert<T>(table: Table, row: Record<string, unknown>): Promise<T> {
      const { data, error } = await sb.from(table).insert(row).select().single();
      raise(error, 'Could not save the record.');
      return data as T;
    },

    async update<T>(table: Table, id: string, patch: Record<string, unknown>): Promise<T> {
      const { data, error } = await sb.from(table).update(patch).eq('id', id).select().single();
      raise(error, 'Could not update the record.');
      return data as T;
    },

    async remove(table: Table, id: string) {
      const { error } = await sb.from(table).delete().eq('id', id);
      raise(error, 'Could not delete the record.');
    },

    async upload(file: File, folder: string) {
      const bucket = folder === 'avatars' ? 'avatars' : 'reports';
      const path = `${folder}/${crypto.randomUUID()}.jpg`;
      const { error } = await sb.storage.from(bucket).upload(path, file, { upsert: true, contentType: file.type });
      raise(error, 'The picture could not be uploaded.');
      const { data } = sb.storage.from(bucket).getPublicUrl(path);
      return data.publicUrl;
    },

    async awardPoints(userId, amount, reason, refId) {
      const { error } = await sb.rpc('award_points', {
        p_user: userId,
        p_amount: amount,
        p_reason: reason,
        p_ref: refId ?? null,
      });
      raise(error, 'Could not add points.');
    },
  };
}
