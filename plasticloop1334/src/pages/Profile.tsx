import { useEffect, useState } from 'react';
import { Camera, Coins, Loader2, Mail, MapPin, Phone, Recycle, ShieldCheck, Weight } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { getProfileStats, listPoints, myAchievements, updateProfile } from '../lib/store';
import type { Achievement, PointTransaction } from '../lib/types';
import { ROLE_LABELS } from '../lib/types';
import { dateShort, kg, num } from '../lib/utils';
import { Avatar, Badge, Field, PageHeader, StatCard, useToast } from '../components/ui';

const REASON_LABELS: Record<string, string> = {
  report_approved: 'Report approved',
  campaign_attended: 'Clean-up attendance verified',
  collection_verified: 'Verified collection',
};

export default function ProfilePage() {
  const { profile, refresh } = useAuth();
  const { push } = useToast();
  const [name, setName] = useState(profile?.full_name ?? '');
  const [phone, setPhone] = useState(profile?.phone ?? '');
  const [city, setCity] = useState(profile?.city ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [stats, setStats] = useState<{ reportedKg: number; collectedKg: number; resolved: number } | null>(null);
  const [history, setHistory] = useState<PointTransaction[]>([]);
  const [badges, setBadges] = useState<{ achievement: Achievement; earned_at: string | null }[]>([]);

  useEffect(() => {
    if (!profile) return;
    setName(profile.full_name);
    setPhone(profile.phone ?? '');
    setCity(profile.city ?? '');
    let alive = true;
    Promise.all([getProfileStats(profile.id), listPoints(profile.id), myAchievements(profile.id)])
      .then(([s, h, b]) => {
        if (!alive) return;
        setStats(s);
        setHistory(h);
        setBadges(b);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [profile]);

  if (!profile) return null;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await updateProfile(profile.id, { full_name: name, phone: phone || null, city: city || null });
      await refresh();
      push('Profile saved.', 'success');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const changeAvatar = async (file: File | null) => {
    if (!file) return;
    try {
      await updateProfile(profile.id, { avatar_url: profile.avatar_url }, file);
      await refresh();
      push('Profile picture updated.', 'success');
    } catch (err) {
      push((err as Error).message, 'error');
    }
  };

  const earned = badges.filter((b) => b.earned_at);

  return (
    <div className="space-y-6">
      <PageHeader title="Your profile" description="Your details, contribution history and badges." />

      <div className="grid gap-4 lg:grid-cols-[340px_1fr]">
        <section className="card card-pad">
          <div className="flex items-center gap-4">
            <div className="relative">
              <Avatar name={profile.full_name} url={profile.avatar_url} size={64} />
              <label className="absolute -bottom-1 -right-1 grid h-7 w-7 cursor-pointer place-items-center rounded-full border border-line bg-raised text-ink2 hover:text-ink">
                <Camera className="h-3.5 w-3.5" />
                <input type="file" accept="image/*" className="hidden" onChange={(e) => changeAvatar(e.target.files?.[0] ?? null)} aria-label="Change profile picture" />
              </label>
            </div>
            <div className="min-w-0">
              <p className="truncate text-base font-bold text-ink">{profile.full_name}</p>
              <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-ink3">
                <Mail className="h-3 w-3" /> {profile.email}
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1">
                <Badge tone={profile.role === 'admin' ? 'coral' : profile.role === 'centre_manager' ? 'ocean' : profile.role === 'volunteer' ? 'lavender' : 'mint'}>
                  {ROLE_LABELS[profile.role]}
                </Badge>
                <Badge tone="amber">{num(profile.points)} pts</Badge>
              </div>
            </div>
          </div>

          <dl className="mt-5 space-y-2 border-t border-line/60 pt-4 text-xs">
            <div className="flex items-center justify-between gap-2">
              <dt className="text-ink3">Member since</dt>
              <dd className="text-ink2">{dateShort(profile.created_at)}</dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-ink3">Phone</dt>
              <dd className="text-ink2">{profile.phone || 'Not set'}</dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-ink3">City</dt>
              <dd className="text-ink2">{profile.city || 'Not set'}</dd>
            </div>
          </dl>
          <p className="mt-4 flex items-start gap-1.5 text-[11px] leading-relaxed text-ink3">
            <ShieldCheck className="mt-0.5 h-3 w-3 shrink-0" /> Your email and phone are only visible to you and platform admins.
          </p>
        </section>

        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <StatCard label="Reported" value={kg(stats?.reportedKg ?? 0)} icon={Weight} tone="ocean" />
            <StatCard label="Collected for you" value={kg(stats?.collectedKg ?? 0)} icon={Recycle} tone="sage" />
            <StatCard label="Points" value={num(profile.points)} icon={Coins} tone="amber" />
          </div>

          <section className="card card-pad">
            <h2 className="text-sm font-bold text-ink">Edit details</h2>
            <form onSubmit={save} className="mt-3 grid gap-3 sm:grid-cols-2">
              <Field label="Full name">
                <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
              </Field>
              <Field label="City">
                <div className="relative">
                  <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink3" />
                  <input className="input pl-9" value={city} onChange={(e) => setCity(e.target.value)} placeholder="Your city" />
                </div>
              </Field>
              <Field label="Phone (optional)">
                <div className="relative">
                  <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink3" />
                  <input className="input pl-9" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91…" />
                </div>
              </Field>
              <Field label="Email">
                <input className="input opacity-60" value={profile.email} disabled />
              </Field>
              {error && <p className="sm:col-span-2 rounded-lg border border-coral/30 bg-coral/10 px-3 py-2 text-xs text-coral">{error}</p>}
              <div className="sm:col-span-2">
                <button className="btn-primary" disabled={saving}>
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />} Save changes
                </button>
              </div>
            </form>
          </section>

          <div className="grid gap-4 md:grid-cols-2">
            <section className="card card-pad">
              <h2 className="text-sm font-bold text-ink">Contribution history</h2>
              <ul className="mt-3 space-y-1.5">
                {history.length === 0 && <p className="py-4 text-xs text-ink3">No points yet. Points come from verified actions.</p>}
                {history.slice(0, 8).map((t) => (
                  <li key={t.id} className="flex items-center justify-between gap-2 rounded-lg border border-line/50 px-3 py-2">
                    <div className="min-w-0">
                      <p className="truncate text-xs text-ink2">{REASON_LABELS[t.reason] ?? t.reason}</p>
                      <p className="text-[10px] text-ink3">{dateShort(t.created_at)}</p>
                    </div>
                    <span className="text-xs font-semibold text-amber">+{t.amount}</span>
                  </li>
                ))}
              </ul>
            </section>

            <section className="card card-pad">
              <h2 className="text-sm font-bold text-ink">Badges</h2>
              <div className="mt-3 space-y-1.5">
                {earned.length === 0 && <p className="py-4 text-xs text-ink3">No badges yet.</p>}
                {earned.map((b) => (
                  <div key={b.achievement.id} className="rounded-lg border border-amber/25 bg-amber/5 px-3 py-2">
                    <p className="text-xs font-semibold text-amber">{b.achievement.title}</p>
                    <p className="text-[10px] text-ink3">{b.achievement.description}</p>
                  </div>
                ))}
              </div>
              <p className="mt-3 text-[11px] text-ink3">
                {profile.role === 'citizen'
                  ? 'You can apply to become a volunteer from the Community page.'
                  : `Role: ${ROLE_LABELS[profile.role]}`}
              </p>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
