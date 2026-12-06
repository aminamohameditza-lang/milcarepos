import { useState } from 'react';
import { Language } from '../types';
import { authenticateUser, AuthenticatedUser } from '../services/auth';
import { Mail, Lock, ArrowRight, Eye, EyeOff } from 'lucide-react';
import confetti from 'canvas-confetti';

interface AuthModalProps {
  language: Language;
  onLanguageToggle: () => void;
  onSuccessAuth: (user: AuthenticatedUser) => void;
}

export function AuthModal({ language, onLanguageToggle, onSuccessAuth }: AuthModalProps) {
  const [isSignIn, setIsSignIn] = useState(true);
  const [identifier, setIdentifier] = useState('amina@milecarepos.co.tz');
  const [password, setPassword] = useState('SecurePass123!');
  const [name, setName] = useState('AMINA MOHAMEDI');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [resetNotice, setResetNotice] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const user = authenticateUser(identifier, password);
    confetti({ particleCount: 120, spread: 80, origin: { y: 0.6 } });
    onSuccessAuth(user);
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
            onClick={onLanguageToggle}
            className="flex items-center space-x-1.5 bg-slate-100 dark:bg-slate-800 px-3 py-1.5 rounded-full text-xs font-bold border border-slate-200 dark:border-slate-700 hover:border-[#0d6b43] transition cursor-pointer"
          >
            <span className={language === 'en' ? 'text-[#0d6b43]' : 'text-slate-400'}>EN</span>
            <span>/</span>
            <span className={language === 'sw' ? 'text-[#0d6b43]' : 'text-slate-400'}>SW</span>
          </button>
        </div>

        {/* Role Quick-Test Buttons */}
        <div className="space-y-1.5 bg-slate-50 dark:bg-slate-800/50 p-3 rounded-2xl border border-slate-100 dark:border-slate-800">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">Quick Test Logins (Click to fill):</div>
          <div className="grid grid-cols-2 gap-2 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setIdentifier('amina@milecarepos.co.tz')}
              className="p-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-[#0d6b43] text-left truncate"
            >
              👑 Owner (Amina)
            </button>
            <button
              type="button"
              onClick={() => setIdentifier('neema@milecarepos.co.tz')}
              className="p-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-[#0d6b43] text-left truncate"
            >
              🛒 Cashier (Neema)
            </button>
            <button
              type="button"
              onClick={() => setIdentifier('keeper@milecarepos.co.tz')}
              className="p-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-[#0d6b43] text-left truncate"
            >
              📦 Store Keeper
            </button>
            <button
              type="button"
              onClick={() => setIdentifier('admin@milecarepos.com')}
              className="p-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-[#0d6b43] text-left truncate"
            >
              ⚡ Super Admin
            </button>
          </div>
        </div>

        {/* Tabs: Sign In / Create Account */}
        <div className="grid grid-cols-2 p-1 bg-slate-100 dark:bg-slate-800 rounded-2xl">
          <button
            onClick={() => setIsSignIn(true)}
            className={`py-2.5 rounded-xl font-semibold text-xs sm:text-sm transition cursor-pointer ${
              isSignIn ? 'bg-white dark:bg-slate-900 text-[#0d6b43] shadow' : 'text-slate-500'
            }`}
          >
            Sign In
          </button>
          <button
            onClick={() => setIsSignIn(false)}
            className={`py-2.5 rounded-xl font-semibold text-xs sm:text-sm transition cursor-pointer ${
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
              Start your multi-tenant global smart business system today
            </p>
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          {!isSignIn && (
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1">Full Name / Business Owner</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:outline-none focus:border-[#0d6b43]"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1">E-MAIL, USERNAME OR PHONE</label>
            <div className="relative">
              <Mail className="absolute left-3.5 top-3.5 w-4 h-4 text-slate-400" />
              <input
                type="text"
                required
                placeholder="amina@milecarepos.co.tz"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                className="w-full pl-10 pr-4 py-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:outline-none focus:border-[#0d6b43]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1">PASSWORD</label>
            <div className="relative">
              <Lock className="absolute left-3.5 top-3.5 w-4 h-4 text-slate-400" />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full pl-10 pr-11 py-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:outline-none focus:border-[#0d6b43]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                title={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-700/60 transition cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {isSignIn && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <label className="flex items-center space-x-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="rounded text-[#0d6b43] focus:ring-[#0d6b43]"
                  />
                  <span className="text-slate-600 dark:text-slate-400 font-medium">Remember me</span>
                </label>
                <button
                  type="button"
                  onClick={() => setResetNotice(`Password reset instructions sent to ${identifier || 'your email'}.`)}
                  className="text-[#0d6b43] font-semibold hover:underline cursor-pointer"
                >
                  Forgot password?
                </button>
              </div>
              {resetNotice && (
                <div className="text-xs font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-3 py-2 rounded-xl">
                  {resetNotice}
                </div>
              )}
            </div>
          )}

          <button
            type="submit"
            className="w-full py-3.5 rounded-2xl bg-[#0d6b43] hover:bg-[#094e31] text-white font-bold text-sm flex items-center justify-center space-x-2 shadow-lg shadow-[#0d6b43]/30 transition cursor-pointer"
          >
            <span>Authenticate & Login</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        <div className="relative flex py-2 items-center">
          <div className="flex-grow border-t border-slate-200 dark:border-slate-800"></div>
          <span className="flex-shrink mx-4 text-xs text-slate-400 font-medium">OR</span>
          <div className="flex-grow border-t border-slate-200 dark:border-slate-800"></div>
        </div>

        <div className="space-y-3">
          <button
            onClick={() => {
              const user = authenticateUser('amina@milecarepos.co.tz');
              onSuccessAuth(user);
            }}
            className="w-full py-3 rounded-2xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 font-semibold text-xs flex items-center justify-center space-x-2 transition cursor-pointer"
          >
            <span className="text-blue-500 font-bold">G</span>
            <span>Continue with Google (Auto-Resolve Role)</span>
          </button>
        </div>

      </div>
    </div>
  );
}
