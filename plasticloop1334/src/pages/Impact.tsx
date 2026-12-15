import { useEffect, useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { BarChart3, CalendarDays, Download, FileText, Leaf, MapPinned, Recycle, ShieldCheck, Users, Weight } from 'lucide-react';
import { getImpact, listUsers, type ImpactStats } from '../lib/store';
import { downloadCsv, kg, monthLabel, num } from '../lib/utils';
import { EmptyState, PageHeader, StatCard, Tabs, useToast } from '../components/ui';

const PIE_COLORS = ['#A6D99A', '#83BDEB', '#B7A8EF', '#E9B978', '#80C9A5', '#D99191', '#81938F'];
const tooltipStyle = { background: '#1D292E', border: '1px solid #34434A', borderRadius: 12, fontSize: 12 };

export default function Impact() {
  const { push } = useToast();
  const [range, setRange] = useState<'30' | '90' | '365' | 'all'>('365');
  const [custom, setCustom] = useState({ from: '', to: '' });
  const [stats, setStats] = useState<ImpactStats | null>(null);
  const [members, setMembers] = useState(0);
  const [loading, setLoading] = useState(true);

  const bounds = useMemo(() => {
    if (custom.from || custom.to) {
      return {
        from: custom.from ? new Date(`${custom.from}T00:00:00`).toISOString() : undefined,
        to: custom.to ? new Date(`${custom.to}T23:59:59`).toISOString() : undefined,
      };
    }
    if (range === 'all') return { from: undefined, to: undefined };
    return { from: new Date(Date.now() - Number(range) * 86400000).toISOString(), to: undefined };
  }, [range, custom]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    Promise.all([getImpact(bounds.from, bounds.to), listUsers()])
      .then(([s, users]) => {
        if (!alive) return;
        setStats(s);
        setMembers(users.filter((u) => !u.suspended).length);
      })
      .catch((e) => alive && push((e as Error).message, 'error'))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bounds.from, bounds.to]);

  const exportCsv = () => {
    if (!stats) return;
    const rows: (string | number)[][] = [
      ['PlasticLoop impact export'],
      ['Period', bounds.from ? `from ${bounds.from.slice(0, 10)}` : 'all time', bounds.to ? `to ${bounds.to.slice(0, 10)}` : ''],
      [],
      ['Metric', 'Value'],
      ['Plastic reported (kg)', stats.reportedKg],
      ['Plastic collected (kg)', stats.collectedKg],
      ['Plastic recycled at verified centres (kg)', stats.recycledKg],
      ['Reports submitted', stats.reports],
      ['Reports resolved', stats.resolved],
      ['Open reports', stats.openReports],
      ['Active volunteers', stats.volunteers],
      ['Verified centres', stats.centres],
      ['Campaigns completed', stats.campaignsCompleted],
      ['Verified participants', stats.participants],
      [],
      ['Month', 'Reported kg', 'Collected kg'],
      ...stats.monthly.map((m) => [monthLabel(m.month), m.reported, m.collected]),
      [],
      ['Category', 'Reported kg'],
      ...stats.categories.map((c) => [c.name, c.kg]),
      [],
      ['Area', 'Reported kg'],
      ...stats.areas.map((a) => [a.area, a.kg]),
    ];
    downloadCsv(`plasticloop-impact-${new Date().toISOString().slice(0, 10)}.csv`, rows);
    push('CSV downloaded.', 'success');
  };

  const exportPdf = () => {
    push('Choose "Save as PDF" in the print dialog.', 'info');
    window.setTimeout(() => window.print(), 250);
  };

  const participation = members > 0 ? Math.min(100, (stats?.participants ?? 0) / members * 100) : 0;

  return (
    <div>
      <div className="no-print">
        <PageHeader
          title="Impact analytics"
          description="Reported, collected and recycled plastic are kept separate. An unverified report is never counted as recycled."
          actions={
            <>
              <button onClick={exportCsv} className="btn-secondary">
                <Download className="h-4 w-4" /> CSV
              </button>
              <button onClick={exportPdf} className="btn-secondary">
                <FileText className="h-4 w-4" /> PDF
              </button>
            </>
          }
        />
      </div>

      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <Tabs
          value={range}
          onChange={(v) => {
            setRange(v);
            setCustom({ from: '', to: '' });
          }}
          tabs={[
            { value: '30', label: '30 days' },
            { value: '90', label: '90 days' },
            { value: '365', label: '12 months' },
            { value: 'all', label: 'All time' },
          ]}
        />
        <div className="flex flex-wrap items-center gap-2 text-xs text-ink3">
          <CalendarDays className="h-4 w-4" />
          <input type="date" className="input w-auto py-1.5" value={custom.from} onChange={(e) => setCustom((c) => ({ ...c, from: e.target.value }))} aria-label="From date" />
          <span>to</span>
          <input type="date" className="input w-auto py-1.5" value={custom.to} onChange={(e) => setCustom((c) => ({ ...c, to: e.target.value }))} aria-label="To date" />
        </div>
      </div>

      {loading && <p className="py-10 text-center text-sm text-ink3">Calculating impact…</p>}

      {!loading && stats && (
        <div className="space-y-4">
          <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Plastic reported" value={kg(stats.reportedKg)} icon={Weight} tone="ocean" hint={`${num(stats.reports)} report${stats.reports === 1 ? '' : 's'} in period`} />
            <StatCard label="Plastic collected" value={kg(stats.collectedKg)} icon={Recycle} tone="sage" hint="Verified collection records" />
            <StatCard label="Recycled at verified centres" value={kg(stats.recycledKg)} icon={ShieldCheck} tone="mint" hint="Collected at a verified centre" />
            <StatCard label="Reports resolved" value={num(stats.resolved)} icon={Leaf} tone="amber" hint={`${num(stats.openReports)} still open`} />
          </section>

          <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Active volunteers" value={num(stats.volunteers)} icon={Users} tone="lavender" />
            <StatCard label="Verified centres" value={num(stats.centres)} icon={MapPinned} tone="sage" />
            <StatCard label="Campaigns completed" value={num(stats.campaignsCompleted)} icon={BarChart3} tone="amber" />
            <StatCard label="Participation rate" value={`${participation.toFixed(0)}%`} icon={Users} tone="ocean" hint={`${num(stats.participants)} verified attendances of ${num(members)} members`} />
          </section>

          <div className="grid gap-4 lg:grid-cols-2">
            <section className="card card-pad">
              <h2 className="text-sm font-bold text-ink">Monthly trend</h2>
              <p className="mt-0.5 text-xs text-ink3">Reported against collected kilograms</p>
              <div className="mt-3 h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={stats.monthly.map((m) => ({ ...m, label: monthLabel(m.month) }))} margin={{ top: 6, right: 8, left: -20, bottom: 0 }}>
                    <CartesianGrid stroke="#34434A" strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="label" tick={{ fill: '#81938F', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fill: '#81938F', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={tooltipStyle} labelStyle={{ color: '#B1C1BD' }} />
                    <Legend wrapperStyle={{ fontSize: 11, color: '#B1C1BD' }} />
                    <Line type="monotone" dataKey="reported" name="Reported kg" stroke="#83BDEB" strokeWidth={2} dot={{ r: 3 }} />
                    <Line type="monotone" dataKey="collected" name="Collected kg" stroke="#A6D99A" strokeWidth={2} dot={{ r: 3 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="card card-pad">
              <h2 className="text-sm font-bold text-ink">Plastic category distribution</h2>
              <p className="mt-0.5 text-xs text-ink3">Reported kilograms by type</p>
              {stats.categories.length === 0 ? (
                <EmptyState icon={BarChart3} title="No category data" description="Reports in this period will build this chart." />
              ) : (
                <div className="mt-3 h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={stats.categories} dataKey="kg" nameKey="name" innerRadius={52} outerRadius={86} paddingAngle={2}>
                        {stats.categories.map((c, i) => (
                          <Cell key={c.name} fill={PIE_COLORS[i % PIE_COLORS.length]} stroke="#1D292E" />
                        ))}
                      </Pie>
                      <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => `${v} kg`} />
                      <Legend wrapperStyle={{ fontSize: 11, color: '#B1C1BD' }} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              )}
            </section>

            <section className="card card-pad">
              <h2 className="text-sm font-bold text-ink">Area-wise collection</h2>
              <p className="mt-0.5 text-xs text-ink3">Top reported areas by kilograms</p>
              {stats.areas.length === 0 ? (
                <EmptyState icon={MapPinned} title="No area data" description="Add a location to reports to build this chart." />
              ) : (
                <div className="mt-3 h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={stats.areas} layout="vertical" margin={{ top: 0, right: 12, left: 4, bottom: 0 }}>
                      <CartesianGrid stroke="#34434A" strokeDasharray="3 3" horizontal={false} />
                      <XAxis type="number" tick={{ fill: '#81938F', fontSize: 11 }} axisLine={false} tickLine={false} />
                      <YAxis type="category" dataKey="area" width={92} tick={{ fill: '#B1C1BD', fontSize: 11 }} axisLine={false} tickLine={false} />
                      <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => `${v} kg`} />
                      <Bar dataKey="kg" name="Reported kg" fill="#83BDEB" radius={[0, 6, 6, 0]} barSize={14} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </section>

            <section className="card card-pad">
              <h2 className="text-sm font-bold text-ink">Campaign performance</h2>
              <p className="mt-0.5 text-xs text-ink3">Kilograms collected by completed campaign</p>
              {stats.campaignPerf.length === 0 ? (
                <EmptyState icon={CalendarDays} title="No completed campaigns" description="Campaign results appear after an admin records the collected quantity." />
              ) : (
                <div className="mt-3 h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={stats.campaignPerf} margin={{ top: 6, right: 8, left: -20, bottom: 0 }}>
                      <CartesianGrid stroke="#34434A" strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="name" tick={{ fill: '#81938F', fontSize: 10 }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fill: '#81938F', fontSize: 11 }} axisLine={false} tickLine={false} />
                      <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => `${v} kg`} />
                      <Bar dataKey="collected" name="Collected kg" fill="#B7A8EF" radius={[6, 6, 0, 0]} barSize={26} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </section>
          </div>

          <p className="text-[11px] leading-relaxed text-ink3">
            Definitions: reported = total estimated weight of non-rejected reports; collected = weight recorded by a centre or campaign; recycled = collected weight at a
            centre that an administrator has verified. Figures update from the database, not from local estimates.
          </p>
        </div>
      )}
    </div>
  );
}
