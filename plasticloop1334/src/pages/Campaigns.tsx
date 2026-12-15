import { useEffect, useState } from 'react';
import { CalendarDays, CheckCircle2, Clock, Loader2, MapPin, Plus, Users } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { cancelCampaignRegistration, listCampaigns, registerForCampaign, saveCampaign } from '../lib/store';
import type { Campaign } from '../lib/types';
import { dateTime, kg, num } from '../lib/utils';
import { Badge, EmptyState, Field, Modal, PageHeader, Progress, Tabs, useToast } from '../components/ui';

export default function Campaigns() {
  const { profile } = useAuth();
  const { push } = useToast();
  const [rows, setRows] = useState<Campaign[]>([]);
  const [tab, setTab] = useState<'upcoming' | 'completed' | 'cancelled'>('upcoming');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({ title: '', description: '', starts_at: '', meeting_point: '', max_participants: '30', points: '25', latitude: '', longitude: '' });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const load = async () => {
    try {
      setRows(await listCampaigns());
    } catch (e) {
      push((e as Error).message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!profile) return null;

  const toggle = async (c: Campaign) => {
    setBusyId(c.id);
    try {
      if (c.mine) {
        await cancelCampaignRegistration(c.id, profile.id);
        push('Registration cancelled.', 'success');
      } else {
        await registerForCampaign(c.id, profile.id);
        push('You are registered. The details are in Notifications.', 'success');
      }
      await load();
    } catch (e) {
      push((e as Error).message, 'error');
    } finally {
      setBusyId(null);
    }
  };

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await saveCampaign(
        {
          title: form.title,
          description: form.description,
          starts_at: form.starts_at,
          meeting_point: form.meeting_point,
          max_participants: Number(form.max_participants),
          points: Number(form.points),
          latitude: form.latitude ? Number(form.latitude) : null,
          longitude: form.longitude ? Number(form.longitude) : null,
        },
        profile,
      );
      setCreateOpen(false);
      setForm({ title: '', description: '', starts_at: '', meeting_point: '', max_participants: '30', points: '25', latitude: '', longitude: '' });
      push('Campaign created.', 'success');
      await load();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const visible = rows.filter((c) => c.status === tab);

  return (
    <div>
      <PageHeader
        title="Community campaigns"
        description="Clean-up drives and recycling events. Registration is free and attendance is verified by the organiser."
        actions={
          profile.role === 'admin' ? (
            <button onClick={() => setCreateOpen(true)} className="btn-primary">
              <Plus className="h-4 w-4" /> New campaign
            </button>
          ) : undefined
        }
      />

      <div className="mb-4">
        <Tabs
          value={tab}
          onChange={setTab}
          tabs={[
            { value: 'upcoming', label: `Upcoming (${rows.filter((c) => c.status === 'upcoming').length})` },
            { value: 'completed', label: `Completed (${rows.filter((c) => c.status === 'completed').length})` },
            { value: 'cancelled', label: 'Cancelled' },
          ]}
        />
      </div>

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-16 text-sm text-ink3">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading campaigns…
        </div>
      ) : visible.length === 0 ? (
        <EmptyState
          icon={CalendarDays}
          title={tab === 'upcoming' ? 'No upcoming campaigns' : 'Nothing here'}
          description={
            tab === 'upcoming'
              ? 'There are no scheduled clean-ups right now. Administrators can create a campaign from this page.'
              : 'Completed and cancelled campaigns appear here.'
          }
        />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {visible.map((c) => {
            const full = (c.registered ?? 0) >= c.max_participants;
            return (
              <article key={c.id} className="card card-pad">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="text-sm font-bold text-ink">{c.title}</h2>
                  <Badge tone={c.status === 'completed' ? 'sage' : c.status === 'cancelled' ? 'coral' : 'amber'}>{c.status}</Badge>
                </div>
                <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-ink2">{c.description}</p>
                <div className="mt-3 space-y-1.5 text-[11px] text-ink3">
                  <p className="flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5" /> {dateTime(c.starts_at)}
                  </p>
                  <p className="flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5" /> {c.meeting_point}
                  </p>
                  <p className="flex items-center gap-1.5">
                    <Users className="h-3.5 w-3.5" /> {c.registered ?? 0} / {c.max_participants} registered
                  </p>
                </div>
                <div className="mt-2">
                  <Progress value={((c.registered ?? 0) / Math.max(1, c.max_participants)) * 100} tone="amber" />
                </div>

                {c.status === 'upcoming' && (
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                    <span className="chip">{c.points} points on verified attendance</span>
                    {c.my_status === 'attended' ? (
                      <Badge tone="sage">Attendance verified</Badge>
                    ) : new Date(c.starts_at).getTime() < Date.now() ? (
                      <Badge tone="neutral">Already started</Badge>
                    ) : (
                      <button onClick={() => toggle(c)} disabled={busyId === c.id || (!c.mine && full)} className={c.mine ? 'btn-secondary btn-sm' : 'btn-primary btn-sm'}>
                        {busyId === c.id && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                        {c.mine ? 'Cancel registration' : full ? 'Full' : 'Register'}
                      </button>
                    )}
                  </div>
                )}

                {c.status === 'completed' && (
                  <div className="mt-4 rounded-xl border border-line/60 bg-bg/40 px-3 py-2.5">
                    <p className="flex items-center gap-1.5 text-xs text-sage">
                      <CheckCircle2 className="h-3.5 w-3.5" /> {kg(c.collected_kg)} collected
                    </p>
                    {(c.before_image || c.after_image) && (
                      <div className="mt-2 grid grid-cols-2 gap-2">
                        {c.before_image && (
                          <a href={c.before_image} target="_blank" rel="noreferrer" className="overflow-hidden rounded-lg border border-line">
                            <img src={c.before_image} alt="Before the clean-up" className="h-20 w-full object-cover" />
                          </a>
                        )}
                        {c.after_image && (
                          <a href={c.after_image} target="_blank" rel="noreferrer" className="overflow-hidden rounded-lg border border-line">
                            <img src={c.after_image} alt="After the clean-up" className="h-20 w-full object-cover" />
                          </a>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      <p className="mt-6 text-[11px] text-ink3">
        Completed: {num(rows.filter((c) => c.status === 'completed').length)} · Collected through campaigns:{' '}
        {kg(rows.filter((c) => c.status === 'completed').reduce((s, c) => s + Number(c.collected_kg || 0), 0))}
      </p>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create a campaign" wide>
        <form onSubmit={create} className="space-y-3" noValidate>
          <Field label="Title">
            <input className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Riverside clean-up drive" />
          </Field>
          <Field label="Description">
            <textarea className="input min-h-[80px]" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="What will the group do? What should volunteers bring?" />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Date and time">
              <input className="input" type="datetime-local" value={form.starts_at} onChange={(e) => setForm({ ...form, starts_at: e.target.value })} />
            </Field>
            <Field label="Meeting point">
              <input className="input" value={form.meeting_point} onChange={(e) => setForm({ ...form, meeting_point: e.target.value })} placeholder="Main gate, City Park" />
            </Field>
            <Field label="Maximum participants">
              <input className="input" type="number" min={1} value={form.max_participants} onChange={(e) => setForm({ ...form, max_participants: e.target.value })} />
            </Field>
            <Field label="Points for attendance">
              <input className="input" type="number" min={0} max={100} value={form.points} onChange={(e) => setForm({ ...form, points: e.target.value })} />
            </Field>
            <Field label="Latitude (optional)">
              <input className="input" value={form.latitude} onChange={(e) => setForm({ ...form, latitude: e.target.value })} placeholder="18.5204" />
            </Field>
            <Field label="Longitude (optional)">
              <input className="input" value={form.longitude} onChange={(e) => setForm({ ...form, longitude: e.target.value })} placeholder="73.8567" />
            </Field>
          </div>
          {error && <p className="rounded-lg border border-coral/30 bg-coral/10 px-3 py-2 text-xs text-coral">{error}</p>}
          <div className="flex justify-end gap-2 pt-1">
            <button type="button" className="btn-ghost" onClick={() => setCreateOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" />} Create campaign
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
