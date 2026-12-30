import React, { useEffect, useState } from 'react';
import {
  LogIn,
  LogOut,
  Shield,
  MapPin,
  Check,
  User,
  Mail,
  Lock,
  Eye,
  EyeOff,
  Loader2,
  ArrowLeft,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { BRAND_INFO, FEATURE_LIST, type AppUserProfile, type AppView } from '../types/app';
import { PendingApprovalScreen, EmailVerificationScreen } from './PermissionLock';
import {
  buildWorkerLoginEmail,
  getCooldownRemainingSeconds,
  getEffectiveRole,
  getRoleLabelBn,
  getStatusLabelBn,
  hasFeaturePermission,
  isApprovedAdmin,
  isApprovedWorker,
  isSuperAdminUser,
  isSyntheticWorkerEmail,
  toBengaliDigits,
  validateBanglaPhone,
} from '../utils/electionMath';
import {
  auth,
  signInWithEmail,
  signUpWithEmail,
  resetPasswordByEmail,
} from '../lib/firebase';
import { logActivity } from '../lib/db';

const AUTH_THROTTLE_MS = 3_000;
const RESET_COOLDOWN_MS = 30_000;

interface Props {
  isAuthenticated: boolean;
  authEmail?: string | null;
  emailVerified?: boolean;
  onEmailVerified?: () => void;
  profile: AppUserProfile | null;
  onGoogleLogin: () => Promise<void>;
  onCompleteProfile: (data: { name: string; phone: string; post: string; union: string; ward: string }) => Promise<void>;
  onUpdateProfile: (data: Partial<Pick<AppUserProfile, 'name' | 'phone' | 'post' | 'union' | 'ward' | 'symbol' | 'locationConsent'>>) => Promise<void>;
  onLogout: () => Promise<void>;
  onNavigate: (view: AppView) => void;
}

const inputCls =
  'w-full min-h-[48px] rounded-2xl border border-[#DCE6DE] dark:border-[#214738] bg-[#FFFDF8] dark:bg-[#0B1F17] px-4 py-2.5 text-base text-[#1A1A1A] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#006A4E]';

const authInputCls =
  'w-full min-h-[48px] rounded-2xl border border-[#DCE6DE] dark:border-[#214738] bg-[#FFFDF8] dark:bg-[#0B1F17] pl-11 pr-4 py-2.5 text-base text-[#1A1A1A] dark:text-white placeholder:text-[#7A847D] focus:outline-none focus:ring-2 focus:ring-[#006A4E] transition';

type AuthErrorState = { message: string; code?: string };

function mapAuthError(err: unknown): AuthErrorState {
  const code =
    typeof err === 'object' && err !== null && 'code' in err && typeof (err as { code: unknown }).code === 'string'
      ? (err as { code: string }).code
      : undefined;

  switch (code) {
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
    case 'auth/invalid-login-credentials':
      return { message: 'ইমেইল অথবা পাসওয়ার্ড সঠিক নয়।', code };
    case 'auth/user-not-found':
      return { message: 'এই ইমেইলে কোনো অ্যাকাউন্ট পাওয়া যায়নি।', code };
    case 'auth/email-already-in-use':
      return { message: 'এই ইমেইল দিয়ে আগেই একটি অ্যাকাউন্ট খোলা আছে।', code };
    case 'auth/weak-password':
      return { message: 'পাসওয়ার্ডটি খুবই দুর্বল — কমপক্ষে ৬ অক্ষরের পাসওয়ার্ড দিন।', code };
    case 'auth/invalid-email':
      return { message: 'ইমেইল ঠিকানাটি সঠিক নয়। অনুগ্রহ করে সঠিক ইমেইল দিন।', code };
    case 'auth/too-many-requests':
      return { message: 'অনেকবার ভুল চেষ্টা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।', code };
    case 'auth/network-request-failed':
      return { message: 'ইন্টারনেট সংযোগ পাওয়া যায়নি। নেট চালু করে আবার চেষ্টা করুন।', code };
    case 'auth/popup-closed-by-user':
      return { message: 'Google লগইন পপআপ বন্ধ করা হয়েছে। আবার চেষ্টা করুন।', code };
    case 'auth/popup-blocked':
      return { message: 'ব্রাউজার পপআপ ব্লক করেছে। পপআপ অনুমোদন করে আবার চেষ্টা করুন।', code };
    case 'auth/operation-not-allowed':
      return { message: 'এই লগইন পদ্ধতিটি বর্তমানে চালু নেই।', code };
    case 'auth/missing-password':
      return { message: 'অনুগ্রহ করে পাসওয়ার্ড লিখুন।', code };
    case 'auth/missing-email':
      return { message: 'অনুগ্রহ করে ইমেইল ঠিকানা লিখুন।', code };
    default:
      return { message: 'অনুরোধটি সম্পন্ন করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।', code };
  }
}

function GoogleGlyph() {
  return (
    <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

export function AccountPanel({
  isAuthenticated,
  authEmail,
  emailVerified,
  onEmailVerified,
  profile,
  onGoogleLogin,
  onCompleteProfile,
  onUpdateProfile,
  onLogout,
  onNavigate,
}: Props) {
  // Existing profile state
  const [name, setName] = useState(profile?.name || auth.currentUser?.displayName || '');
  const [phone, setPhone] = useState(profile?.phone || '');
  const [post, setPost] = useState(profile?.post || 'মেম্বার');
  const [union, setUnion] = useState(profile?.union || '');
  const [ward, setWard] = useState(profile?.ward || '');
  const [symbol, setSymbol] = useState(profile?.symbol || '');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  // Redesigned login / signup / forgot-password state
  const [authTab, setAuthTab] = useState<'login' | 'signup'>('login');
  const [forgotMode, setForgotMode] = useState(false);
  const [authName, setAuthName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [activeAction, setActiveAction] = useState<'email' | 'google' | 'reset' | null>(null);
  const [authError, setAuthError] = useState<AuthErrorState | null>(null);
  const [authSuccess, setAuthSuccess] = useState<string | null>(null);
  const [lastAuthAttemptAt, setLastAuthAttemptAt] = useState(0);
  const [lastResetAt, setLastResetAt] = useState(0);
  const [resetCooldownSec, setResetCooldownSec] = useState(0);

  useEffect(() => {
    if (!lastResetAt) return;
    const tick = () => setResetCooldownSec(getCooldownRemainingSeconds(lastResetAt, RESET_COOLDOWN_MS));
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [lastResetAt]);

  // Carry signup/display name smoothly into the existing profile-completion form
  useEffect(() => {
    if (isAuthenticated && !profile && !name) {
      const candidateName = authName.trim() || auth.currentUser?.displayName || '';
      if (candidateName) setName(candidateName);
    }
  }, [isAuthenticated, profile, authName, name]);

  const switchTab = (next: 'login' | 'signup') => {
    setAuthTab(next);
    setForgotMode(false);
    setAuthError(null);
    setAuthSuccess(null);
  };

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (activeAction !== null) return;
    setAuthError(null);
    setAuthSuccess(null);
    const waitSec = getCooldownRemainingSeconds(lastAuthAttemptAt, AUTH_THROTTLE_MS);
    if (waitSec > 0) {
      setAuthError({ message: `অনুগ্রহ করে ${toBengaliDigits(waitSec)} সেকেন্ড অপেক্ষা করে আবার চেষ্টা করুন।` });
      return;
    }
    const rawId = email.trim();
    if (!rawId) {
      setAuthError({ message: 'অনুগ্রহ করে ইমেইল অথবা মোবাইল নম্বর লিখুন।' });
      return;
    }
    if (!password) {
      setAuthError({ message: 'অনুগ্রহ করে পাসওয়ার্ড লিখুন।' });
      return;
    }
    const loginEmail = rawId.includes('@')
      ? rawId
      : validateBanglaPhone(rawId)
        ? buildWorkerLoginEmail(rawId)
        : rawId;
    setActiveAction('email');
    setLastAuthAttemptAt(Date.now());
    try {
      const cred = await signInWithEmail(loginEmail, password);
      void logActivity(
        cred.user.uid,
        cred.user.displayName || loginEmail,
        'ইমেইল/পাসওয়ার্ড দিয়ে লগইন সম্পন্ন',
        'auth',
        `users/${cred.user.uid}`,
      );
    } catch (err) {
      setAuthError(mapAuthError(err));
    } finally {
      setActiveAction(null);
    }
  };

  const handleEmailSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (activeAction !== null) return;
    setAuthError(null);
    setAuthSuccess(null);
    const waitSec = getCooldownRemainingSeconds(lastAuthAttemptAt, AUTH_THROTTLE_MS);
    if (waitSec > 0) {
      setAuthError({ message: `অনুগ্রহ করে ${toBengaliDigits(waitSec)} সেকেন্ড অপেক্ষা করে আবার চেষ্টা করুন।` });
      return;
    }
    if (!authName.trim()) {
      setAuthError({ message: 'অনুগ্রহ করে আপনার পূর্ণ নাম লিখুন।' });
      return;
    }
    if (!email.trim()) {
      setAuthError({ message: 'অনুগ্রহ করে ইমেইল ঠিকানা লিখুন।' });
      return;
    }
    if (password.length < 6) {
      setAuthError({ message: 'পাসওয়ার্ডটি কমপক্ষে ৬ অক্ষরের হতে হবে।', code: 'auth/weak-password' });
      return;
    }
    if (password !== confirmPassword) {
      setAuthError({ message: 'পাসওয়ার্ড ও নিশ্চিত পাসওয়ার্ড এক নয়।' });
      return;
    }
    setActiveAction('email');
    setLastAuthAttemptAt(Date.now());
    try {
      setName(authName.trim());
      await signUpWithEmail(authName.trim(), email, password);
    } catch (err) {
      setAuthError(mapAuthError(err));
    } finally {
      setActiveAction(null);
    }
  };

  const handlePasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (activeAction !== null) return;
    setAuthError(null);
    setAuthSuccess(null);
    const waitSec = getCooldownRemainingSeconds(lastResetAt, RESET_COOLDOWN_MS);
    if (waitSec > 0) {
      setAuthError({ message: `অনুগ্রহ করে ${toBengaliDigits(waitSec)} সেকেন্ড অপেক্ষা করে আবার রিসেট লিংক চান।` });
      return;
    }
    if (!email.trim()) {
      setAuthError({ message: 'অনুগ্রহ করে আপনার অ্যাকাউন্টের ইমেইল ঠিকানা লিখুন।' });
      return;
    }
    setActiveAction('reset');
    try {
      await resetPasswordByEmail(email);
      setLastResetAt(Date.now());
      setAuthSuccess(
        'পাসওয়ার্ড রিসেট করার লিংক আপনার ইমেইলে পাঠানো হয়েছে। অনুগ্রহ করে ইনবক্স অথবা স্প্যাম ফোল্ডার চেক করুন।',
      );
    } catch (err) {
      setAuthError(mapAuthError(err));
    } finally {
      setActiveAction(null);
    }
  };

  const handleGoogleClick = async () => {
    if (activeAction !== null) return;
    setAuthError(null);
    setAuthSuccess(null);
    setActiveAction('google');
    try {
      await onGoogleLogin();
      if (auth.currentUser) {
        void logActivity(
          auth.currentUser.uid,
          auth.currentUser.displayName || auth.currentUser.email || 'ব্যবহারকারী',
          'Google দিয়ে লগইন সম্পন্ন',
          'auth',
          `users/${auth.currentUser.uid}`,
        );
      }
    } catch (err) {
      setAuthError(mapAuthError(err));
    } finally {
      setActiveAction(null);
    }
  };

  const isAuthBusy = activeAction !== null;

  if (!isAuthenticated) {
    return (
      <div className="max-w-md mx-auto my-4 sm:my-8 px-1">
        <div className="rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-6 sm:p-8 shadow-sm space-y-6">
          {/* Header */}
          <div className="text-center space-y-2.5">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-[#E6F4EA] dark:bg-[#16372A] text-[#006A4E] dark:text-[#19C37D] flex items-center justify-center shadow-xs">
              <User className="w-7 h-7" />
            </div>
            <h1 className="text-2xl sm:text-[28px] font-extrabold text-[#1A1A1A] dark:text-white leading-tight">
              {forgotMode
                ? 'পাসওয়ার্ড রিসেট করুন'
                : authTab === 'signup'
                  ? 'প্রার্থী (অ্যাডমিন) নিবন্ধন'
                  : 'লগইন / অ্যাকাউন্ট খুলুন'}
            </h1>
            <p className="text-sm text-[#555555] dark:text-[#B6C7BE] leading-relaxed">
              {forgotMode
                ? 'আপনার নিবন্ধিত ইমেইল ঠিকানা দিন — আমরা পাসওয়ার্ড বদলানোর নিরাপদ লিংক পাঠাব।'
                : authTab === 'signup'
                  ? 'শুধুমাত্র নির্বাচনে অংশগ্রহণকারী প্রার্থী (অ্যাডমিন) এখানে নিবন্ধন করবেন। সুপার অ্যাডমিন অনুমোদনের পর আপনার প্রার্থী প্যানেল চালু হবে।'
                  : 'সুপার অ্যাডমিন, অনুমোদিত প্রার্থী (অ্যাডমিন) এবং প্রার্থীর তৈরি করা মাঠ কর্মী অ্যাকাউন্ট দিয়ে লগইন করুন।'}
            </p>
          </div>

          {/* Login / Signup Tabs (hidden while in forgot-password mode) */}
          {!forgotMode && (
            <div
              role="tablist"
              aria-label="লগইন ও প্রার্থী নিবন্ধন"
              className="grid grid-cols-2 p-1 rounded-2xl bg-[#E6F4EA] dark:bg-[#0B1F17] border border-[#DCE6DE] dark:border-[#214738]"
            >
              <button
                type="button"
                role="tab"
                aria-selected={authTab === 'login'}
                onClick={() => switchTab('login')}
                className={`min-h-[42px] rounded-xl text-sm font-extrabold transition cursor-pointer ${
                  authTab === 'login'
                    ? 'bg-[#006A4E] text-white dark:bg-[#19C37D] dark:text-[#0B1F17] shadow-xs'
                    : 'text-[#1A1A1A] dark:text-[#C5D4CB] hover:text-[#006A4E]'
                }`}
              >
                লগইন
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={authTab === 'signup'}
                onClick={() => switchTab('signup')}
                className={`min-h-[42px] rounded-xl text-sm font-extrabold transition cursor-pointer ${
                  authTab === 'signup'
                    ? 'bg-[#006A4E] text-white dark:bg-[#19C37D] dark:text-[#0B1F17] shadow-xs'
                    : 'text-[#1A1A1A] dark:text-[#C5D4CB] hover:text-[#006A4E]'
                }`}
              >
                প্রার্থী নিবন্ধন
              </button>
            </div>
          )}

          {/* Error Banner */}
          {authError && (
            <div
              role="alert"
              className="rounded-2xl border border-[#D32F2F]/30 bg-[#D32F2F]/8 dark:bg-[#D32F2F]/15 px-4 py-3 flex items-start gap-2.5 text-left"
            >
              <AlertCircle className="w-5 h-5 text-[#D32F2F] dark:text-[#EF5350] shrink-0 mt-0.5" />
              <div className="min-w-0 space-y-0.5">
                <p className="text-sm font-bold text-[#B71C1C] dark:text-[#FF8A80]">
                  {authError.message}
                </p>
                {authError.code && (
                  <p className="text-[11px] font-mono text-[#B71C1C]/80 dark:text-[#FFAB91] break-all">
                    কোড: {authError.code}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Success Banner */}
          {authSuccess && (
            <div
              role="status"
              className="rounded-2xl border border-[#006A4E]/30 bg-[#E6F4EA] dark:bg-[#16372A] px-4 py-3 flex items-start gap-2.5 text-left"
            >
              <CheckCircle2 className="w-5 h-5 text-[#006A4E] dark:text-[#19C37D] shrink-0 mt-0.5" />
              <p className="text-sm font-semibold text-[#00523C] dark:text-[#A7F3D0]">
                {authSuccess}
              </p>
            </div>
          )}

          {/* Forgot Password Form */}
          {forgotMode ? (
            <form onSubmit={handlePasswordReset} noValidate className="space-y-4">
              <div>
                <label htmlFor="reset-email" className="block text-xs font-bold text-[#006A4E] dark:text-[#19C37D] mb-1.5">
                  ইমেইল ঠিকানা
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#6B7A71] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="reset-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="example@email.com"
                    className={authInputCls}
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isAuthBusy || resetCooldownSec > 0}
                className="w-full rounded-full bg-[#006A4E] hover:bg-[#00523C] dark:bg-[#19C37D] dark:hover:bg-[#14A96C] dark:text-[#0B1F17] text-white font-extrabold text-base py-3.5 min-h-[52px] inline-flex items-center justify-center gap-2 cursor-pointer transition disabled:opacity-60"
              >
                {activeAction === 'reset' ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    পাঠানো হচ্ছে...
                  </>
                ) : resetCooldownSec > 0 ? (
                  `অপেক্ষা করুন (${toBengaliDigits(resetCooldownSec)} সে.)`
                ) : (
                  'রিসেট লিংক পাঠান'
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setForgotMode(false);
                  setAuthError(null);
                  setAuthSuccess(null);
                }}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 text-sm font-bold text-[#006A4E] dark:text-[#19C37D] hover:underline cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                লগইন পেজে ফিরে যান
              </button>
            </form>
          ) : authTab === 'login' ? (
            /* Email / Password Login Form */
            <form onSubmit={handleEmailLogin} noValidate className="space-y-4">
              <div>
                <label htmlFor="login-email" className="block text-xs font-bold text-[#006A4E] dark:text-[#19C37D] mb-1.5">
                  ইমেইল অথবা মোবাইল নম্বর
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#6B7A71] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="login-email"
                    type="text"
                    inputMode="email"
                    autoComplete="username"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="example@email.com অথবা 017XXXXXXXX"
                    className={authInputCls}
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label htmlFor="login-password" className="block text-xs font-bold text-[#006A4E] dark:text-[#19C37D]">
                    পাসওয়ার্ড
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setForgotMode(true);
                      setAuthError(null);
                      setAuthSuccess(null);
                    }}
                    className="text-xs font-bold text-[#006A4E] dark:text-[#19C37D] hover:underline cursor-pointer"
                  >
                    পাসওয়ার্ড ভুলে গেছেন?
                  </button>
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#6B7A71] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="আপনার পাসওয়ার্ড লিখুন"
                    className={`${authInputCls} pr-12`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-xl flex items-center justify-center text-[#6B7A71] hover:text-[#006A4E] dark:hover:text-[#19C37D] cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isAuthBusy}
                className="w-full rounded-full bg-[#006A4E] hover:bg-[#00523C] dark:bg-[#19C37D] dark:hover:bg-[#14A96C] dark:text-[#0B1F17] text-white font-extrabold text-base py-3.5 min-h-[52px] inline-flex items-center justify-center gap-2 cursor-pointer transition disabled:opacity-60"
              >
                {activeAction === 'email' ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    লগইন হচ্ছে...
                  </>
                ) : (
                  <>
                    <LogIn className="w-5 h-5" />
                    লগইন করুন
                  </>
                )}
              </button>
            </form>
          ) : (
            /* Email / Password Signup Form — Candidate Admin ONLY */
            <form onSubmit={handleEmailSignup} noValidate className="space-y-3.5">
              <div className="rounded-2xl bg-[#E6F4EA] dark:bg-[#16372A] border border-[#006A4E]/20 px-4 py-3 text-xs text-[#1A1A1A] dark:text-[#E7F0EA] leading-relaxed">
                <strong>প্রার্থী (অ্যাডমিন) নিবন্ধন:</strong> শুধুমাত্র প্রার্থীরা নিবন্ধন করতে পারবেন। মাঠ পর্যায়ের কর্মীরা নিবন্ধন করতে পারবেন না — অনুমোদিত প্রার্থী নিজের প্যানেল থেকে কর্মী অ্যাকাউন্ট তৈরি করে দেবেন।
              </div>
              <div>
                <label htmlFor="signup-name" className="block text-xs font-bold text-[#006A4E] dark:text-[#19C37D] mb-1.5">
                  প্রার্থীর পূর্ণ নাম
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-[#6B7A71] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="signup-name"
                    type="text"
                    autoComplete="name"
                    required
                    value={authName}
                    onChange={(e) => setAuthName(e.target.value)}
                    placeholder="যেমন: মোঃ রফিকুল ইসলাম"
                    className={authInputCls}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="signup-email" className="block text-xs font-bold text-[#006A4E] dark:text-[#19C37D] mb-1.5">
                  ইমেইল ঠিকানা
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#6B7A71] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="signup-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="example@email.com"
                    className={authInputCls}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="signup-password" className="block text-xs font-bold text-[#006A4E] dark:text-[#19C37D] mb-1.5">
                  পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#6B7A71] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="signup-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="কমপক্ষে ৬ অক্ষরের পাসওয়ার্ড"
                    className={`${authInputCls} pr-12`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-xl flex items-center justify-center text-[#6B7A71] hover:text-[#006A4E] dark:hover:text-[#19C37D] cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="signup-confirm" className="block text-xs font-bold text-[#006A4E] dark:text-[#19C37D] mb-1.5">
                  পাসওয়ার্ড নিশ্চিত করুন
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#6B7A71] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="signup-confirm"
                    type={showConfirmPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="পাসওয়ার্ডটি আবার লিখুন"
                    className={`${authInputCls} pr-12`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((v) => !v)}
                    aria-label={showConfirmPassword ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-xl flex items-center justify-center text-[#6B7A71] hover:text-[#006A4E] dark:hover:text-[#19C37D] cursor-pointer"
                  >
                    {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isAuthBusy}
                className="w-full rounded-full bg-[#006A4E] hover:bg-[#00523C] dark:bg-[#19C37D] dark:hover:bg-[#14A96C] dark:text-[#0B1F17] text-white font-extrabold text-base py-3.5 min-h-[52px] inline-flex items-center justify-center gap-2 cursor-pointer transition disabled:opacity-60 mt-1"
              >
                {activeAction === 'email' ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    অ্যাকাউন্ট তৈরি হচ্ছে...
                  </>
                ) : (
                  'অ্যাকাউন্ট খুলুন ও এগিয়ে যান'
                )}
              </button>
            </form>
          )}

          {/* Divider + Existing Google Sign-in */}
          <div className="space-y-4">
            <div className="flex items-center gap-3 text-xs font-bold text-[#6B7A71] dark:text-[#9AB0A3]">
              <span className="h-px flex-1 bg-[#DCE6DE] dark:bg-[#214738]" />
              অথবা
              <span className="h-px flex-1 bg-[#DCE6DE] dark:bg-[#214738]" />
            </div>

            <button
              type="button"
              onClick={handleGoogleClick}
              disabled={isAuthBusy}
              className="w-full rounded-full border-2 border-[#DCE6DE] dark:border-[#214738] bg-[#FFFDF8] dark:bg-[#0B1F17] hover:border-[#006A4E] dark:hover:border-[#19C37D] text-[#1A1A1A] dark:text-white font-extrabold text-base py-3.5 min-h-[52px] inline-flex items-center justify-center gap-2.5 cursor-pointer transition disabled:opacity-60"
            >
              {activeAction === 'google' ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin text-[#006A4E] dark:text-[#19C37D]" />
                  চালু হচ্ছে...
                </>
              ) : (
                <>
                  <GoogleGlyph />
                  Google দিয়ে নিরাপদে লগইন করুন
                </>
              )}
            </button>
          </div>

          {!forgotMode && authTab === 'login' && (
            <div className="rounded-2xl bg-[#FFF8EC] dark:bg-[#0B1F17] border border-[#DCE6DE] dark:border-[#214738] px-4 py-3 text-xs text-[#555555] dark:text-[#B6C7BE] leading-relaxed text-center">
              <strong className="text-[#006A4E] dark:text-[#19C37D]">মাঠ কর্মীদের জন্য:</strong> আপনার প্রার্থী (অ্যাডমিন)-এর দেওয়া <strong>মোবাইল নম্বর</strong> (অথবা ইমেইল) ও পাসওয়ার্ড দিয়ে উপরে লগইন করুন।
            </div>
          )}

          <p className="text-xs text-center text-[#555555] dark:text-[#B6C7BE]">
            সহায়তার জন্য কল / WhatsApp:{' '}
            <span className="tabular-nums font-bold text-[#006A4E] dark:text-[#19C37D]">
              {BRAND_INFO.phonePrimary}
            </span>
          </p>
        </div>
      </div>
    );
  }

  // Signed in (Google or Email/Password), now complete Bangla profile for shared DB
  if (!profile) {
    const handleComplete = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!name.trim() || !phone.trim()) {
        setMsg('নাম ও মোবাইল নম্বর আবশ্যক।');
        return;
      }
      setBusy(true);
      setMsg(null);
      try {
        await onCompleteProfile({ name, phone, post, union, ward });
      } catch (error) {
        setMsg('প্রোফাইল তৈরি করা যায়নি। আবার চেষ্টা করুন। (" + ((error as any)?.code || (error as any)?.message || '') + ")');
      } finally {
        setBusy(false);
      }
    };

    return (
      <form
        onSubmit={handleComplete}
        className="max-w-lg mx-auto my-8 rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-6 sm:p-8 space-y-4 shadow-sm"
      >
        <div className="space-y-1.5">
          <span className="inline-flex items-center rounded-full bg-[#E6F4EA] dark:bg-[#16372A] px-3 py-1 text-xs font-extrabold text-[#006A4E] dark:text-[#19C37D]">
            প্রার্থী (অ্যাডমিন) নিবন্ধন
          </span>
          <h2 className="text-2xl font-extrabold text-[#006A4E] dark:text-[#19C37D]">
            প্রার্থীর তথ্য সম্পন্ন করুন
          </h2>
          <p className="text-xs text-[#555555] dark:text-[#B6C7BE] leading-relaxed">
            {authEmail} — জমা দেওয়ার পর আপনার আবেদন সুপার অ্যাডমিনের অনুমোদনের জন্য পাঠানো হবে।
          </p>
        </div>
        <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="প্রার্থীর পূর্ণ নাম *" className={inputCls} />
        <input required type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="মোবাইল নম্বর (017XXXXXXXX) *" className={`${inputCls} tabular-nums`} />
        <select value={post} onChange={(e) => setPost(e.target.value)} className={inputCls}>
          <option value="চেয়ারম্যান">চেয়ারম্যান</option>
          <option value="মেম্বার">মেম্বার</option>
          <option value="সংরক্ষিত নারী সদস্য">সংরক্ষিত নারী সদস্য</option>
          <option value="মেয়র">মেয়র</option>
          <option value="কাউন্সিলর">কাউন্সিলর</option>
        </select>
        <div className="grid grid-cols-2 gap-3">
          <input value={union} onChange={(e) => setUnion(e.target.value)} placeholder="ইউনিয়ন / পৌরসভা" className={inputCls} />
          <input value={ward} onChange={(e) => setWard(e.target.value)} placeholder="ওয়ার্ড" className={inputCls} />
        </div>
        <p className="text-xs rounded-xl bg-[#FFF8EC] dark:bg-[#0B1F17] border border-[#DCE6DE] dark:border-[#214738] px-3.5 py-2.5 text-[#555555] dark:text-[#B6C7BE]">
          মাঠ পর্যায়ের কর্মীরা এই ফর্ম থেকে নিবন্ধন করবেন না — অনুমোদনের পর প্রার্থী নিজের প্যানেল থেকে কর্মী অ্যাকাউন্ট তৈরি করে দেবেন।
        </p>
        {msg && <p className="text-sm font-semibold text-[#D32F2F]">{msg}</p>}
        <button type="submit" disabled={busy} className="w-full rounded-full bg-[#006A4E] text-white font-extrabold py-3.5 min-h-[52px] cursor-pointer">
          {busy ? 'আবেদন পাঠানো হচ্ছে...' : 'প্রার্থী হিসেবে আবেদন জমা দিন'}
        </button>
      </form>
    );
  }

  const effectiveRole = getEffectiveRole(profile);
  const superAdmin = isSuperAdminUser(profile);
  const candidateAdmin = isApprovedAdmin(profile) && !superAdmin;
  const fieldWorker = isApprovedWorker(profile);

  const effectiveEmail = authEmail || auth.currentUser?.email || profile.email || '';
  const needsEmailVerification =
    typeof emailVerified === 'boolean'
      ? !emailVerified && !isSyntheticWorkerEmail(effectiveEmail)
      : Boolean(auth.currentUser && !auth.currentUser.emailVerified && !isSyntheticWorkerEmail(effectiveEmail));

  if (needsEmailVerification) {
    return (
      <EmailVerificationScreen
        email={effectiveEmail}
        onVerified={() => onEmailVerified?.()}
        onLogout={onLogout}
        contextNote={
          !superAdmin && profile.status !== 'approved'
            ? 'আপনার নিবন্ধনের অনুরোধ সুপার অ্যাডমিনের কাছে পাঠানো হয়েছে। ইমেইল যাচাই সম্পন্ন করলে অনুমোদনের পর সাথে সাথে প্যানেল চালু হবে।'
            : undefined
        }
      />
    );
  }

  // Pending / Rejected / Suspended screen for non-Super-Admin accounts
  if (!superAdmin && profile.status !== 'approved') {
    return (
      <PendingApprovalScreen
        userName={profile.name}
        status={profile.status}
        roleLabel={profile.role === 'worker' ? 'মাঠ পর্যায়ের কর্মী' : 'প্রার্থী (অ্যাডমিন)'}
        onLogout={onLogout}
      />
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-extrabold ${
                superAdmin
                  ? 'bg-[#D32F2F] text-white'
                  : candidateAdmin
                    ? 'bg-[#006A4E] text-white'
                    : 'bg-[#E6F4EA] dark:bg-[#16372A] text-[#006A4E] dark:text-[#19C37D]'
              }`}
            >
              {getRoleLabelBn(effectiveRole)}
            </span>
            <span className="inline-flex items-center rounded-full bg-[#E6F4EA] dark:bg-[#16372A] px-3 py-1 text-xs font-bold text-[#006A4E] dark:text-[#19C37D]">
              {getStatusLabelBn(superAdmin ? 'approved' : profile.status)}
            </span>
          </div>
          <h2 className="text-2xl font-extrabold">{profile.name}</h2>
          <p className="text-sm text-[#555555] dark:text-[#B6C7BE] tabular-nums">
            {profile.phone}
            {profile.email ? ` · ${profile.email}` : ''}
            {profile.union ? ` · ${profile.union}` : ''}
            {profile.ward ? ` · ওয়ার্ড ${profile.ward}` : ''}
            {profile.assignedCenter ? ` · ${profile.assignedCenter}` : ''}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {superAdmin && (
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className="rounded-full bg-[#D32F2F] text-white font-bold px-5 py-2.5 min-h-[44px] inline-flex items-center gap-2 cursor-pointer"
            >
              <Shield className="w-4 h-4" /> সুপার অ্যাডমিন প্যানেল
            </button>
          )}
          {candidateAdmin && (
            <button
              type="button"
              onClick={() => onNavigate('admin_panel')}
              className="rounded-full bg-[#006A4E] text-white font-bold px-5 py-2.5 min-h-[44px] inline-flex items-center gap-2 cursor-pointer"
            >
              <Shield className="w-4 h-4" /> প্রার্থী অ্যাডমিন প্যানেল
            </button>
          )}
          {fieldWorker && (
            <button
              type="button"
              onClick={() => onNavigate('worker_dashboard')}
              className="rounded-full bg-[#006A4E] text-white font-bold px-5 py-2.5 min-h-[44px] inline-flex items-center gap-2 cursor-pointer"
            >
              <User className="w-4 h-4" /> মাঠ কর্মী ড্যাশবোর্ড
            </button>
          )}
          <button
            type="button"
            onClick={onLogout}
            className="rounded-full border border-[#DCE6DE] dark:border-[#214738] px-5 py-2.5 min-h-[44px] font-semibold inline-flex items-center gap-2 cursor-pointer"
          >
            <LogOut className="w-4 h-4" /> লগআউট
          </button>
        </div>
      </div>

      {/* Worker-only live location consent notice (NEVER shown to admin) */}
      {profile.role === 'worker' && (
        <div className="rounded-3xl bg-[#E6F4EA] dark:bg-[#16372A] border border-[#006A4E]/30 p-5 space-y-3">
          <div className="flex items-start gap-3">
            <MapPin className="w-6 h-6 text-[#006A4E] dark:text-[#19C37D] shrink-0 mt-0.5" />
            <div>
              <h3 className="font-extrabold text-base text-[#1A1A1A] dark:text-white">
                কর্মী লাইভ লোকেশন সম্মতি
              </h3>
              <p className="text-sm text-[#1A1A1A] dark:text-[#E7F0EA] mt-1">
                কর্মী হিসেবে আপনার লাইভ লোকেশন শুধু অ্যাডমিনের কাছে যাবে (অ্যাপ, নেট ও GPS চালু থাকলে)। অন্য কোনো কর্মী বা পাবলিক আপনার অবস্থান দেখতে পাবে না। আপনি যেকোনো সময় সম্মতি প্রত্যাহার করতে পারবেন।
              </p>
            </div>
          </div>
          {profile.locationConsent ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-sm font-bold text-[#006A4E] dark:text-[#19C37D]">
                <Check className="w-4 h-4" /> লোকেশন শেয়ার চালু আছে
              </span>
              <button
                type="button"
                onClick={() => onUpdateProfile({ locationConsent: false })}
                className="rounded-full bg-[#D32F2F] text-white text-xs font-bold px-4 py-2 cursor-pointer"
              >
                সম্মতি প্রত্যাহার করুন
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onUpdateProfile({ locationConsent: true })}
              className="rounded-full bg-[#006A4E] text-white font-bold px-6 py-2.5 min-h-[44px] cursor-pointer"
            >
              একমত আছি (চালু করুন)
            </button>
          )}
        </div>
      )}

      {/* Editable basic profile */}
      <div className="rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-6 space-y-4">
        <h3 className="font-extrabold text-lg">প্রোফাইল তথ্য</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="নাম" className={inputCls} />
          <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="মোবাইল" className={`${inputCls} tabular-nums`} />
          <input value={union} onChange={(e) => setUnion(e.target.value)} placeholder="ইউনিয়ন / পৌরসভা" className={inputCls} />
          <input value={ward} onChange={(e) => setWard(e.target.value)} placeholder="ওয়ার্ড" className={inputCls} />
          <input value={symbol} onChange={(e) => setSymbol(e.target.value)} placeholder="প্রতীক / মার্কা" className={inputCls} />
        </div>
        <button
          type="button"
          onClick={async () => {
            await onUpdateProfile({ name, phone, union, ward, symbol });
            setMsg('তথ্য আপডেট হয়েছে।');
          }}
          className="rounded-full bg-[#006A4E] text-white font-bold px-6 py-2.5 min-h-[44px] cursor-pointer"
        >
          আপডেট করুন
        </button>
        {msg && <p className="text-sm font-bold text-[#006A4E]">{msg}</p>}
      </div>

      {/* Permissions summary */}
      <div className="rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-6 space-y-3">
        <h3 className="font-extrabold text-lg">আপনার অনুমোদিত সুবিধাসমূহ</h3>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {FEATURE_LIST.map((f) => {
            const ok = hasFeaturePermission(profile, f.key);
            return (
              <div
                key={f.key}
                className={`rounded-xl px-3 py-2 text-xs font-bold border ${
                  ok
                    ? 'bg-[#E6F4EA] dark:bg-[#16372A] border-[#006A4E]/30 text-[#006A4E] dark:text-[#19C37D]'
                    : 'bg-black/5 dark:bg-white/5 border-transparent text-[#7A847D]'
                }`}
              >
                {ok ? '✓ ' : '🔒 '}
                {f.label}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
