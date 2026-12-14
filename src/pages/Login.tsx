import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Leaf, Loader2, Lock, Mail, Recycle } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { isEmail } from '../lib/utils';
import { Field } from '../components/ui';
import { backendMode } from '../lib/store';

export default function Login() {
  const { profile, signIn } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (profile) return <Navigate to={(location.state as { from?: string } | null)?.from ?? '/app'} replace />;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!isEmail(email)) return setError('Enter a valid email address.');
    if (password.length < 6) return setError('Password must have at least 6 characters.');
    setBusy(true);
    try {
      await signIn(email, password);
      navigate((location.state as { from?: string } | null)?.from ?? '/app', { replace: true });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-[1fr_1.05fr]">
      <div className="flex flex-col justify-center px-6 py-10 sm:px-12">
        <Link to="/" className="mb-10 inline-flex items-center gap-2.5 text-sm font-extrabold text-ink">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-sage/15 text-sage">
            <Recycle className="h-5 w-5" />
          </span>
          PlasticLoop
        </Link>
        <div className="w-full max-w-sm">
          <h1 className="text-2xl font-bold text-ink">Welcome back</h1>
          <p className="mt-1.5 text-sm text-ink2">Sign in to report waste, join clean-ups and track your impact.</p>

          <form onSubmit={submit} className="mt-7 space-y-4" noValidate>
            <Field label="Email">
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink3" />
                <input className="input pl-9" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
              </div>
            </Field>
            <Field label="Password">
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink3" />
                <input className="input pl-9" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" />
              </div>
            </Field>

            {error && <p className="rounded-lg border border-coral/30 bg-coral/10 px-3 py-2 text-xs text-coral">{error}</p>}

            <button type="submit" disabled={busy} className="btn-primary w-full">
              {busy && <Loader2 className="h-4 w-4 animate-spin" />} Sign in
            </button>
          </form>

          <div className="mt-4 flex items-center justify-between text-xs">
            <Link to="/reset" className="link">
              Forgot password?
            </Link>
            <Link to="/register" className="text-ink2 hover:text-ink">
              Create an account
            </Link>
          </div>

          {backendMode === 'local' && (
            <p className="mt-8 rounded-xl border border-line bg-sidebar p-3 text-[11px] leading-relaxed text-ink3">
              Local workspace mode. Data is stored in this browser only. To use Supabase, set
              <code className="mx-1 rounded bg-raised px-1">VITE_SUPABASE_URL</code> and
              <code className="mx-1 rounded bg-raised px-1">VITE_SUPABASE_ANON_KEY</code> in <code>.env</code>.
            </p>
          )}
        </div>
      </div>

      <div className="relative hidden overflow-hidden border-l border-line bg-sidebar lg:block">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(166,217,154,0.14),transparent_55%),radial-gradient(circle_at_75%_75%,rgba(131,189,235,0.12),transparent_50%)]" />
        <div className="relative flex h-full flex-col justify-center px-14">
          <Leaf className="h-7 w-7 text-sage" />
          <p className="mt-6 max-w-md text-3xl font-bold leading-tight text-ink">Waste isn't the end. It's a new start.</p>
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-ink2">
            Report plastic, find verified collection points and join a community that turns waste into measurable change.
          </p>
          <div className="mt-8 grid max-w-sm gap-3 text-xs text-ink3">
            <p>· Report plastic waste in under a minute</p>
            <p>· Find verified recycling centres on the map</p>
            <p>· Earn green points for verified action</p>
          </div>
        </div>
      </div>
    </div>
  );
}
