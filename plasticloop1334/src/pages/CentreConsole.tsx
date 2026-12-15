import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Building2, CheckCircle2, Loader2, MapPin, PackageCheck, Truck, Weight } from 'lucide-react';
import { useAuth } from '../lib/auth';
import {
  listAssignments,
  listCentres,
  listReports,
  recordCollection,
  saveCentre,
  setCentreAvailability,
  updateAssignmentStatus,
  store,
  type CentreInput,
} from '../lib/store';
import type { CollectionAssignment, RecyclingCentre, WasteReport } from '../lib/types';
import { kg, dateShort, statusMeta } from '../lib/utils';
import { Badge, EmptyState, Field, Modal, PageHeader, StatCard, useToast } from '../components/ui';
import CentreForm from '../components/CentreForm';

export default function CentreConsole() {
  const { profile } = useAuth();
  const { push } = useToast();
  const [centres, setCentres] = useState<RecyclingCentre[]>([]);
  const [assignments, setAssignments] = useState<CollectionAssignment[]>([]);
  const [reports, setReports] = useState<WasteReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [recording, setRecording] = useState<CollectionAssignment | null>(null);
  const [quantity, setQuantity] = useState('');
  const [busy, setBusy] = useState(false);

  const load = async () => {
    if (!profile) return;
    try {
      const [allCentres, allReports] = await Promise.all([listCentres(), listReports()]);
      const mine = allCentres.filter((c) => c.manager_id === profile.id);
      setCentres(mine);
      setReports(allReports);
      if (mine.length > 0) {
        const lists = await Promise.all(mine.map((c) => listAssignments(c.id)));
        setAssignments(lists.flat());
      }
    } catch (e) {
      push((e as Error).message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile]);

  if (!profile) return null;

  const centre = centres[0];
  const reportById = new Map(reports.map((r) => [r.id, r]));
  const openTasks = assignments.filter((a) => a.status !== 'completed' && a.status !== 'cancelled');
  const openKg = openTasks.reduce((s, a) => s + Number(reportById.get(a.report_id)?.quantity_kg ?? 0), 0);

  const save = async (input: CentreInput) => {
    if (!centre) return;
    setSaving(true);
    try {
      await saveCentre({ ...input, verified: centre.verified }, profile, centre.id);
      push('Centre details updated.', 'success');
      setEditing(false);
      await load();
    } catch (e) {
      push((e as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const toggleAvailability = async () => {
    if (!centre) return;
    try {
      await setCentreAvailability(centre.id, !centre.available, profile);
      push(centre.available ? 'Centre marked unavailable.' : 'Centre marked available.', 'success');
      await load();
    } catch (e) {
      push((e as Error).message, 'error');
    }
  };

  const advance = async (a: CollectionAssignment, status: CollectionAssignment['status']) => {
    setBusy(true);
    try {
      await updateAssignmentStatus(a.id, status, profile);
      await load();
    } catch (e) {
      push((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const record = async () => {
    if (!recording || !centre) return;
    const report = reportById.get(recording.report_id);
    setBusy(true);
    try {
      await recordCollection(
        {
          report_id: recording.report_id,
          centre_id: centre.id,
          quantity_kg: Number(quantity),
          category: report?.category ?? null,
          recorded_by: profile.id,
        },
        profile,
      );
      await updateAssignmentStatus(recording.id, 'completed', profile);
      push('Collection recorded and report marked as collected.', 'success');
      setRecording(null);
      setQuantity('');
      await load();
    } catch (e) {
      push((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 py-16 text-sm text-ink3">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading your centre…
      </div>
    );
  }

  if (!centre) {
    return (
      <div>
        <PageHeader title="My centre" description="Manage your recycling centre, collection tasks and recorded quantities." />
        <EmptyState
          icon={Building2}
          title="No centre is assigned to you"
          description="An administrator must create the centre and select your account as its manager. Ask an admin to update the centre record."
          action={
            profile.role === 'admin' ? (
              <Link to="/app/admin" className="btn-primary btn-sm">
                Open admin console
              </Link>
            ) : undefined
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={centre.name}
        description={`${centre.address}${centre.pincode ? `, ${centre.pincode}` : ''}`}
        actions={
          <>
            <button onClick={toggleAvailability} className={centre.available ? 'btn-secondary' : 'btn-primary'}>
              {centre.available ? 'Mark unavailable' : 'Mark available'}
            </button>
            <button onClick={() => setEditing(true)} className="btn-primary">
              Edit details
            </button>
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Open tasks" value={openTasks.length} icon={Truck} tone="ocean" />
        <StatCard label="Plastic in open tasks" value={kg(openKg)} icon={Weight} tone="amber" />
        <StatCard label="Verification" value={centre.verified ? 'Verified' : 'Pending'} icon={CheckCircle2} tone={centre.verified ? 'sage' : 'coral'} />
      </div>

      <div className="flex flex-wrap items-center gap-2 text-xs text-ink3">
        <Badge tone={centre.verified ? 'sage' : 'amber'}>{centre.verified ? 'Listed publicly as verified' : 'Hidden from the public map'}</Badge>
        <span className="flex items-center gap-1">
          <MapPin className="h-3 w-3" /> {centre.latitude}, {centre.longitude}
        </span>
        <span>{centre.materials.join(', ')}</span>
      </div>

      <section className="card">
        <div className="border-b border-line/60 px-5 py-3">
          <h2 className="text-sm font-bold text-ink">Collection tasks</h2>
          <p className="mt-0.5 text-xs text-ink3">Accept a task, then record the weighed quantity when the plastic arrives.</p>
        </div>
        {assignments.length === 0 ? (
          <div className="p-5">
            <EmptyState icon={Truck} title="No collection tasks" description="An administrator assigns approved reports to your centre. Tasks appear here." />
          </div>
        ) : (
          <ul className="divide-y divide-line/50">
            {assignments.map((a) => {
              const report = reportById.get(a.report_id);
              return (
                <li key={a.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-mono text-[11px] text-ink3">{report?.code ?? a.report_id.slice(0, 8)}</p>
                      <Badge tone={a.status === 'completed' ? 'sage' : a.status === 'in_progress' ? 'lavender' : 'ocean'}>{a.status.replace('_', ' ')}</Badge>
                      {report && <Badge tone={statusMeta(report.status).tone}>{statusMeta(report.status).label}</Badge>}
                    </div>
                    <p className="mt-1 text-sm text-ink">{report?.category ?? 'Plastic collection'} · {kg(report?.quantity_kg ?? 0)}</p>
                    <p className="text-[11px] text-ink3">{report?.address ?? 'Location unavailable'} · {dateShort(a.created_at)}</p>
                    {a.note && <p className="mt-1 text-[11px] text-ink2">Note: {a.note}</p>}
                    {report?.images?.[0] && (
                      <a href={report.images[0]} target="_blank" rel="noreferrer" className="mt-2 inline-block">
                        <img src={report.images[0]} alt="Reported waste" className="h-16 w-16 rounded-lg border border-line object-cover" />
                      </a>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {a.status === 'pending' && (
                      <button className="btn-secondary btn-sm" disabled={busy} onClick={() => advance(a, 'accepted')}>
                        Accept
                      </button>
                    )}
                    {(a.status === 'accepted' || a.status === 'pending') && (
                      <button className="btn-secondary btn-sm" disabled={busy} onClick={() => advance(a, 'in_progress')}>
                        Start collection
                      </button>
                    )}
                    {a.status !== 'completed' && (
                      <button className="btn-primary btn-sm" onClick={() => { setRecording(a); setQuantity(String(report?.quantity_kg ?? '')); }}>
                        <PackageCheck className="h-3.5 w-3.5" /> Record
                      </button>
                    )}
                    {a.status === 'completed' && <span className="text-[11px] text-mint">Completed</span>}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <Modal open={editing} onClose={() => setEditing(false)} title="Edit centre details" wide>
        {editing && (
          <CentreForm
            initial={centre}
            managers={[{ id: profile.id, full_name: profile.full_name, email: profile.email }]}
            canVerify={false}
            saving={saving}
            onSubmit={save}
            onCancel={() => setEditing(false)}
          />
        )}
      </Modal>

      <Modal
        open={Boolean(recording)}
        onClose={() => setRecording(null)}
        title="Record collected plastic"
        footer={
          <>
            <button className="btn-ghost" onClick={() => setRecording(null)}>
              Cancel
            </button>
            <button className="btn-primary" onClick={record} disabled={busy}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" />} Save record
            </button>
          </>
        }
      >
        <Field label="Weighed quantity (kg)" hint="Use the scale reading. The report is marked as collected and the reporter is notified.">
          <input className="input" inputMode="decimal" value={quantity} onChange={(e) => setQuantity(e.target.value)} />
        </Field>
        <p className="mt-3 text-[11px] leading-relaxed text-ink3">
          Points go to your account for verified collection. Only one record per task is used for the impact dashboard.
        </p>
      </Modal>
    </div>
  );
}
