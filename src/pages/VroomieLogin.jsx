// Reusable React login form. The Android patch uses the existing Supabase client.
import React from 'react';

export default function VroomieLogin({ auth, navigate, onAuthenticated }) {
  const [mode, setMode] = React.useState('login');
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');
  const [message, setMessage] = React.useState('');
  const [cooldown, setCooldown] = React.useState(0);
  const [canResend, setCanResend] = React.useState(false);
  const redirectTo = 'https://vroomie.in/auth-confirm.html';
  React.useEffect(() => {
    if (!cooldown) return;
    const timer = setTimeout(() => setCooldown(cooldown - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);
  function changeMode(next) {
    setMode(next); setPassword(''); setError(''); setMessage(''); setCanResend(false);
  }
  function describe(err) {
    if (err?.status === 429 || err?.code === 'over_email_send_rate_limit') return 'Too many requests. Please wait before trying again.';
    if (err?.code === 'email_not_confirmed') return 'Please confirm your email first. You can request another confirmation link below.';
    if (err?.code === 'invalid_credentials') return 'The email or password is incorrect. Use Forgot password if needed.';
    if (err?.status >= 500 || err?.code === 'email_address_not_authorized') return 'Vroomie could not send the email. Please try again later or contact support.';
    return err?.message || 'Unable to connect. Please check your connection and try again.';
  }
  async function submit(event, resend = false) {
    event.preventDefault();
    if (busy || ((mode !== 'login' || resend) && cooldown)) return;
    const address = email.trim();
    if (!address || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) { setError('Enter a valid email address.'); return; }
    setBusy(true); setError(''); setMessage('');
    try {
      let result;
      if (resend) result = await auth.resend({ type: 'signup', email: address, options: { emailRedirectTo: redirectTo } });
      else if (mode === 'reset') result = await auth.resetPasswordForEmail(address, { redirectTo: 'https://vroomie.in/reset-password.html' });
      else if (mode === 'signup') result = await auth.signUp({ email: address, password, options: { emailRedirectTo: redirectTo } });
      else result = await auth.signInWithPassword({ email: address, password });
      if (result.error) throw result.error;
      if (!resend && mode !== 'reset' && result.data?.session) {
        if (onAuthenticated) await onAuthenticated(result.data.session.user.id, result.data.session.user.email);
        navigate('/'); return;
      }
      setCooldown(60);
      setMessage(mode === 'reset' ? 'If this address has a Vroomie account, a password-reset link has been requested. Check your inbox and spam folder.' : 'If this is a new account, check your email for the confirmation link. An account that is already confirmed will not get another signup email. Sign in or use Forgot password instead.');
      if (mode !== 'reset') setCanResend(true);
    } catch (err) {
      if (err?.code === 'email_not_confirmed') setCanResend(true);
      setError(describe(err));
    } finally { setBusy(false); }
  }
  const inputClass = 'w-full p-3 bg-black/40 border border-white/20 rounded-xl text-white';
  const linkClass = 'w-full mt-4 text-sm text-yellow-300 disabled:opacity-50';
  return <main className="min-h-screen bg-zinc-950 text-white flex items-center justify-center p-6">
    <section className="w-full max-w-md rounded-2xl border border-yellow-400/20 bg-zinc-900 p-7">
      <img src="/auth-confirm-mascot.png" alt="" width="76" height="76" />
      <p className="text-yellow-400 text-3xl font-bold mb-3">Vroomie</p>
      <h1 className="text-xl mb-2">{mode === 'signup' ? 'Create your account' : mode === 'reset' ? 'Reset your password' : 'Welcome back'}</h1>
      <p className="text-gray-400 text-sm mb-6">{mode === 'reset' ? 'Enter the email you used to register with Vroomie.' : 'Your vehicle insights, in one place.'}</p>
      <form onSubmit={submit}>
        <label htmlFor="auth-email">Email</label>
        <input className={inputClass} id="auth-email" type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} required disabled={busy}/>
        {mode !== 'reset' && <div className="mt-4"><label htmlFor="auth-password">Password</label><input className={inputClass} id="auth-password" type="password" autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} value={password} onChange={e => setPassword(e.target.value)} required minLength={mode === 'signup' ? 8 : undefined} disabled={busy}/></div>}
        {error && <p className="text-red-300 my-4" role="alert">{error}</p>}
        {message && <p className="text-green-300 my-4" role="status">{message}</p>}
        <button id="auth-submit" className="w-full mt-5 p-3 rounded-xl bg-yellow-400 text-black font-bold disabled:opacity-50" disabled={busy || (mode !== 'login' && cooldown > 0)}>
          {busy ? 'Please wait…' : mode !== 'login' && cooldown ? `Try again in ${cooldown}s` : mode === 'reset' ? 'Send reset link' : mode === 'signup' ? 'Create account' : 'Sign in'}
        </button>
      </form>
      {mode === 'login' && <button id="auth-forgot" className={linkClass} onClick={() => changeMode('reset')} disabled={busy}>Forgot password?</button>}
      {canResend && <button id="auth-resend" className={linkClass} onClick={e => submit(e, true)} disabled={busy || cooldown > 0}>{cooldown ? `Resend in ${cooldown}s` : 'Resend confirmation email'}</button>}
      <button id="auth-toggle" className={linkClass} onClick={() => changeMode(mode === 'login' ? 'signup' : 'login')} disabled={busy}>{mode === 'login' ? 'Create an account' : 'Back to sign in'}</button>
      <button className="w-full mt-6 text-sm text-gray-400" onClick={() => navigate('/')} disabled={busy}>Continue without an account</button>
    </section>
  </main>;
}
