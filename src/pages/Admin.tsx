import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  Building2,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Coins,
  FileText,
  Loader2,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
  Weight,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../lib/auth';
import {
  assignReportToCentre,
  completeCampaign,
  deleteReport,
  listAudit,
  listCampaignRegistrations,
  listCampaigns,
  listCentres,
  listCollections,
  listReports,
  listUsers,
  listVolunteers,
  onDataChange,
  saveCentre,
  setAttendance,
  setCentreVerified,
  setReportStatus,
  setUserRole,
  setUserSuspended,
  setVolunteerStatus,
  store,
  type CentreInput,
} from '../lib/store';
import type { AuditLog, Campaign, CampaignRegistration, RecyclingCentre, ReportStatus, Role, Volunteer, WasteReport, Profile } from '../lib/types';
import { REPORT_STATUSES, ROLE_LABELS, PLASTIC_CATEGORIES, type PlasticCategory } from '../lib/types';
import { compressImage, dateShort, dateTime, kg, num, statusMeta } from '../lib/utils';
import { Badge, EmptyState, Field, Modal, PageHeader, StatCard, Tabs, useToast } from '../components/ui';
import CentreForm from '../components/CentreForm';

type Tab = 'overview' | 'reports' | 'users' | 'centres' | 'campaigns' | 'volunteers' | 'audit';

interface Reg extends CampaignRegistration {
  full_name: string;
  email: string;
}

