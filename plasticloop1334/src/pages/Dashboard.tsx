import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ArrowRight, CalendarDays, CheckCircle2, ClipboardList, Coins, PlusCircle, Recycle, Weight } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { getProfileStats, myAchievements, backendMode } from '../lib/store';
import type { Achievement, Campaign } from '../lib/types';
import { dateTime, kg, monthLabel, num, statusMeta } from '../lib/utils';
import { Badge, EmptyState, StatCard } from '../components/ui';

interface Data {
  reportedKg: number;
  collectedKg: number;
  resolved: number;
  points: number;
  monthly: { month: string; points: number }[];
  upcoming: Campaign[];
  registrations: { campaign_id: string }[];
  reports: { id: string; code: string; category: string; quantity_kg: number; status: import('../lib/types').ReportStatus; created_at: string }[];
  campaigns: Campaign[];
}

export default function Dashboard() {
  const { profile } = useAuth();
  const [data, setData] = useState<Data | null>(null);
  const [badges, setBadges] = useState<{ achievement: Achievement; earned_at: string | null }[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!profile) return;
    let alive = true;
    Promise.all([getProfileStats(profile.id), myAchievements(profile.id)])
      .then(([stats, ach]) => {
        if (!alive) return;
        setData(stats as unknown as Data);
        setBadges(ach);
      })
      .catch((e) => alive && setError((e as Error).message));
    return () => {
      alive = false;
    };
  }, [profile]);

  if (!profile) return null;
  const firstName = profile.full_name.split(' ')[0];
  const earned = badges.filter((b) => b.earned_at);
  const registeredIds = new Set(data?.registrations?.map((r) => r.campaign_id) ?? []);

  return (
    <div className="space-y-6">
      <section className="card flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between md:p-6">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-ink3">Welcome back</p>
          <h1 className="mt-1 text-2xl font-bold text-ink">Hello, {firstName}</h1>
          <p className="mt-1 max-w-lg text-sm text-ink2">
            {data && data.reports.length === 0
              ? 'Start your loop with one report. Your first verified kilogram counts here.'
              : 'Your reports, collections and points are shown below.'}
          </p>
        </div>
        <Link to="/app/report" className="btn-primary shrink-0">
          <PlusCircle className="h-4 w-4" /> Report waste
        </Link>
      </section>

      {error && <p className="rounded-xl border border-coral/30 bg-coral/10 px-4 py-3 text-sm text-coral">{error}</p>}

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Plastic reported" value={kg(data?.reportedKg ?? 0)} icon={Weight} tone="ocean" hint="From your submitted reports" />
        <StatCard label="Plastic collected" value={kg(data?.collectedKg ?? 0)} icon={Recycle} tone="sage" hint="Verified collections" />
        <StatCard label="Reports resolved" value={num(data?.resolved ?? 0)} icon={CheckCircle2} tone="mint" hint="Collected or resolved" />
        <StatCard label="Green points" value={num(profile.points)} icon={Coins} tone="amber" hint={`${earned.length} badge${earned.length === 1 ? '' : 's'} earned`} />
      </section>

      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <section className="card card-pad">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-ink">My recent activity</h2>
              <p className="mt-0.5 text-xs text-ink3">Latest reports and their status</p>
            </div>
            <Link to="/app/reports" className="text-xs text-mint hover:underline">
              View all
            </Link>
          </div>
          <div className="mt-4 space-y-2">
            {!data && <p className="py-6 text-center text-xs text-ink3">Loading…</p>}
            {data && data.reports.length === 0 && (
              <EmptyState
                icon={ClipboardList}
                title="No reports yet"
                description="Your submitted reports appear here with a live status."
                action={<Link to="/app/report" className="btn-primary btn-sm">Report waste</Link>}
              />
            )}
            {data?.reports.slice(0, 4).map((r) => (
              <div key={r.id} className="flex items-center justify-between gap-3 rounded-xl border border-line/60 px-3.5 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-ink">{r.category}</p>
                  <p className="text-[11px] text-ink3">
                    {r.code} · {dateTime(r.created_at)}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className="text-xs font-semibold text-ink2">{kg(r.quantity_kg)}</span>
                  <Badge tone={statusMeta(r.status).tone}>{statusMeta(r.status).label}</Badge>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-6 border-t border-line/60 pt-5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-ink">Contribution overview</h2>
                <p className="mt-0.5 text-xs text-ink3">Green points per month</p>
              </div>
              <Link to="/app/impact" className="text-xs text-mint hover:underline">
                Impact
              </Link>
            </div>
            <div className="mt-3 h-40">
              {(data?.monthly ?? []).every((m) => m.points === 0) ? (
                <div className="grid h-full place-items-center rounded-xl border border-dashed border-line/70 text-xs text-ink3">
                  No points yet. Verified actions appear here.
                </div>
              ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={(data?.monthly ?? []).map((m) => ({ ...m, label: monthLabel(m.month) }))} margin={{ top: 6, right: 4, left: -22, bottom: 0 }}>
                  <defs>
                    <linearGradient id="pts" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#A6D99A" stopOpacity={0.35} />
                      <stop offset="100%" stopColor="#A6D99A" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="#34434A" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: '#81938F', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: '#81938F', fontSize: 11 }} axisLine={false} tickLine={false} allowDecimals={false} />
                  <Tooltip contentStyle={{ background: '#1D292E', border: '1px solid #34434A', borderRadius: 12, fontSize: 12 }} labelStyle={{ color: '#B1C1BD' }} />
                  <Area type="monotone" dataKey="points" stroke="#A6D99A" strokeWidth={2} fill="url(#pts)" name="Points" />
                </AreaChart>
              </ResponsiveContainer>
              )}
            </div>
          </div>
        </section>

        <div className="space-y-4">
          <section className="card card-pad">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-ink">Upcoming activities</h2>
              <Link to="/app/campaigns" className="text-xs text-mint hover:underline">
                View all
              </Link>
            </div>
            <div className="mt-4 space-y-2">
              {data && data.upcoming.length === 0 && (
                <EmptyState icon={CalendarDays} title="No upcoming campaigns" description="New clean-up drives appear here when an admin creates them." />
              )}
              {data?.upcoming.slice(0, 3).map((c) => (
                <div key={c.id} className="rounded-xl border border-line/60 p-3.5">
                  <div className="flex items-center gap-1.5 text-[11px] text-lavender">
                    <CalendarDays className="h-3.5 w-3.5" /> {dateTime(c.starts_at)}
                  </div>
                  <p className="mt-1 text-sm font-medium text-ink">{c.title}</p>
                  <p className="text-[11px] text-ink3">{c.meeting_point}</p>
                  <div className="mt-2">
                    {registeredIds.has(c.id) ? <Badge tone="mint">Registered</Badge> : <Badge tone="neutral">Not registered</Badge>}
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="card card-pad">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-ink">Badges</h2>
              <Link to="/app/community" className="text-xs text-mint hover:underline">
                <span className="inline-flex items-center gap-1">Community <ArrowRight className="h-3 w-3" /></span>
              </Link>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {earned.length === 0 && <p className="text-xs text-ink3">No badges yet. Verified actions unlock them.</p>}
              {earned.map((b) => (
                <span key={b.achievement.id} className="chip border-amber/30 bg-amber/10 text-amber">
                  {b.achievement.title}
                </span>
              ))}
            </div>
          </section>

          {backendMode === 'local' && (
            <p className="rounded-xl border border-line bg-sidebar px-4 py-3 text-[11px] leading-relaxed text-ink3">
              Local workspace. Data is saved in this browser. Set Supabase environment variables to share data with your community.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
