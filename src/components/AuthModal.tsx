import { useState, useEffect } from 'react';
import { Language } from '../types';
import {
  AuthenticatedUser,
  signInWithSupabaseAuth,
  signUpWithSupabaseAuth,
  sendSupabasePasswordReset,
  signInWithSupabaseGoogle,
} from '../services/auth';
import {
  isSupabaseConfigured,
  setSessionSupabaseConfig,
  testSupabaseConnection,
} from '../services/supabaseClient';
import { Mail, Lock, ArrowRight, Eye, EyeOff, Loader2, AlertCircle, CheckCircle2, User, Building2 } from 'lucide-react';
import confetti from 'canvas-confetti';

interface AuthModalProps {
  language: Language;
  initialNotice?: string | null;
  onLanguageToggle: () => void;
  onSuccessAuth: (user: AuthenticatedUser) => void;
}

export function AuthModal({
  language,
  initialNotice = null,
  onLanguageToggle,
  onSuccessAuth,
}: AuthModalProps) {
  const supabaseActive = isSupabaseConfigured();

  const [isSignIn, setIsSignIn] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(initialNotice);
  const [loading, setLoading] = useState(false);

  const [showConfigForm, setShowConfigForm] = useState(!supabaseActive);
  const [configUrl, setConfigUrl] = useState('https://inbpqtepkhifirknvptj.supabase.co');
  const [configAnonKey, setConfigAnonKey] = useState('sb_publishable_hRTE49bUBVEdhF00NogiUA_-55J6JnU');
  const [configTesting, setConfigTesting] = useState(false);
  const [configMessage, setConfigMessage] = useState<string | null>(null);

  useEffect(() => {
    if (initialNotice) {
      setAuthError(initialNotice);
    }
  }, [initialNotice]);

  const handleModeSwitch = (signInMode: boolean) => {
    if (loading) return;
    setIsSignIn(signInMode);
    setAuthError(null);
    setSuccessNotice(null);
    setPassword('');
    setConfirmPassword('');
  };

  const handleApplyConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setConfigTesting(true);
    setConfigMessage(null);
    const testRes = await testSupabaseConnection({ url: configUrl, anonKey: configAnonKey });
    if (!testRes.databaseReachable && !testRes.ok) {
      setConfigMessage(testRes.message);
      setConfigTesting(false);
      return;
    }
    const res = setSessionSupabaseConfig(configUrl, configAnonKey);
    if (!res.ok) {
      setConfigMessage(res.error || 'Invalid configuration.');
      setConfigTesting(false);
      return;
    }
    setConfigTesting(false);
    setSuccessNotice('Supabase credentials configured successfully!');
    setShowConfigForm(false);
    window.location.reload();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;

    setAuthError(null);
    setSuccessNotice(null);

    if (!isSupabaseConfigured()) {
      setAuthError('Supabase Authentication is not configured. Please add your Supabase credentials.');
      setShowConfigForm(true);
      return;
    }

    setLoading(true);
    try {
      if (isSignIn) {
        const res = await signInWithSupabaseAuth(email, password);
        if (!res.ok || !res.user) {
          setAuthError(res.error || 'Invalid email or password. Please try again.');
          return;
        }
        setPassword('');
        confetti({ particleCount: 100, spread: 70, origin: { y: 0.6 } });
        onSuccessAuth(res.user);
      } else {
        const res = await signUpWithSupabaseAuth(
          email,
          password,
          fullName,
          confirmPassword,
          businessName
        );
        if (!res.ok) {
          setAuthError(res.error || 'Unable to create account. Please try again.');
          return;
        }
        setPassword('');
        setConfirmPassword('');
        if (res.needsEmailConfirmation) {
          setSuccessNotice(
            `Account registered for ${res.email || email}. Check your email inbox to confirm your account, then sign in.`
          );
          setIsSignIn(true);
          return;
        }
        if (res.user) {
          confetti({ particleCount: 120, spread: 80, origin: { y: 0.6 } });
          onSuccessAuth(res.user);
        }
      }
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    if (loading) return;
    setAuthError(null);
    setSuccessNotice(null);
    setLoading(true);
    try {
      const res = await sendSupabasePasswordReset(email);
      if (!res.ok) {
        setAuthError(res.error || 'Enter a valid email address above to reset your password.');
      } else {
        setSuccessNotice(`Password reset instructions sent to ${email.trim()}.`);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleContinue = async () => {
    if (loading) return;
    setAuthError(null);
    setSuccessNotice(null);
    if (!isSupabaseConfigured()) {
      setAuthError('Supabase Authentication is not configured.');
      setShowConfigForm(true);
      return;
    }
    setLoading(true);
    try {
      const res = await signInWithSupabaseGoogle();
      if (!res.ok) {
        setAuthError(res.error || 'Google sign-in is not enabled on this Supabase project.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 max-w-md w-full p-6 sm:p-8 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl text-slate-900 dark:text-white space-y-6 my-auto">

        {/* Header & Language Toggle */}
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-2xl bg-[#0d6b43] flex items-center justify-center text-white font-bold text-lg shadow-lg shadow-[#0d6b43]/30">
              M
            </div>
            <div>
              <h1 className="font-bold text-lg tracking-tight">milecarepos</h1>
              <p className="text-xs text-slate-400 font-medium">SMART BUSINESS</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onLanguageToggle}
            className="flex items-center space-x-1.5 bg-slate-100 dark:bg-slate-800 px-3 py-1.5 rounded-full text-xs font-bold border border-slate-200 dark:border-slate-700 hover:border-[#0d6b43] transition cursor-pointer"
          >
            <span className={language === 'en' ? 'text-[#0d6b43]' : 'text-slate-400'}>EN</span>
            <span>/</span>
            <span className={language === 'sw' ? 'text-[#0d6b43]' : 'text-slate-400'}>SW</span>
          </button>
        </div>

        {/* Tabs: Sign In / Create Account */}
        <div className="grid grid-cols-2 p-1 bg-slate-100 dark:bg-slate-800 rounded-2xl">
          <button
            type="button"
            disabled={loading}
            onClick={() => handleModeSwitch(true)}
            className={`py-2.5 rounded-xl font-semibold text-xs sm:text-sm transition cursor-pointer disabled:opacity-60 ${
              isSignIn ? 'bg-white dark:bg-slate-900 text-[#0d6b43] shadow' : 'text-slate-500'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => handleModeSwitch(false)}
            className={`py-2.5 rounded-xl font-semibold text-xs sm:text-sm transition cursor-pointer disabled:opacity-60 ${
              !isSignIn ? 'bg-white dark:bg-slate-900 text-[#0d6b43] shadow' : 'text-slate-500'
            }`}
          >
            Create Account
          </button>
        </div>

        {!isSignIn && (
          <div className="text-center space-y-1">
            <h2 className="text-xl font-bold">Create Business Account</h2>
            <p className="text-xs text-slate-400">
              Register your account to access milecarepos cloud workspace
            </p>
          </div>
        )}

        {!isSupabaseConfigured() && !showConfigForm && (
          <div className="bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 p-3.5 rounded-xl space-y-2">
            <div className="flex items-start gap-2 text-xs font-medium text-amber-800 dark:text-amber-200">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>Supabase Authentication is not configured. Configure VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.</span>
            </div>
            <button
              type="button"
              onClick={() => setShowConfigForm(true)}
              className="w-full py-2 bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs rounded-lg transition cursor-pointer"
            >
              Configure Supabase Credentials Now
            </button>
          </div>
        )}

        {isSupabaseConfigured() && !showConfigForm && (
          <div className="flex items-center justify-between gap-2 flex-wrap bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-3 py-2 rounded-xl text-xs text-emerald-800 dark:text-emerald-200">
            <span className="flex items-center gap-1.5 font-medium shrink-0">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" /> Supabase Connected
            </span>
            <button
              type="button"
              onClick={() => setShowConfigForm(true)}
              className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 hover:underline cursor-pointer shrink-0"
            >
              Update Credentials
            </button>
          </div>
        )}

        {showConfigForm && (
          <form onSubmit={handleApplyConfig} className="bg-slate-50 dark:bg-slate-800/80 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800 dark:text-slate-200">Set Supabase Environment Variables</span>
              {isSupabaseConfigured() && (
                <button
                  type="button"
                  onClick={() => setShowConfigForm(false)}
                  className="text-xs text-slate-400 hover:text-slate-700"
                >
                  Cancel
                </button>
              )}
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">SUPABASE PROJECT URL</label>
              <input
                type="text"
                required
                value={configUrl}
                onChange={e => setConfigUrl(e.target.value)}
                placeholder="https://your-ref.supabase.co"
                className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">SUPABASE ANON / PUBLISHABLE KEY</label>
              <input
                type="password"
                required
                value={configAnonKey}
                onChange={e => setConfigAnonKey(e.target.value)}
                placeholder="sb_publishable_..."
                className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono"
              />
            </div>
            {configMessage && (
              <div className="text-[11px] text-rose-600 font-semibold">{configMessage}</div>
            )}
            <button
              type="submit"
              disabled={configTesting}
              className="w-full py-2.5 bg-[#0d6b43] hover:bg-[#094e31] text-white font-bold text-xs rounded-xl flex items-center justify-center space-x-1.5 transition cursor-pointer disabled:opacity-60"
            >
              {configTesting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Testing & Saving...</span>
                </>
              ) : (
                <span>Save & Connect Supabase</span>
              )}
            </button>
          </form>
        )}

        {authError && (
          <div
            role="alert"
            className="flex items-start gap-2 text-xs font-medium text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 px-3 py-2.5 rounded-xl"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{authError}</span>
          </div>
        )}

        {successNotice && (
          <div
            role="status"
            className="flex items-start gap-2 text-xs font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-3 py-2.5 rounded-xl"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{successNotice}</span>
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {!isSignIn && (
            <>
              <div>
                <label htmlFor="auth-full-name" className="block text-xs font-semibold text-slate-500 mb-1">
                  FULL NAME / SUPER ADMIN
                </label>
                <div className="relative">
                  <User className="absolute left-3.5 top-3.5 w-4 h-4 text-slate-400" />
                  <input
                    id="auth-full-name"
                    type="text"
                    required
                    disabled={loading}
                    placeholder="Amina Mohamedi"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full pl-10 pr-4 py-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:outline-none focus:border-[#0d6b43] disabled:opacity-60"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="auth-business-name" className="block text-xs font-semibold text-slate-500 mb-1">
                  BUSINESS NAME
                </label>
                <div className="relative">
                  <Building2 className="absolute left-3.5 top-3.5 w-4 h-4 text-slate-400" />
                  <input
                    id="auth-business-name"
                    type="text"
                    disabled={loading}
                    placeholder="e.g. Milecare Mart Dar es Salaam"
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    className="w-full pl-10 pr-4 py-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:outline-none focus:border-[#0d6b43] disabled:opacity-60"
                  />
                </div>
              </div>
            </>
          )}

          <div>
            <label htmlFor="auth-email" className="block text-xs font-semibold text-slate-500 mb-1">
              EMAIL ADDRESS
            </label>
            <div className="relative">
              <Mail className="absolute left-3.5 top-3.5 w-4 h-4 text-slate-400" />
              <input
                id="auth-email"
                type="email"
                required
                autoComplete="email"
                disabled={loading}
                placeholder="you@milecarepos.co.tz"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full pl-10 pr-4 py-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:outline-none focus:border-[#0d6b43] disabled:opacity-60"
              />
            </div>
          </div>

          <div>
            <label htmlFor="auth-password" className="block text-xs font-semibold text-slate-500 mb-1">
              PASSWORD
            </label>
            <div className="relative">
              <Lock className="absolute left-3.5 top-3.5 w-4 h-4 text-slate-400" />
              <input
                id="auth-password"
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete={isSignIn ? 'current-password' : 'new-password'}
                minLength={6}
                disabled={loading}
                placeholder={isSignIn ? 'Enter your password' : 'Minimum 6 characters'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full pl-10 pr-11 py-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:outline-none focus:border-[#0d6b43] disabled:opacity-60"
              />
              <button
                type="button"
                disabled={loading}
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                title={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-700/60 transition cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            {!isSignIn && (
              <p className="mt-1 text-[11px] text-slate-400">
                Use at least 6 characters with a mix of letters and numbers.
              </p>
            )}
          </div>

          {!isSignIn && (
            <div>
              <label htmlFor="auth-confirm-password" className="block text-xs font-semibold text-slate-500 mb-1">
                CONFIRM PASSWORD
              </label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-3.5 w-4 h-4 text-slate-400" />
                <input
                  id="auth-confirm-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="new-password"
                  minLength={6}
                  disabled={loading}
                  placeholder="Re-enter your password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full pl-10 pr-4 py-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:outline-none focus:border-[#0d6b43] disabled:opacity-60"
                />
              </div>
            </div>
          )}

          {isSignIn && (
            <div className="flex items-center justify-between text-xs">
              <label className="flex items-center space-x-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="rounded text-[#0d6b43] focus:ring-[#0d6b43]"
                />
                <span className="text-slate-600 dark:text-slate-400 font-medium">Keep session active</span>
              </label>
              <button
                type="button"
                onClick={handleForgotPassword}
                disabled={loading}
                className="text-[#0d6b43] font-semibold hover:underline cursor-pointer disabled:opacity-50"
              >
                Forgot password?
              </button>
            </div>
          )}

          <button
            type="submit"
            disabled={loading || !supabaseActive}
            className="w-full py-3.5 rounded-2xl bg-[#0d6b43] hover:bg-[#094e31] text-white font-bold text-sm flex items-center justify-center space-x-2 shadow-lg shadow-[#0d6b43]/30 transition cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{isSignIn ? 'Authenticating...' : 'Creating Account...'}</span>
              </>
            ) : (
              <>
                <span>{isSignIn ? 'Sign In' : 'Create Business Account'}</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>

        <div className="relative flex py-2 items-center">
          <div className="flex-grow border-t border-slate-200 dark:border-slate-800"></div>
          <span className="flex-shrink mx-4 text-xs text-slate-400 font-medium">OR</span>
          <div className="flex-grow border-t border-slate-200 dark:border-slate-800"></div>
        </div>

        <div className="space-y-2.5">
          <button
            type="button"
            disabled={loading || !supabaseActive}
            onClick={handleGoogleContinue}
            className="w-full py-3 rounded-2xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 font-semibold text-xs flex items-center justify-center space-x-2 transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <span className="text-blue-500 font-bold">G</span>
            <span>Continue with Google</span>
          </button>
        </div>

      </div>
    </div>
  );
}
