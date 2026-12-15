import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CalendarDays, Leaf, MapPin, Recycle, ShieldCheck, Sparkles, Trash2, TrendingUp } from 'lucide-react';
import { getImpact, publicFeed, backendMode, type ImpactStats } from '../lib/store';
import type { Campaign, ReportStatus } from '../lib/types';
import { kg, num, dateShort } from '../lib/utils';

const STEPS = [
  { icon: Trash2, title: 'Report', text: 'Photograph plastic waste and pin the location. It takes under a minute.' },
  { icon: MapPin, title: 'Recover', text: 'A verified recycling centre or volunteer receives the collection task.' },
  { icon: Recycle, title: 'Repeat', text: 'Collected kilograms are counted, verified and turned into new material.' },
];

export default function Landing() {
  const [stats, setStats] = useState<ImpactStats | null>(null);
  const [feed, setFeed] = useState<{ reports: { id: string; category: string; quantity_kg: number; status: ReportStatus; city: string; created_at: string }[]; campaigns: Campaign[] }>({ reports: [], campaigns: [] });
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    Promise.all([getImpact(), publicFeed()])
      .then(([s, f]) => {
        if (!alive) return;
        setStats(s);
        setFeed(f as never);
      })
      .catch(() => alive && setError('Live figures are unavailable right now.'));
    return () => {
      alive = false;
    };
  }, []);

  const statsList = [
    { label: 'Plastic reported', value: kg(stats?.reportedKg ?? 0) },
    { label: 'Plastic collected', value: kg(stats?.collectedKg ?? 0) },
    { label: 'Reports resolved', value: num(stats?.resolved ?? 0) },
    { label: 'Verified centres', value: num(stats?.centres ?? 0) },
  ];

  return (
    <div className="min-h-screen bg-bg text-ink">
      <header className="sticky top-0 z-50 border-b border-line/70 bg-bg/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-5">
          <Link to="/" className="flex items-center gap-2.5 text-sm font-extrabold">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-sage/15 text-sage">
              <Recycle className="h-5 w-5" />
            </span>
            PlasticLoop
          </Link>
          <nav className="ml-6 hidden items-center gap-5 text-sm text-ink2 md:flex">
            <a href="#how" className="hover:text-ink">How it works</a>
            <a href="#impact" className="hover:text-ink">Impact</a>
            <a href="#community" className="hover:text-ink">Community</a>
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <Link to="/login" className="btn-ghost btn-sm">
              Sign in
            </Link>
            <Link to="/register" className="btn-primary btn-sm">
              Join free
            </Link>
          </div>
        </div>
      </header>

      <main>
        <section className="relative overflow-hidden border-b border-line/60">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_15%_10%,rgba(166,217,154,0.13),transparent_45%),radial-gradient(circle_at_85%_30%,rgba(131,189,235,0.10),transparent_45%)]" />
          <div className="relative mx-auto grid max-w-6xl gap-10 px-5 py-16 md:py-24 lg:grid-cols-[1.15fr_0.85fr] lg:items-center">
            <div>
              <span className="badge border-sage/25 bg-sage/10 text-sage">
                <Leaf className="h-3.5 w-3.5" /> Community plastic recovery
              </span>
              <h1 className="mt-5 text-4xl font-extrabold leading-[1.08] tracking-tight sm:text-5xl md:text-6xl">
                Waste isn't the end.
                <br />
                <span className="text-sage">It's a new start.</span>
              </h1>
              <p className="mt-5 max-w-xl text-base leading-relaxed text-ink2">
                PlasticLoop connects citizens, volunteers and recycling centres so that plastic waste is reported, collected and counted. Every verified
                kilogram is visible on one shared impact dashboard.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link to="/register" className="btn-primary">
                  Report plastic waste <ArrowRight className="h-4 w-4" />
                </Link>
                <Link to="/login" className="btn-secondary">
                  <MapPin className="h-4 w-4" /> Explore recycling points
                </Link>
              </div>
              <p className="mt-4 text-xs text-ink3">
                {backendMode === 'local' ? 'Local workspace: figures come from data saved in this browser.' : 'Live figures come from the PlasticLoop database.'}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3" id="impact">
              {statsList.map((s) => (
                <div key={s.label} className="card p-5">
                  <p className="text-[11px] uppercase tracking-wide text-ink3">{s.label}</p>
                  <p className="mt-2 text-2xl font-bold text-ink">{s.value}</p>
                </div>
              ))}
              <div className="col-span-2 card flex items-center gap-3 p-5">
                <TrendingUp className="h-5 w-5 text-ocean" />
                <p className="text-xs leading-relaxed text-ink2">
                  Distinct counted values: reported, collected and recycled. An unverified report is never counted as recycled.
                </p>
              </div>
            </div>
          </div>
        </section>

        <section id="how" className="mx-auto max-w-6xl px-5 py-16">
          <h2 className="text-2xl font-bold">Three steps. One loop.</h2>
          <p className="mt-2 max-w-xl text-sm text-ink2">Report, recover, repeat. The loop keeps material in use and keeps the numbers honest.</p>
          <div className="mt-8 grid gap-4 md:grid-cols-3">
            {STEPS.map((s, i) => (
              <div key={s.title} className="card card-pad">
                <div className="flex items-center justify-between">
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-sage/10 text-sage">
                    <s.icon className="h-5 w-5" />
                  </span>
                  <span className="text-xs font-bold text-ink3">0{i + 1}</span>
                </div>
                <h3 className="mt-4 text-sm font-bold">{s.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-ink2">{s.text}</p>
              </div>
            ))}
          </div>
        </section>

        <section id="community" className="border-y border-line/60 bg-sidebar/40">
          <div className="mx-auto grid max-w-6xl gap-8 px-5 py-16 lg:grid-cols-2">
            <div>
              <h2 className="text-2xl font-bold">Community activity</h2>
              <p className="mt-2 text-sm text-ink2">Recent reports and clean-up drives from the platform.</p>
              <div className="mt-5 space-y-2">
                {error && <p className="text-xs text-coral">{error}</p>}
                {!error && feed.reports.length === 0 && (
                  <p className="rounded-xl border border-dashed border-line px-4 py-6 text-xs text-ink3">
                    No reports yet. Sign in and add the first one.
                  </p>
                )}
                {feed.reports.map((r) => (
                  <div key={r.id} className="flex items-center justify-between gap-3 rounded-xl border border-line/70 bg-card px-4 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-ink">{r.category}</p>
                      <p className="text-[11px] text-ink3">
                        {r.city} · {dateShort(r.created_at)}
                      </p>
                    </div>
                    <span className="shrink-0 text-sm font-semibold text-ocean">{kg(r.quantity_kg)}</span>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <h2 className="text-2xl font-bold">Upcoming clean-ups</h2>
              <p className="mt-2 text-sm text-ink2">Join a campaign near you.</p>
              <div className="mt-5 space-y-2">
                {feed.campaigns.length === 0 && (
                  <p className="rounded-xl border border-dashed border-line px-4 py-6 text-xs text-ink3">
                    No campaigns scheduled yet. Admin accounts can create one.
                  </p>
                )}
                {feed.campaigns
                  .filter((c) => c.status === 'upcoming')
                  .map((c) => (
                    <div key={c.id} className="rounded-xl border border-line/70 bg-card px-4 py-3">
                      <div className="flex items-center gap-2 text-[11px] text-lavender">
                        <CalendarDays className="h-3.5 w-3.5" /> {dateShort(c.starts_at)}
                      </div>
                      <p className="mt-1 text-sm font-medium text-ink">{c.title}</p>
                      <p className="text-[11px] text-ink3">{c.meeting_point}</p>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-5 py-16">
          <div className="card flex flex-col items-start gap-5 p-7 md:flex-row md:items-center md:justify-between md:p-10">
            <div>
              <span className="badge border-ocean/25 bg-ocean/10 text-ocean">
                <Sparkles className="h-3.5 w-3.5" /> Volunteers needed
              </span>
              <h2 className="mt-3 text-xl font-bold">Give a few hours. Move real kilograms.</h2>
              <p className="mt-1.5 max-w-lg text-sm text-ink2">
                Register as a volunteer, join clean-up drives and earn green points for verified participation.
              </p>
            </div>
            <Link to="/register" className="btn-primary shrink-0">
              Become a volunteer <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-line/60 bg-sidebar/50">
        <div className="mx-auto grid max-w-6xl gap-8 px-5 py-10 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <p className="flex items-center gap-2 text-sm font-bold">
              <ShieldCheck className="h-4 w-4 text-sage" /> PlasticLoop
            </p>
            <p className="mt-2 text-xs leading-relaxed text-ink3">Give plastic a second life. Built for community-led recovery.</p>
          </div>
          <div className="text-xs text-ink3">
            <p className="mb-2 font-semibold uppercase tracking-wide text-ink2">Platform</p>
            <p>Report waste</p>
            <p>Collection points</p>
            <p>Impact analytics</p>
          </div>
          <div className="text-xs text-ink3">
            <p className="mb-2 font-semibold uppercase tracking-wide text-ink2">Contact</p>
            <p>hello@plasticloop.org</p>
            <p>Community support: 9am–6pm</p>
          </div>
          <div className="text-xs text-ink3">
            <p className="mb-2 font-semibold uppercase tracking-wide text-ink2">Access</p>
            <Link to="/login" className="block hover:text-ink2">Sign in</Link>
            <Link to="/register" className="block hover:text-ink2">Create account</Link>
            <Link to="/reset" className="block hover:text-ink2">Reset password</Link>
          </div>
        </div>
        <div className="border-t border-line/50 px-5 py-4 text-center text-[11px] text-ink3">
          © {new Date().getFullYear()} PlasticLoop. Waste data is community reported and moderated.
        </div>
      </footer>
    </div>
  );
}
