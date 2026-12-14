import { useEffect, useState } from 'react';
import { Award, Crown, HandHeart, Loader2, MapPin, Users } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { applyVolunteer, cityLeaderboard, getVolunteer, leaderboard, myAchievements } from '../lib/store';
import type { Achievement, Profile, Volunteer } from '../lib/types';
import { num } from '../lib/utils';
import { Avatar, Badge, EmptyState, Field, PageHeader, StatCard, Tabs, useToast } from '../components/ui';

export default function Community() {
  const { profile } = useAuth();
  const { push } = useToast();
  const [period, setPeriod] = useState<'all' | 'month'>('all');
  const [board, setBoard] = useState<{ profile: Profile; points: number }[]>([]);
  const [cities, setCities] = useState<{ city: string; members: number; points: number }[]>([]);
  const [badges, setBadges] = useState<{ achievement: Achievement; earned_at: string | null }[]>([]);
  const [volunteer, setVolunteer] = useState<Volunteer | null>(null);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ activities: [] as string[], area: '', availability: 'Weekends' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    Promise.all([leaderboard(period), cityLeaderboard(), profile ? myAchievements(profile.id) : Promise.resolve([]), profile ? getVolunteer(profile.id) : Promise.resolve(null)])
      .then(([b, c, ach, vol]) => {
        if (!alive) return;
        setBoard(b as never);
        setCities(c);
        setBadges(ach as never);
        setVolunteer(vol as Volunteer | null);
      })
      .catch((e) => alive && push((e as Error).message, 'error'))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [period, profile]);

  // Show the saved application so an update does not wipe the stored preferences.
  useEffect(() => {
    if (!volunteer) return;
    setForm({
      activities: volunteer.activities ?? [],
      area: volunteer.area ?? '',
      availability: volunteer.availability || 'Weekends',
    });
  }, [volunteer]);

  if (!profile) return null;

  const toggleActivity = (value: string) => {
    setForm((f) => ({
      ...f,
      activities: f.activities.includes(value) ? f.activities.filter((a) => a !== value) : [...f.activities, value],
    }));
  };

  const submitVolunteer = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await applyVolunteer(profile.id, form);
      setVolunteer(await getVolunteer(profile.id));
      push('Volunteer application sent. An admin will review it.', 'success');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const earned = badges.filter((b) => b.earned_at);
  const rank = board.findIndex((b) => b.profile.id === profile.id) + 1;

  return (
    <div className="space-y-6">
      <PageHeader title="Community" description="Leaderboards, badges and the volunteer network. Points come only from verified actions." />

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Your green points" value={num(profile.points)} icon={Award} tone="amber" />
        <StatCard label="Your rank" value={rank > 0 ? `#${rank}` : '—'} icon={Crown} tone="sage" hint="On the current leaderboard" />
        <StatCard label="Badges earned" value={`${earned.length}/${badges.length}`} icon={HandHeart} tone="lavender" />
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
        <section className="card card-pad">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-ink">Leaderboard</h2>
            <Tabs
              value={period}
              onChange={setPeriod}
              tabs={[
                { value: 'all', label: 'All time' },
                { value: 'month', label: 'This month' },
              ]}
            />
          </div>
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-10 text-xs text-ink3">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading…
            </div>
          ) : board.filter((b) => b.points > 0).length === 0 ? (
            <EmptyState icon={Crown} title="Leaderboard is empty" description="Verified reports, collections and clean-ups earn points. Be the first." />
          ) : (
            <ol className="mt-4 space-y-1.5">
              {board
                .filter((b) => b.points > 0)
                .slice(0, 10)
                .map((row, i) => (
                  <li
                    key={row.profile.id}
                    className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 ${
                      row.profile.id === profile.id ? 'border-sage/30 bg-sage/5' : 'border-line/50'
                    }`}
                  >
                    <span className={`w-5 text-center text-xs font-bold ${i === 0 ? 'text-amber' : i === 1 ? 'text-ink2' : i === 2 ? 'text-coral' : 'text-ink3'}`}>{i + 1}</span>
                    <Avatar name={row.profile.full_name} url={row.profile.avatar_url} size={30} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-ink">
                        {row.profile.full_name}
                        {row.profile.id === profile.id && <span className="ml-1.5 text-[10px] text-sage">(you)</span>}
                      </p>
                      <p className="text-[11px] capitalize text-ink3">{row.profile.role.replace('_', ' ')}</p>
                    </div>
                    <span className="text-sm font-semibold text-amber">{num(row.points)}</span>
                  </li>
                ))}
            </ol>
          )}
        </section>

        <section className="card card-pad">
          <h2 className="text-sm font-bold text-ink">Community leaderboard</h2>
          <p className="mt-0.5 text-xs text-ink3">Green points by city</p>
          <div className="mt-3 space-y-1.5">
            {cities.length === 0 && <p className="py-6 text-center text-xs text-ink3">No members yet.</p>}
            {cities.slice(0, 8).map((c, i) => (
              <div key={c.city} className="flex items-center gap-3 rounded-xl border border-line/50 px-3 py-2.5">
                <span className="grid h-7 w-7 place-items-center rounded-lg bg-ocean/10 text-[11px] font-bold text-ocean">{i + 1}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm text-ink">{c.city}</p>
                  <p className="text-[11px] text-ink3">{c.members} member{c.members === 1 ? '' : 's'}</p>
                </div>
                <span className="text-xs font-semibold text-ink2">{num(c.points)} pts</span>
              </div>
            ))}
          </div>
        </section>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card card-pad">
          <h2 className="text-sm font-bold text-ink">Achievement badges</h2>
          <p className="mt-0.5 text-xs text-ink3">Unlocked by verified contributions.</p>
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            {badges.map(({ achievement, earned_at }) => (
              <div key={achievement.id} className={`rounded-xl border p-3 ${earned_at ? 'border-amber/30 bg-amber/5' : 'border-line/50 opacity-70'}`}>
                <div className="flex items-center justify-between gap-2">
                  <p className={`text-xs font-semibold ${earned_at ? 'text-amber' : 'text-ink2'}`}>{achievement.title}</p>
                  {earned_at && <Badge tone="amber">Earned</Badge>}
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-ink3">{achievement.description}</p>
              </div>
            ))}
            {badges.length === 0 && <p className="text-xs text-ink3">Badges load when the platform has data.</p>}
          </div>
        </section>

        <section className="card card-pad">
          <h2 className="flex items-center gap-2 text-sm font-bold text-ink">
            <Users className="h-4 w-4 text-lavender" /> Volunteer network
          </h2>
          {volunteer ? (
            <div className="mt-3 rounded-xl border border-line/70 bg-bg/40 p-4">
              <div className="flex items-center justify-between">
                <p className="text-xs text-ink3">Application status</p>
                <Badge tone={volunteer.status === 'approved' ? 'sage' : volunteer.status === 'pending' ? 'amber' : 'coral'}>{volunteer.status}</Badge>
              </div>
              <p className="mt-3 flex items-center gap-1.5 text-xs text-ink2">
                <MapPin className="h-3.5 w-3.5" /> {volunteer.area || 'No area set'}
              </p>
              <p className="mt-1 text-xs text-ink2">Availability: {volunteer.availability || 'Not set'}</p>
              <div className="mt-2 flex flex-wrap gap-1">
                {volunteer.activities.map((a) => (
                  <span key={a} className="chip">
                    {a}
                  </span>
                ))}
              </div>
              <p className="mt-3 text-[11px] leading-relaxed text-ink3">Update your preferences below. Any change returns the application to review.</p>
            </div>
          ) : (
            <p className="mt-2 text-xs leading-relaxed text-ink3">
              Join clean-up drives and collection activities. Your email is never shown publicly.
            </p>
          )}

          <form onSubmit={submitVolunteer} className="mt-4 space-y-3">
            <div>
              <label className="label">Preferred activities</label>
              <div className="flex flex-wrap gap-1.5">
                {['Clean-up drives', 'Door-to-door collection', 'Sorting at centre', 'Awareness events', 'Photography'].map((a) => (
                  <button
                    key={a}
                    type="button"
                    onClick={() => toggleActivity(a)}
                    className={`chip ${form.activities.includes(a) ? 'border-lavender/40 bg-lavender/10 text-lavender' : ''}`}
                  >
                    {a}
                  </button>
                ))}
              </div>
            </div>
            <Field label="Preferred area">
              <input className="input" value={form.area} onChange={(e) => setForm({ ...form, area: e.target.value })} placeholder="Ward, city or PIN code" />
            </Field>
            <Field label="Availability">
              <select className="input" value={form.availability} onChange={(e) => setForm({ ...form, availability: e.target.value })}>
                {['Weekdays', 'Weekends', 'Evenings', 'Flexible'].map((a) => (
                  <option key={a}>{a}</option>
                ))}
              </select>
            </Field>
            {error && <p className="rounded-lg border border-coral/30 bg-coral/10 px-3 py-2 text-xs text-coral">{error}</p>}
            <button className="btn-primary w-full" disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" />} {volunteer ? 'Update application' : 'Apply to volunteer'}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
