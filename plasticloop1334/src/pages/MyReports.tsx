import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ClipboardList, ImageOff, Loader2, MapPin, PlusCircle, Trash2 } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { listReports, withdrawReport } from '../lib/store';
import { REPORT_STATUSES, type ReportStatus, type WasteReport } from '../lib/types';
import { dateTime, kg, statusMeta } from '../lib/utils';
import { Badge, EmptyState, Modal, PageHeader, useToast } from '../components/ui';

export default function MyReports() {
  const { profile } = useAuth();
  const { push } = useToast();
  const [rows, setRows] = useState<WasteReport[]>([]);
  const [filter, setFilter] = useState<'all' | ReportStatus>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<WasteReport | null>(null);

  const load = async () => {
    if (!profile) return;
    setError('');
    try {
      setRows(await listReports({ userId: profile.id }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile]);

  if (!profile) return null;
  const visible = filter === 'all' ? rows : rows.filter((r) => r.status === filter);

  const withdraw = async () => {
    if (!confirmId) return;
    setBusy(true);
    try {
      await withdrawReport(confirmId, profile.id);
      setConfirmId(null);
      push('Report withdrawn.', 'success');
      await load();
    } catch (e) {
      push((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="My reports"
        description="Track every report you submitted and its current status."
        actions={
          <Link to="/app/report" className="btn-primary">
            <PlusCircle className="h-4 w-4" /> New report
          </Link>
        }
      />

      <div className="mb-4 flex flex-wrap gap-1.5">
        <button onClick={() => setFilter('all')} className={`chip ${filter === 'all' ? 'border-sage/40 bg-sage/10 text-sage' : ''}`}>
          All ({rows.length})
        </button>
        {REPORT_STATUSES.map((s) => {
          const count = rows.filter((r) => r.status === s.value).length;
          if (!count) return null;
          return (
            <button key={s.value} onClick={() => setFilter(s.value)} className={`chip ${filter === s.value ? 'border-sage/40 bg-sage/10 text-sage' : ''}`}>
              {s.label} ({count})
            </button>
          );
        })}
      </div>

      {error && <p className="mb-4 rounded-xl border border-coral/30 bg-coral/10 px-4 py-3 text-sm text-coral">{error}</p>}
      {loading ? (
        <div className="flex items-center justify-center gap-2 py-16 text-sm text-ink3">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading reports…
        </div>
      ) : visible.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="Nothing here yet"
          description="Reports you submit appear here. Each one gets a unique ID and a live status."
          action={<Link to="/app/report" className="btn-primary btn-sm">Report waste</Link>}
        />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {visible.map((r) => (
            <article key={r.id} className="card overflow-hidden">
              <div className="flex gap-3 p-4">
                <div className="h-20 w-20 shrink-0 overflow-hidden rounded-xl border border-line bg-raised">
                  {r.images[0] ? (
                    <img src={r.images[0]} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <div className="grid h-full place-items-center text-ink3">
                      <ImageOff className="h-5 w-5" />
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-ink">{r.category}</p>
                      <p className="font-mono text-[11px] text-ink3">{r.code}</p>
                    </div>
                    <Badge tone={statusMeta(r.status).tone}>{statusMeta(r.status).label}</Badge>
                  </div>
                  <p className="mt-1.5 flex items-center gap-1 truncate text-[11px] text-ink2">
                    <MapPin className="h-3 w-3 shrink-0 text-ink3" /> {r.address}
                  </p>
                  <p className="mt-0.5 text-[11px] text-ink3">
                    {kg(r.quantity_kg)} · {r.urgency} urgency · {dateTime(r.created_at)}
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-between border-t border-line/60 px-4 py-2.5">
                <button onClick={() => setOpen(r)} className="text-xs text-mint hover:underline">
                  View details
                </button>
                {['submitted', 'under_review', 'rejected'].includes(r.status) && (
                  <button onClick={() => setConfirmId(r.id)} className="inline-flex items-center gap-1 text-xs text-coral hover:underline">
                    <Trash2 className="h-3 w-3" /> Withdraw
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      <Modal open={Boolean(open)} onClose={() => setOpen(null)} title={open ? open.code : ''} wide>
        {open && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={statusMeta(open.status).tone}>{statusMeta(open.status).label}</Badge>
              <span className="chip">{open.category}</span>
              <span className="chip">{kg(open.quantity_kg)}</span>
              <span className="chip capitalize">{open.urgency} urgency</span>
            </div>
            {(open.images?.length ?? 0) > 0 && (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {open.images.map((src, i) => (
                  <a key={i} href={src} target="_blank" rel="noreferrer" className="aspect-square overflow-hidden rounded-xl border border-line">
                    <img src={src} alt={`Report photo ${i + 1}`} className="h-full w-full object-cover" />
                  </a>
                ))}
              </div>
            )}
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-[11px] uppercase tracking-wide text-ink3">Location</dt>
                <dd className="mt-0.5 text-ink2">{open.address}</dd>
              </div>
              <div>
                <dt className="text-[11px] uppercase tracking-wide text-ink3">Coordinates</dt>
                <dd className="mt-0.5 font-mono text-xs text-ink2">{open.latitude != null && open.longitude != null ? `${open.latitude}, ${open.longitude}` : 'Not set'}</dd>
              </div>
              <div>
                <dt className="text-[11px] uppercase tracking-wide text-ink3">Submitted</dt>
                <dd className="mt-0.5 text-ink2">{dateTime(open.created_at)}</dd>
              </div>
              <div>
                <dt className="text-[11px] uppercase tracking-wide text-ink3">Last update</dt>
                <dd className="mt-0.5 text-ink2">{dateTime(open.updated_at)}</dd>
              </div>
            </dl>
            <div>
              <p className="text-[11px] uppercase tracking-wide text-ink3">Description</p>
              <p className="mt-0.5 text-sm leading-relaxed text-ink2">{open.description || 'No description added.'}</p>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(confirmId)}
        onClose={() => setConfirmId(null)}
        title="Withdraw this report?"
        footer={
          <>
            <button className="btn-ghost" onClick={() => setConfirmId(null)}>
              Keep report
            </button>
            <button className="btn-danger" onClick={withdraw} disabled={busy}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" />} Withdraw report
            </button>
          </>
        }
      >
        <p className="text-sm text-ink2">The report and its photographs are removed. This cannot be undone. Reports already assigned to a centre cannot be withdrawn.</p>
      </Modal>
    </div>
  );
}