export default function Admin() {
  const { profile } = useAuth();
  const { push } = useToast();
  const [tab, setTab] = useState<Tab>('overview');
  const [reports, setReports] = useState<WasteReport[]>([]);
  const [centres, setCentres] = useState<RecyclingCentre[]>([]);
  const [users, setUsers] = useState<Profile[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [volunteers, setVolunteers] = useState<Volunteer[]>([]);
  const [audit, setAudit] = useState<AuditLog[]>([]);
  const [collected, setCollected] = useState(0);
  const [loading, setLoading] = useState(true);

  const [statusFilter, setStatusFilter] = useState<'' | ReportStatus>('');
  const [categoryFilter, setCategoryFilter] = useState<'' | PlasticCategory>('');
  const [userQuery, setUserQuery] = useState('');
  const [selected, setSelected] = useState<WasteReport | null>(null);
  const [note, setNote] = useState('');
  const [assignCentre, setAssignCentre] = useState('');
  const [busy, setBusy] = useState(false);

  const [centreForm, setCentreForm] = useState<{ open: boolean; centre: RecyclingCentre | null }>({ open: false, centre: null });
  const [savingCentre, setSavingCentre] = useState(false);

  const [regOpen, setRegOpen] = useState<Campaign | null>(null);
  const [regs, setRegs] = useState<Reg[]>([]);
  const [completeOpen, setCompleteOpen] = useState<Campaign | null>(null);
  const [completeKg, setCompleteKg] = useState('');
  const [beforeFile, setBeforeFile] = useState<File | null>(null);
  const [afterFile, setAfterFile] = useState<File | null>(null);

  const load = async () => {
    try {
      const [r, c, u, camp, vol, a, cols] = await Promise.all([
        listReports(),
        listCentres(),
        listUsers(),
        listCampaigns(),
        listVolunteers(),
        listAudit(),
        listCollections(),
      ]);
      setReports(r);
      setCentres(c);
      setUsers(u);
      setCampaigns(camp);
      setVolunteers(vol);
      setAudit(a);
      setCollected(cols.reduce((s, x) => s + Number(x.quantity_kg || 0), 0));
    } catch (e) {
      push((e as Error).message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // Local mode: reload when another tab changes the data.
    const off = onDataChange(() => {
      void load();
    });
    // Supabase mode: new sign-ups arrive from other browsers, so poll and also
    // reload when the admin comes back to this tab.
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void load();
    }, 10000);
    const onFocus = () => {
      void load();
    };
    window.addEventListener('focus', onFocus);
    return () => {
      off();
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!profile) return null;

  const pending = reports.filter((r) => ['submitted', 'under_review'].includes(r.status));
  const resolved = reports.filter((r) => ['collected', 'resolved'].includes(r.status));
  const verifiedCentres = centres.filter((c) => c.verified);
  const managers = users.map((u) => ({ id: u.id, full_name: u.full_name, email: u.email }));

  const filteredReports = reports.filter(
    (r) => (!statusFilter || r.status === statusFilter) && (!categoryFilter || r.category === categoryFilter),
  );
  const filteredUsers = users.filter((u) => `${u.full_name} ${u.email} ${u.city ?? ''}`.toLowerCase().includes(userQuery.toLowerCase().trim()));

  const act = async (fn: () => Promise<void>, message: string) => {
    setBusy(true);
    try {
      await fn();
      push(message, 'success');
      await load();
      setSelected(null);
      setNote('');
    } catch (e) {
      push((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const saveCentreHandler = async (input: CentreInput) => {
    setSavingCentre(true);
    try {
      await saveCentre(input, profile, centreForm.centre?.id);
      push(centreForm.centre ? 'Centre updated.' : 'Centre created.', 'success');
      setCentreForm({ open: false, centre: null });
      await load();
    } catch (e) {
      push((e as Error).message, 'error');
    } finally {
      setSavingCentre(false);
    }
  };

  const openRegs = async (c: Campaign) => {
    setRegOpen(c);
    setRegs((await listCampaignRegistrations(c.id)) as Reg[]);
  };

  const finishCampaign = async () => {
    if (!completeOpen) return;
    const kgValue = Number(completeKg.replace(',', '.'));
    if (!Number.isFinite(kgValue) || kgValue <= 0) {
      push('Enter a collected quantity above 0 kg.', 'error');
      return;
    }
    setBusy(true);
    try {
      const before = beforeFile ? await store.upload(await compressImage(beforeFile), 'campaigns') : null;
      const after = afterFile ? await store.upload(await compressImage(afterFile), 'campaigns') : null;
      await completeCampaign(completeOpen.id, { collected_kg: kgValue, before_image: before, after_image: after }, profile);
      push('Campaign completed and recorded.', 'success');
      setCompleteOpen(null);
      setCompleteKg('');
      setBeforeFile(null);
      setAfterFile(null);
      await load();
    } catch (e) {
      push((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const openMapLink = useMemo(() => (selected?.latitude ? `https://www.openstreetmap.org/?mlat=${selected.latitude}&mlon=${selected.longitude}#map=17/${selected.latitude}/${selected.longitude}` : null), [selected]);

  return (
    <div>
      <PageHeader title="Admin console" description="Moderate reports, verify centres, manage members and campaigns. Every action is written to the audit log." />

      <div className="mb-5 overflow-x-auto pb-1">
        <Tabs
          value={tab}
          onChange={setTab}
          tabs={[
            { value: 'overview', label: 'Overview' },
            { value: 'reports', label: `Reports (${pending.length})` },
            { value: 'users', label: `Users (${users.length})` },
            { value: 'centres', label: `Centres (${centres.length})` },
            { value: 'campaigns', label: 'Campaigns' },
            { value: 'volunteers', label: `Volunteers (${volunteers.filter((v) => v.status === 'pending').length})` },
            { value: 'audit', label: 'Audit log' },
          ]}
        />
      </div>

      {loading && (
        <div className="flex items-center justify-center gap-2 py-16 text-sm text-ink3">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading admin data…
        </div>
      )}

      {!loading && tab === 'overview' && (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Total users" value={num(users.length)} icon={Users} tone="ocean" hint={`${num(users.filter((u) => u.role === 'volunteer').length)} volunteers by role`} />
            <StatCard label="Reports" value={num(reports.length)} icon={ClipboardList} tone="sage" hint={`${num(pending.length)} need review`} />
            <StatCard label="Collected plastic" value={kg(collected)} icon={Weight} tone="mint" hint="From centre and campaign records" />
            <StatCard label="Verified centres" value={num(verifiedCentres.length)} icon={ShieldCheck} tone="amber" hint={`${num(centres.length - verifiedCentres.length)} awaiting verification`} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Resolved reports" value={num(resolved.length)} icon={CheckCircle2} tone="sage" />
            <StatCard label="Active volunteers" value={num(volunteers.filter((v) => v.status === 'approved').length)} icon={UserCheck} tone="lavender" />
            <StatCard label="Campaigns" value={num(campaigns.length)} icon={CalendarDays} tone="amber" hint={`${num(campaigns.filter((c) => c.status === 'completed').length)} completed`} />
            <StatCard label="Audit entries" value={num(audit.length)} icon={Activity} tone="coral" hint="Most recent 100" />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <section className="card card-pad">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-ink">Reports waiting for review</h2>
                <button onClick={() => setTab('reports')} className="text-xs text-mint hover:underline">
                  Open queue
                </button>
              </div>
              <div className="mt-3 space-y-1.5">
                {pending.length === 0 && <p className="py-4 text-xs text-ink3">No reports are waiting.</p>}
                {pending.slice(0, 5).map((r) => (
                  <button key={r.id} onClick={() => { setSelected(r); setTab('reports'); }} className="flex w-full items-center justify-between gap-2 rounded-lg border border-line/50 px-3 py-2 text-left hover:bg-raised/50">
                    <span className="min-w-0">
                      <span className="block truncate text-xs text-ink">{r.category}</span>
                      <span className="block truncate text-[10px] text-ink3">{r.code} · {r.reporter?.full_name ?? 'Member'}</span>
                    </span>
                    <span className="shrink-0 text-[11px] text-ocean">{kg(r.quantity_kg)}</span>
                  </button>
                ))}
              </div>
            </section>
            <section className="card card-pad">
              <h2 className="text-sm font-bold text-ink">Centres awaiting verification</h2>
              <div className="mt-3 space-y-1.5">
                {centres.filter((c) => !c.verified).length === 0 && <p className="py-4 text-xs text-ink3">Every centre is verified.</p>}
                {centres
                  .filter((c) => !c.verified)
                  .slice(0, 5)
                  .map((c) => (
                    <div key={c.id} className="flex items-center justify-between gap-2 rounded-lg border border-line/50 px-3 py-2">
                      <span className="min-w-0">
                        <span className="block truncate text-xs text-ink">{c.name}</span>
                        <span className="block truncate text-[10px] text-ink3">{c.city || c.address}</span>
                      </span>
                      <button onClick={() => act(() => setCentreVerified(c.id, true, profile), 'Centre verified.')} className="btn-secondary btn-sm" disabled={busy}>
                        Verify
                      </button>
                    </div>
                  ))}
              </div>
            </section>
          </div>
        </div>
      )}

      {!loading && tab === 'reports' && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <select className="input w-auto py-2" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as ReportStatus | '')}>
              <option value="">All statuses</option>
              {REPORT_STATUSES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
            <select className="input w-auto py-2" value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value as PlasticCategory | '')}>
              <option value="">All categories</option>
              {PLASTIC_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <span className="self-center text-xs text-ink3">{filteredReports.length} report(s)</span>
          </div>

          {filteredReports.length === 0 ? (
            <EmptyState icon={ClipboardList} title="No reports" description="Reports that match these filters appear here." />
          ) : (
            <div className="card table-wrap">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Report</th>
                    <th>Reporter</th>
                    <th>Category</th>
                    <th>Qty</th>
                    <th>Urgency</th>
                    <th>Status</th>
                    <th>Submitted</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {filteredReports.slice(0, 60).map((r) => (
                    <tr key={r.id}>
                      <td className="font-mono text-[11px] text-ink2">{r.code}</td>
                      <td className="text-xs">{r.reporter?.full_name ?? '—'}</td>
                      <td className="text-xs">{r.category}</td>
                      <td className="text-xs">{kg(r.quantity_kg)}</td>
                      <td>
                        <Badge tone={r.urgency === 'high' ? 'coral' : r.urgency === 'medium' ? 'amber' : 'mint'}>{r.urgency}</Badge>
                      </td>
                      <td>
                        <Badge tone={statusMeta(r.status).tone}>{statusMeta(r.status).label}</Badge>
                      </td>
                      <td className="text-[11px]">{dateShort(r.created_at)}</td>
                      <td>
                        <button onClick={() => { setSelected(r); setAssignCentre(r.centre_id ?? ''); }} className="btn-secondary btn-sm">
                          Review
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {!loading && tab === 'users' && (
        <div className="space-y-3">
          <div className="relative max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink3" />
            <input className="input pl-9" value={userQuery} onChange={(e) => setUserQuery(e.target.value)} placeholder="Search name, email or city" />
          </div>
          <div className="card table-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Member</th>
                  <th>City</th>
                  <th>Points</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {filteredUsers.map((u) => (
                  <tr key={u.id}>
                    <td>
                      <p className="text-xs font-medium text-ink">{u.full_name}</p>
                      <p className="text-[10px] text-ink3">{u.email}</p>
                    </td>
                    <td className="text-xs">{u.city || '—'}</td>
                    <td className="text-xs">{num(u.points)}</td>
                    <td>
                      <select
                        className="input w-auto py-1 text-xs"
                        value={u.role}
                        disabled={u.id === profile.id || busy}
                        onChange={(e) => act(() => setUserRole(u.id, e.target.value as Role, profile), 'Role updated.')}
                      >
                        {(Object.keys(ROLE_LABELS) as Role[]).map((r) => (
                          <option key={r} value={r}>
                            {ROLE_LABELS[r]}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>{u.suspended ? <Badge tone="coral">Suspended</Badge> : <Badge tone="mint">Active</Badge>}</td>
                    <td>
                      <button
                        className={u.suspended ? 'btn-secondary btn-sm' : 'btn-danger btn-sm'}
                        disabled={u.id === profile.id || busy}
                        onClick={() => act(() => setUserSuspended(u.id, !u.suspended, profile), u.suspended ? 'Account restored.' : 'Account suspended.')}
                      >
                        {u.suspended ? 'Restore' : 'Suspend'}
                      </button>
                    </td>
                  </tr>
                ))}
                {filteredUsers.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-xs text-ink3">
                      No members match this search.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {!loading && tab === 'centres' && (
        <div className="space-y-3">
          <div className="flex justify-end">
            <button onClick={() => setCentreForm({ open: true, centre: null })} className="btn-primary">
              <Plus className="h-4 w-4" /> Add centre
            </button>
          </div>
          {centres.length === 0 ? (
            <EmptyState icon={Building2} title="No recycling centres" description="Add a real, confirmed facility. Do not enter invented centres." action={<button onClick={() => setCentreForm({ open: true, centre: null })} className="btn-primary btn-sm">Add centre</button>} />
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {centres.map((c) => (
                <article key={c.id} className="card card-pad">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-ink">{c.name}</p>
                      <p className="text-[11px] text-ink3">{c.address}{c.pincode ? `, ${c.pincode}` : ''}</p>
                    </div>
                    <Badge tone={c.verified ? 'sage' : 'amber'}>{c.verified ? 'Verified' : 'Pending'}</Badge>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {c.materials.map((m) => (
                      <span key={m} className="chip">
                        {m}
                      </span>
                    ))}
                  </div>
                  <p className="mt-2 text-[11px] text-ink3">
                    {c.available ? 'Accepting collections' : 'Unavailable'} · {c.opening_hours || 'Hours not set'}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button onClick={() => setCentreForm({ open: true, centre: c })} className="btn-secondary btn-sm">
                      Edit
                    </button>
                    <button onClick={() => act(() => setCentreVerified(c.id, !c.verified, profile), c.verified ? 'Verification removed.' : 'Centre verified.')} className="btn-secondary btn-sm" disabled={busy}>
                      {c.verified ? 'Remove verification' : 'Verify'}
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {!loading && tab === 'campaigns' && (
        <div className="space-y-3">
          <div className="flex justify-end">
            <Link to="/app/campaigns" className="btn-secondary">
              <CalendarDays className="h-4 w-4" /> Create or browse campaigns
            </Link>
          </div>
          <div className="card table-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Campaign</th>
                  <th>Date</th>
                  <th>Registered</th>
                  <th>Collected</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {campaigns.map((c) => (
                  <tr key={c.id}>
                    <td className="text-xs font-medium text-ink">{c.title}</td>
                    <td className="text-[11px]">{dateTime(c.starts_at)}</td>
                    <td className="text-xs">{c.registered ?? 0}/{c.max_participants}</td>
                    <td className="text-xs">{kg(c.collected_kg || 0)}</td>
                    <td>
                      <Badge tone={c.status === 'completed' ? 'sage' : c.status === 'cancelled' ? 'coral' : 'amber'}>{c.status}</Badge>
                    </td>
                    <td className="space-x-2 whitespace-nowrap">
                      <button onClick={() => openRegs(c)} className="btn-secondary btn-sm">
                        Registrations
                      </button>
                      {c.status === 'upcoming' && (
                        <button onClick={() => setCompleteOpen(c)} className="btn-primary btn-sm">
                          Complete
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
                {campaigns.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-xs text-ink3">
                      No campaigns yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {!loading && tab === 'volunteers' && (
        <div className="card table-wrap">
          <table className="tbl">
            <thead>
              <tr>
                <th>Volunteer</th>
                <th>Area</th>
                <th>Activities</th>
                <th>Availability</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {volunteers.map((v) => (
                <tr key={v.id}>
                  <td>
                    <p className="text-xs text-ink">{v.full_name}</p>
                    <p className="text-[10px] text-ink3">{v.email}</p>
                  </td>
                  <td className="text-xs">{v.area}</td>
                  <td className="text-[11px]">{v.activities.join(', ')}</td>
                  <td className="text-xs">{v.availability}</td>
                  <td>
                    <Badge tone={v.status === 'approved' ? 'sage' : v.status === 'pending' ? 'amber' : 'coral'}>{v.status}</Badge>
                  </td>
                  <td className="space-x-2 whitespace-nowrap">
                    {v.status !== 'approved' && (
                      <button onClick={() => act(() => setVolunteerStatus(v.id, 'approved', profile), 'Volunteer approved.')} className="btn-primary btn-sm" disabled={busy}>
                        Approve
                      </button>
                    )}
                    {v.status !== 'rejected' && (
                      <button onClick={() => act(() => setVolunteerStatus(v.id, 'rejected', profile), 'Application rejected.')} className="btn-danger btn-sm" disabled={busy}>
                        Reject
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {volunteers.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-xs text-ink3">
                    No volunteer applications yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {!loading && tab === 'audit' && (
        <div className="card table-wrap">
          <table className="tbl">
            <thead>
              <tr>
                <th>When</th>
                <th>Actor</th>
                <th>Action</th>
                <th>Entity</th>
                <th>Details</th>
              </tr>
            </thead>
            <tbody>
              {audit.map((a) => (
                <tr key={a.id}>
                  <td className="whitespace-nowrap text-[11px]">{dateTime(a.created_at)}</td>
                  <td className="text-xs">{a.actor_name}</td>
                  <td className="font-mono text-[11px] text-ink2">{a.action}</td>
                  <td className="text-[11px]">{a.entity}</td>
                  <td className="text-[11px]">{a.details || '—'}</td>
                </tr>
              ))}
              {audit.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-xs text-ink3">
                    No audit entries yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* report review modal */}
      <Modal open={Boolean(selected)} onClose={() => setSelected(null)} title={selected ? `Report ${selected.code}` : ''} wide>
        {selected && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <Badge tone={statusMeta(selected.status).tone}>{statusMeta(selected.status).label}</Badge>
              <span className="chip">{selected.category}</span>
              <span className="chip">{kg(selected.quantity_kg)}</span>
              <span className="chip capitalize">{selected.urgency} urgency</span>
              <span className="chip">{selected.reporter?.full_name ?? 'Member'}</span>
            </div>
            <div className="grid gap-3 text-xs sm:grid-cols-2">
              <p className="text-ink2">
                <span className="block text-[10px] uppercase tracking-wide text-ink3">Location</span>
                {selected.address}
                {openMapLink && (
                  <a href={openMapLink} target="_blank" rel="noreferrer" className="ml-2 text-ocean hover:underline">
                    Map
                  </a>
                )}
              </p>
              <p className="text-ink2">
                <span className="block text-[10px] uppercase tracking-wide text-ink3">Submitted</span>
                {dateTime(selected.created_at)}
              </p>
            </div>
            <p className="rounded-lg border border-line/60 bg-bg/40 px-3 py-2 text-xs leading-relaxed text-ink2">{selected.description || 'No description.'}</p>
            {selected.images.length > 0 && (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {selected.images.map((src, i) => (
                  <a key={i} href={src} target="_blank" rel="noreferrer" className="aspect-square overflow-hidden rounded-lg border border-line">
                    <img src={src} alt={`Report photo ${i + 1}`} className="h-full w-full object-cover" />
                  </a>
                ))}
              </div>
            )}

            <div className="border-t border-line/60 pt-3">
              <Field label="Moderation note (sent to the reporter)">
                <textarea className="input min-h-[64px]" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Reason or next step…" />
              </Field>
              <div className="mt-3 flex flex-wrap gap-2">
                {(['under_review', 'approved', 'rejected', 'collected', 'resolved'] as ReportStatus[]).map((s) => (
                  <button
                    key={s}
                    className={s === 'rejected' ? 'btn-danger btn-sm' : 'btn-secondary btn-sm'}
                    disabled={busy || selected.status === s}
                    onClick={() => act(() => setReportStatus(selected.id, s, profile, note), `Report marked ${s.replace('_', ' ')}.`)}
                  >
                    {s === 'rejected' ? <XCircle className="h-3.5 w-3.5" /> : <CheckCircle2 className="h-3.5 w-3.5" />} {statusMeta(s).label}
                  </button>
                ))}
              </div>
              <div className="mt-3 rounded-xl border border-line/60 bg-bg/40 p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-ink3">Assign collection</p>
                <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                  <select className="input" value={assignCentre} onChange={(e) => setAssignCentre(e.target.value)}>
                    <option value="">Choose a verified centre</option>
                    {verifiedCentres.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} — {c.city}
                      </option>
                    ))}
                  </select>
                  <button
                    className="btn-primary shrink-0"
                    disabled={busy || !assignCentre}
                    onClick={() => act(() => assignReportToCentre(selected.id, assignCentre, profile, note), 'Collection assigned.')}
                  >
                    Assign
                  </button>
                </div>
                {verifiedCentres.length === 0 && <p className="mt-2 text-[11px] text-amber">Verify a centre first. Only verified centres can receive tasks.</p>}
              </div>
              <div className="mt-3 flex justify-end">
                <button
                  className="btn-danger btn-sm"
                  disabled={busy}
                  onClick={() => act(() => deleteReport(selected.id, profile), 'Report deleted.')}
                >
                  <Trash2 className="h-3.5 w-3.5" /> Delete report
                </button>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* centre form modal */}
      <Modal open={centreForm.open} onClose={() => setCentreForm({ open: false, centre: null })} title={centreForm.centre ? 'Edit centre' : 'Add recycling centre'} wide>
        {centreForm.open && (
          <CentreForm
            initial={centreForm.centre}
            managers={managers}
            canVerify
            saving={savingCentre}
            onSubmit={saveCentreHandler}
            onCancel={() => setCentreForm({ open: false, centre: null })}
          />
        )}
      </Modal>

      {/* registrations modal */}
      <Modal open={Boolean(regOpen)} onClose={() => setRegOpen(null)} title={regOpen ? `Registrations · ${regOpen.title}` : ''} wide>
        <div className="space-y-2">
          {regs.length === 0 && <p className="py-4 text-center text-xs text-ink3">No registrations yet.</p>}
          {regs.map((r) => (
            <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line/60 px-3 py-2">
              <div className="min-w-0">
                <p className="text-xs text-ink">{r.full_name}</p>
                <p className="text-[10px] text-ink3">{r.email} · {r.status}</p>
              </div>
              <div className="flex gap-2">
                <button className="btn-primary btn-sm" disabled={busy} onClick={() => act(async () => { await setAttendance(r.id, 'attended', profile); setRegs((await listCampaignRegistrations(regOpen!.id)) as Reg[]); }, 'Attendance verified.')}>
                  Attended
                </button>
                <button className="btn-secondary btn-sm" disabled={busy} onClick={() => act(async () => { await setAttendance(r.id, 'no_show', profile); setRegs((await listCampaignRegistrations(regOpen!.id)) as Reg[]); }, 'Marked as no-show.')}>
                  No show
                </button>
              </div>
            </div>
          ))}
        </div>
      </Modal>

      {/* complete campaign modal */}
      <Modal
        open={Boolean(completeOpen)}
        onClose={() => setCompleteOpen(null)}
        title={completeOpen ? `Complete · ${completeOpen.title}` : ''}
        footer={
          <>
            <button className="btn-ghost" onClick={() => setCompleteOpen(null)}>
              Cancel
            </button>
            <button className="btn-primary" onClick={finishCampaign} disabled={busy}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" />} Save result
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label="Plastic collected (kg)" hint="Weigh the bags. Do not estimate.">
            <input className="input" inputMode="decimal" value={completeKg} onChange={(e) => setCompleteKg(e.target.value)} />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Before photo">
              <input type="file" accept="image/*" className="input py-1.5 text-xs" onChange={(e) => setBeforeFile(e.target.files?.[0] ?? null)} />
            </Field>
            <Field label="After photo">
              <input type="file" accept="image/*" className="input py-1.5 text-xs" onChange={(e) => setAfterFile(e.target.files?.[0] ?? null)} />
            </Field>
          </div>
          <p className="text-[11px] text-ink3">
            <Coins className="mr-1 inline h-3 w-3" /> Attended volunteers already keep their campaign points. This figure adds to collected totals.
          </p>
        </div>
      </Modal>
    </div>
  );
}
