import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { resendSignUpConfirmation, signIn, signUp } from '../services/authService';
import { LogIn, UserPlus, Mail, Lock, AlertCircle, Loader2, Zap } from 'lucide-react';
import VroomieLogo from '@/components/ui/VroomieLogo';

export default function LoginPage() {
  const navigate = useNavigate();
  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState('');
  const [confirmationEmail, setConfirmationEmail] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);

  useEffect(() => {
    if (resendCooldown === 0) return;
    const timer = window.setTimeout(() => setResendCooldown(resendCooldown - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [resendCooldown]);

  const authErrorMessage = (err) => {
    if (err?.code === 'email_address_not_authorized') {
      return 'Confirmation email delivery is unavailable. Please contact Vroomie support.';
    }
    if (err?.code === 'over_email_send_rate_limit' || err?.status === 429) {
      return 'Too many confirmation emails were requested. Please try again later.';
    }
    if (err?.code === 'email_not_confirmed') {
      return 'Please confirm your email before signing in. You can resend the link below.';
    }
    return err?.message || 'Authentication failed. Please try again.';
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setLoading(true);

    try {
      if (isSignUp) {
        const data = await signUp(email, password);
        if (data.session) {
          navigate('/');
          return;
        }
        setConfirmationEmail(email.trim());
        setResendCooldown(60);
        setSuccess('Check your inbox and spam folder for a confirmation link. If none arrives, resend it below or sign in if you already have an account.');
        setIsSignUp(false);
      } else {
        await signIn(email, password);
        navigate('/');
      }
    } catch (err) {
      if (err?.code === 'email_not_confirmed') setConfirmationEmail(email.trim());
      setError(authErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (!confirmationEmail || loading || resendCooldown > 0) return;
    setError('');
    setSuccess('');
    setLoading(true);
    try {
      await resendSignUpConfirmation(confirmationEmail);
      setResendCooldown(60);
      setSuccess('If this address is awaiting confirmation, a new link has been requested. Check your inbox and spam folder.');
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-zinc-950 via-zinc-900 to-black overflow-y-auto" style={{ WebkitOverflowScrolling: 'touch' }}>
      {/* Background glow */}
      <div className="fixed top-1/4 left-1/2 -translate-x-1/2 w-96 h-96 bg-yellow-400/5 rounded-full blur-[128px] pointer-events-none" />

      <div className="relative flex flex-col items-center justify-center min-h-screen px-4 py-10">
        {/* Logo */}
        <div className="flex flex-col items-center mb-8">
          <div className="relative mb-4">
            <div className="absolute inset-0 bg-gradient-to-br from-yellow-300 to-yellow-500 rounded-2xl blur-xl opacity-40" />
            <div className="relative bg-gradient-to-br from-yellow-300/20 to-yellow-500/20 p-4 rounded-2xl border border-yellow-300/30">
              <VroomieLogo size="lg" showAnimation={true} />
            </div>
          </div>
          <h1 className="text-3xl font-bold bg-gradient-to-r from-yellow-300 to-yellow-500 bg-clip-text text-transparent">
            Vroomie
          </h1>
          <p className="text-gray-400 text-sm mt-1">AI-Powered Vehicle Diagnostics</p>
        </div>

        {/* Card */}
        <div className="w-full max-w-md backdrop-blur-xl bg-white/5 border border-white/10 rounded-2xl p-8 shadow-2xl">
          <h2 className="text-xl font-bold text-white mb-1 flex items-center gap-2">
            {isSignUp ? <UserPlus className="w-5 h-5 text-yellow-400" /> : <LogIn className="w-5 h-5 text-yellow-400" />}
            {isSignUp ? 'Create Account' : 'Welcome Back'}
          </h2>
          <p className="text-gray-400 text-sm mb-6">
            {isSignUp ? 'Sign up to unlock AI features' : 'Sign in to your account'}
          </p>

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Email */}
            <div>
              <label className="text-xs text-gray-400 uppercase tracking-wider mb-1 block">Email</label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
                <input
                  id="auth-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full pl-10 pr-4 py-3 bg-black/40 border border-white/10 rounded-xl text-white placeholder-gray-600 focus:outline-none focus:border-yellow-400/50 focus:ring-1 focus:ring-yellow-400/20 transition-all"
                  placeholder="your@email.com"
                  required
                />
              </div>
            </div>

            {/* Password */}
            <div>
              <label className="text-xs text-gray-400 uppercase tracking-wider mb-1 block">Password</label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
                <input
                  id="auth-password"
                  type="password"
                  autoComplete={isSignUp ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-10 pr-4 py-3 bg-black/40 border border-white/10 rounded-xl text-white placeholder-gray-600 focus:outline-none focus:border-yellow-400/50 focus:ring-1 focus:ring-yellow-400/20 transition-all"
                  placeholder="••••••••"
                  required
                  minLength={6}
                />
              </div>
            </div>

            {/* Error */}
            {error && (
              <div role="alert" className="flex items-center gap-2 bg-red-500/10 border border-red-500/20 rounded-xl p-3 text-red-400 text-sm">
                <AlertCircle className="w-4 h-4 shrink-0" />
                {error}
              </div>
            )}

            {/* Success */}
            {success && (
              <div role="status" className="flex items-center gap-2 bg-green-500/10 border border-green-500/20 rounded-xl p-3 text-green-400 text-sm">
                <Zap className="w-4 h-4 shrink-0" />
                {success}
              </div>
            )}

            {/* Submit */}
            <button
              id="auth-submit"
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-xl font-semibold text-sm transition-all duration-300 flex items-center justify-center gap-2 bg-gradient-to-r from-yellow-400 to-yellow-500 text-black hover:from-yellow-300 hover:to-yellow-400 disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-yellow-500/20"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : isSignUp ? (
                <><UserPlus className="w-4 h-4" /> Create Account</>
              ) : (
                <><LogIn className="w-4 h-4" /> Sign In</>
              )}
            </button>
          </form>

          {!isSignUp && confirmationEmail && (
            <button
              type="button"
              onClick={handleResend}
              disabled={loading || resendCooldown > 0}
              className="mt-4 w-full flex items-center justify-center gap-2 text-sm text-yellow-400 hover:text-yellow-300 disabled:text-gray-500 disabled:cursor-not-allowed"
            >
              <Mail className="w-4 h-4" />
              {resendCooldown > 0 ? `Resend link in ${resendCooldown}s` : 'Resend confirmation link'}
            </button>
          )}

          {/* Toggle */}
          <div className="mt-6 text-center">
            <button
              id="auth-toggle"
              onClick={() => { setIsSignUp(!isSignUp); setError(''); setSuccess(''); setConfirmationEmail(''); }}
              className="text-sm text-gray-400 hover:text-yellow-400 transition-colors"
            >
              {isSignUp ? 'Already have an account? Sign in' : "Don't have an account? Sign up"}
            </button>
          </div>
        </div>

        {/* Skip */}
        <div className="mt-4 text-center">
          <button
            onClick={() => navigate('/')}
            className="text-xs text-gray-600 hover:text-gray-400 transition-colors"
          >
            Continue without account (Free mode only)
          </button>
        </div>
      </div>
    </div>
  );
}
