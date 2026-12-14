import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Loader2, Recycle } from 'lucide-react';
import { Field } from '../components/ui';
import { isEmail } from '../lib/utils';
import { backendMode, store } from '../lib/store';
import { useAuth } from '../lib/auth';

export default function ResetPassword() {
  const { profile } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  // A signed-in session means the user came back from the reset link.
  const updating = Boolean(profile);

  const sendLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!isEmail(email)) return setError('Enter a valid email address.');
    setBusy(true);
    try {
      await store.resetPassword(email);
      setSent(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const savePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (password.length < 8) return setError('Password must have at least 8 characters.');
    setBusy(true);
    try {
      await store.updatePassword(password);
      setSent(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid min-h-screen place-items-center bg-bg px-5">
      <div className="w-full max-w-sm">
        <Link to="/login" className="mb-8 inline-flex items-center gap-2 text-sm font-extrabold text-ink">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-sage/15 text-sage">
            <Recycle className="h-5 w-5" />
          </span>
          PlasticLoop
        </Link>
        <h1 className="text-2xl font-bold text-ink">{updating ? 'Set a new password' : 'Reset your password'}</h1>
        <p className="mt-1.5 text-sm text-ink2">
          {updating ? 'Choose a new password for your account.' : 'We will send a reset link to your email address.'}
        </p>

        {sent ? (
          <div className="card card-pad mt-6">
            <p className="text-sm text-mint">
              {updating ? 'Your password is updated. ' : 'Reset link sent. '}
              {updating ? '' : backendMode === 'local' ? 'This local workspace has no mail server, so open Settings after signing in to change the password.' : 'Open the link in your email, then set a new password.'}
            </p>
            <Link to="/login" className="btn-secondary mt-4">
              <ArrowLeft className="h-4 w-4" /> Back to sign in
            </Link>
          </div>
        ) : (
          <form onSubmit={updating ? savePassword : sendLink} className="mt-6 space-y-4" noValidate>
            {updating ? (
              <Field label="New password" hint="At least 8 characters.">
                <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
              </Field>
            ) : (
              <Field label="Email">
                <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" placeholder="you@example.com" />
              </Field>
            )}
            {error && <p className="rounded-lg border border-coral/30 bg-coral/10 px-3 py-2 text-xs text-coral">{error}</p>}
            <button className="btn-primary w-full" disabled={busy}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              {updating ? 'Save password' : 'Send reset link'}
            </button>
            <Link to="/login" className="block text-center text-xs text-ink3 hover:text-ink2">
              Back to sign in
            </Link>
          </form>
        )}
      </div>
    </div>
  );
}
