import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, Download, KeyRound, Loader2, Trash2 } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { backendMode, listPoints, listReports, store } from '../lib/store';
import { downloadCsv, dateTime } from '../lib/utils';
import { Field, Modal, PageHeader, useToast } from '../components/ui';

export default function Settings() {
  const { profile, signOut } = useAuth();
  const { push } = useToast();
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteText, setDeleteText] = useState('');
  const [deleting, setDeleting] = useState(false);

  if (!profile) return null;

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 8) return push('Use at least 8 characters.', 'error');
    if (password !== confirm) return push('The two passwords do not match.', 'error');
    setSaving(true);
    try {
      await store.updatePassword(password);
      setPassword('');
      setConfirm('');
      push('Password updated.', 'success');
    } catch (err) {
      push((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const exportData = async () => {
    try {
      const [reports, points] = await Promise.all([listReports({ userId: profile.id }), listPoints(profile.id)]);
      const rows: (string | number)[][] = [
        ['PlasticLoop data export', profile.email],
        [],
        ['Report ID', 'Category', 'Quantity kg', 'Status', 'Location', 'Submitted'],
        ...reports.map((r) => [r.code, r.category, r.quantity_kg, r.status, r.address, dateTime(r.created_at)]),
        [],
        ['Points', 'Reason', 'Date'],
        ...points.map((p) => [p.amount, p.reason, dateTime(p.created_at)]),
      ];
      downloadCsv(`plasticloop-my-data-${new Date().toISOString().slice(0, 10)}.csv`, rows);
      push('Your data was downloaded.', 'success');
    } catch (err) {
      push((err as Error).message, 'error');
    }
  };

  const deleteAccount = async () => {
    if (deleteText !== 'DELETE') return push('Type DELETE to confirm.', 'error');
    setDeleting(true);
    try {
      await store.deleteAccount();
      await signOut();
      navigate('/', { replace: true });
    } catch (err) {
      push((err as Error).message, 'error');
      setDeleting(false);
    }
  };

  return (
    <div className="max-w-3xl">
      <PageHeader title="Settings" description="Password, data export and account removal." />

      <div className="space-y-4">
        <section className="card card-pad">
          <h2 className="flex items-center gap-2 text-sm font-bold text-ink">
            <KeyRound className="h-4 w-4 text-mint" /> Change password
          </h2>
          <form onSubmit={changePassword} className="mt-3 grid gap-3 sm:grid-cols-2">
            <Field label="New password" hint="At least 8 characters.">
              <input className="input" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
            </Field>
            <Field label="Confirm new password">
              <input className="input" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
            </Field>
            <div className="sm:col-span-2">
              <button className="btn-primary" disabled={saving}>
                {saving && <Loader2 className="h-4 w-4 animate-spin" />} Update password
              </button>
            </div>
          </form>
          {backendMode === 'supabase' && <p className="mt-2 text-[11px] text-ink3">Supabase applies its own password strength rules.</p>}
        </section>

        <section className="card card-pad">
          <h2 className="flex items-center gap-2 text-sm font-bold text-ink">
            <Download className="h-4 w-4 text-ocean" /> Your data
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-ink2">Download your reports and point history as a CSV file.</p>
          <button onClick={exportData} className="btn-secondary mt-3">
            <Download className="h-4 w-4" /> Export my data
          </button>
        </section>

        <section className="card card-pad border-coral/25">
          <h2 className="flex items-center gap-2 text-sm font-bold text-coral">
            <AlertTriangle className="h-4 w-4" /> Delete account
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-ink2">
            This removes your profile, reports, points and registrations. Audit records keep the action history without your personal details. This cannot be undone.
          </p>
          <button onClick={() => setDeleteOpen(true)} className="btn-danger mt-3">
            <Trash2 className="h-4 w-4" /> Delete my account
          </button>
        </section>

        <p className="text-[11px] leading-relaxed text-ink3">
          Workspace mode: {backendMode === 'local' ? 'local browser storage' : 'Supabase (RLS enforced in the database)'}. For production, make regular database backups
          with <code className="rounded bg-raised px-1">supabase db dump</code>.
        </p>
      </div>

      <Modal
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title="Delete your account?"
        footer={
          <>
            <button className="btn-ghost" onClick={() => setDeleteOpen(false)}>
              Cancel
            </button>
            <button className="btn-danger" onClick={deleteAccount} disabled={deleting}>
              {deleting && <Loader2 className="h-4 w-4 animate-spin" />} Delete permanently
            </button>
          </>
        }
      >
        <p className="text-sm text-ink2">Type DELETE in the box to confirm.</p>
        <input className="input mt-3" value={deleteText} onChange={(e) => setDeleteText(e.target.value)} placeholder="DELETE" />
      </Modal>
    </div>
  );
}
