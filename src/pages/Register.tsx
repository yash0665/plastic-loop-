import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { CheckCircle2, Loader2, Mail, Recycle, ShieldCheck, User } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { isEmail } from '../lib/utils';
import { Field } from '../components/ui';
import { backendMode } from '../lib/store';

export default function Register() {
  const { profile, signUp } = useAuth();
  const navigate = useNavigate();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [agree, setAgree] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [verifyMsg, setVerifyMsg] = useState('');

  if (profile) return <Navigate to="/app" replace />;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (fullName.trim().length < 2) return setError('Enter your full name.');
    if (!isEmail(email)) return setError('Enter a valid email address.');
    if (password.length < 8) return setError('Password must have at least 8 characters.');
    if (password !== confirm) return setError('The two passwords do not match.');
    if (!agree) return setError('Please accept the community rules to continue.');
    setBusy(true);
    try {
      const result = await signUp(email, password, fullName);
      if (result.needsVerification) {
        setVerifyMsg('Account created. Check your email and open the verification link, then sign in.');
      } else {
        navigate('/app', { replace: true });
      }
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
          <h1 className="text-2xl font-bold text-ink">Join the loop</h1>
          <p className="mt-1.5 text-sm text-ink2">Create your free account. No card, no fees.</p>

          {verifyMsg ? (
            <div className="mt-6 rounded-xl border border-mint/30 bg-mint/10 p-4 text-sm text-mint">
              <CheckCircle2 className="mb-2 h-5 w-5" />
              {verifyMsg}
            </div>
          ) : (
            <form onSubmit={submit} className="mt-7 space-y-4" noValidate>
              <Field label="Full name">
                <div className="relative">
                  <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink3" />
                  <input className="input pl-9" value={fullName} onChange={(e) => setFullName(e.target.value)} autoComplete="name" placeholder="Asha Patil" />
                </div>
              </Field>
              <Field label="Email">
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink3" />
                  <input className="input pl-9" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" placeholder="you@example.com" />
                </div>
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Password" hint="At least 8 characters.">
                  <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
                </Field>
                <Field label="Confirm password">
                  <input className="input" type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" />
                </Field>
              </div>
              <label className="flex items-start gap-2.5 text-xs leading-relaxed text-ink2">
                <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5 h-4 w-4 rounded border-line bg-bg accent-[#A6D99A]" />
                <span>
                  I agree to report honestly and to treat volunteers and centre staff with respect. I understand that points are given only for verified actions.
                </span>
              </label>

              {error && <p className="rounded-lg border border-coral/30 bg-coral/10 px-3 py-2 text-xs text-coral">{error}</p>}

              <button type="submit" disabled={busy} className="btn-primary w-full">
                {busy && <Loader2 className="h-4 w-4 animate-spin" />} Create account
              </button>
            </form>
          )}

          <p className="mt-5 text-xs text-ink2">
            Already have an account?{' '}
            <Link to="/login" className="link">
              Sign in
            </Link>
          </p>

          {backendMode === 'local' && (
            <p className="mt-8 rounded-xl border border-line bg-sidebar p-3 text-[11px] leading-relaxed text-ink3">
              Local workspace mode. The first account becomes the administrator so you can add centres and manage reports.
            </p>
          )}
        </div>
      </div>

      <div className="relative hidden overflow-hidden border-l border-line bg-sidebar lg:block">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_70%_20%,rgba(131,189,235,0.14),transparent_55%),radial-gradient(circle_at_25%_80%,rgba(166,217,154,0.12),transparent_50%)]" />
        <div className="relative flex h-full flex-col justify-center px-14">
          <ShieldCheck className="h-7 w-7 text-ocean" />
          <p className="mt-6 max-w-md text-3xl font-bold leading-tight text-ink">Small actions. Real numbers.</p>
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-ink2">
            Every verified kilogram is counted on the community impact dashboard. Nothing is counted twice.
          </p>
        </div>
      </div>
    </div>
  );
}
