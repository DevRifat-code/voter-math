import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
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
import { EASE_CIVIC } from './MotionPrimitives';
import { useLanguage } from '../lib/i18n';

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
  'w-full min-h-[46px] rounded-xl border border-[#E0E7E2] dark:border-[#1D3B2E] bg-[#FAF8F4] dark:bg-[#0B1B15] px-3.5 py-2.5 text-sm sm:text-base text-[#132019] dark:text-[#EFF5F1] focus:outline-none focus:ring-2 focus:ring-[#006A4E]/35 dark:focus:ring-[#18C37D]/35';

const authInputCls =
  'w-full min-h-[46px] rounded-xl border border-[#E0E7E2] dark:border-[#1D3B2E] bg-[#FAF8F4] dark:bg-[#0B1B15] pl-10 pr-4 py-2.5 text-sm sm:text-base text-[#132019] dark:text-[#EFF5F1] placeholder:text-[#51665A]/65 dark:placeholder:text-[#9CB5A8]/60 focus:outline-none focus:ring-2 focus:ring-[#006A4E]/35 dark:focus:ring-[#18C37D]/35 transition';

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
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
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
  const { t, n, lang } = useLanguage();
  const [name, setName] = useState(profile?.name || auth.currentUser?.displayName || '');
  const [phone, setPhone] = useState(profile?.phone || '');
  const [post, setPost] = useState(profile?.post || 'মেম্বার');
  const [union, setUnion] = useState(profile?.union || '');
  const [ward, setWard] = useState(profile?.ward || '');
  const [symbol, setSymbol] = useState(profile?.symbol || '');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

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
      void logActivity(cred.user.uid, cred.user.displayName || loginEmail, 'ইমেইল/পাসওয়ার্ড দিয়ে লগইন সম্পন্ন', 'auth', `users/${cred.user.uid}`);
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
      setAuthSuccess('পাসওয়ার্ড রিসেট করার লিংক আপনার ইমেইলে পাঠানো হয়েছে। ইনবক্স অথবা স্প্যাম ফোল্ডার চেক করুন।');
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
      <div className="max-w-md mx-auto my-6 sm:my-10">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: EASE_CIVIC }}
          className="rounded-2xl bg-white dark:bg-[#0F241C] border border-[#E0E7E2] dark:border-[#1D3B2E] p-6 sm:p-8 space-y-6 shadow-sm"
        >
          <div className="text-center space-y-2">
            <div className="w-12 h-12 mx-auto rounded-xl bg-[#E8F4EE] dark:bg-[#16372A] text-[#006A4E] dark:text-[#18C37D] flex items-center justify-center">
              <User className="w-6 h-6" />
            </div>
            <h1 className="text-2xl font-extrabold text-[#132019] dark:text-[#EFF5F1]">
              {forgotMode
                ? t('পাসওয়ার্ড রিসেট করুন', 'Reset Password')
                : authTab === 'signup'
                  ? t('প্রার্থী (অ্যাডমিন) নিবন্ধন', 'Candidate (Admin) Registration')
                  : t('লগইন / অ্যাকাউন্ট খুলুন', 'Login / Create Account')}
            </h1>
            <p className="text-xs sm:text-sm text-[#51665A] dark:text-[#9CB5A8] leading-relaxed">
              {forgotMode
                ? t(
                    'আপনার নিবন্ধিত ইমেইল ঠিকানা দিন — পাসওয়ার্ড পরিবর্তনের লিংক পাঠানো হবে।',
                    'Enter your registered email address to receive a password reset link.',
                  )
                : authTab === 'signup'
                  ? t(
                      'শুধুমাত্র নির্বাচনে অংশগ্রহণকারী প্রার্থী (অ্যাডমিন) নিবন্ধন করবেন।',
                      'Only contesting candidates (Admins) self-register here.',
                    )
                  : t(
                      'সুপার অ্যাডমিন, প্রার্থী (অ্যাডমিন) ও মাঠ কর্মী অ্যাকাউন্ট দিয়ে লগইন করুন।',
                      'Sign in as Super Admin, Candidate (Admin), or Field Worker.',
                    )}
            </p>
          </div>

          {!forgotMode && (
            <div
              role="tablist"
              aria-label={t('লগইন ও প্রার্থী নিবন্ধন', 'Login and Candidate Signup')}
              className="grid grid-cols-2 p-1 rounded-xl bg-[#F2F5F2] dark:bg-[#0B1B15] border border-[#E0E7E2] dark:border-[#1D3B2E]"
            >
              {(['login', 'signup'] as const).map((tabId) => {
                const active = authTab === tabId;
                return (
                  <button
                    key={tabId}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => switchTab(tabId)}
                    className={`relative min-h-[40px] rounded-lg text-sm font-extrabold transition-colors cursor-pointer ${
                      active
                        ? 'text-white dark:text-[#081711]'
                        : 'text-[#51665A] dark:text-[#9CB5A8] hover:text-[#132019] dark:hover:text-[#EFF5F1]'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="auth-tab-indicator"
                        transition={{ type: 'spring', stiffness: 430, damping: 32 }}
                        className="absolute inset-0 rounded-lg bg-[#006A4E] dark:bg-[#18C37D] shadow-sm"
                      />
                    )}
                    <span className="relative z-10">
                      {tabId === 'login' ? t('লগইন', 'Login') : t('প্রার্থী নিবন্ধন', 'Candidate Signup')}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {authError && (
            <div role="alert" className="rounded-xl border border-[#C62828]/25 bg-[#C62828]/8 px-3.5 py-2.5 flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-[#C62828] dark:text-[#EF5350] shrink-0 mt-0.5" />
              <div className="min-w-0 space-y-0.5">
                <p className="text-xs sm:text-sm font-bold text-[#B71C1C] dark:text-[#FF8A80]">{authError.message}</p>
                {authError.code && (
                  <p className="text-[11px] font-mono text-[#B71C1C]/80 dark:text-[#FFAB91] break-all">
                    কোড: {authError.code}
                  </p>
                )}
              </div>
            </div>
          )}

          {authSuccess && (
            <div role="status" className="rounded-xl border border-[#006A4E]/25 bg-[#E8F4EE] dark:bg-[#16372A] px-3.5 py-2.5 flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-[#006A4E] dark:text-[#18C37D] shrink-0 mt-0.5" />
              <p className="text-xs sm:text-sm font-semibold text-[#00513B] dark:text-[#A7F3D0]">{authSuccess}</p>
            </div>
          )}

          <AnimatePresence mode="wait">
            {forgotMode ? (
              <motion.form
                key="forgot"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2, ease: EASE_CIVIC }}
                onSubmit={handlePasswordReset}
                noValidate
                className="space-y-4"
              >
                <div>
                  <label htmlFor="reset-email" className="block text-xs font-bold text-[#006A4E] dark:text-[#18C37D] mb-1.5">
                    {t('ইমেইল ঠিকানা', 'Email Address')}
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#51665A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input id="reset-email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="example@email.com" className={authInputCls} />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={isAuthBusy || resetCooldownSec > 0}
                  className="w-full rounded-xl bg-[#006A4E] hover:bg-[#00513B] dark:bg-[#18C37D] dark:text-[#081711] text-white font-extrabold text-sm sm:text-base py-3 min-h-[48px] inline-flex items-center justify-center gap-2 cursor-pointer transition disabled:opacity-60"
                >
                  {activeAction === 'reset' ? (
                    <><Loader2 className="w-4 h-4 animate-spin" /> {t('পাঠানো হচ্ছে...', 'Sending...')}</>
                  ) : resetCooldownSec > 0 ? (
                    t(`অপেক্ষা করুন (${n(resetCooldownSec)} সে.)`, `Please wait (${resetCooldownSec}s)`)
                  ) : (
                    t('রিসেট লিংক পাঠান', 'Send Reset Link')
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => { setForgotMode(false); setAuthError(null); setAuthSuccess(null); }}
                  className="w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 text-xs font-bold text-[#006A4E] dark:text-[#18C37D] hover:underline cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> {t('লগইন পেজে ফিরে যান', 'Back to Login')}
                </button>
              </motion.form>
            ) : authTab === 'login' ? (
              <motion.form
                key="login"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2, ease: EASE_CIVIC }}
                onSubmit={handleEmailLogin}
                noValidate
                className="space-y-4"
              >
                <div>
                  <label htmlFor="login-email" className="block text-xs font-bold text-[#006A4E] dark:text-[#18C37D] mb-1.5">
                    {t('ইমেইল অথবা মোবাইল নম্বর', 'Email or Mobile Number')}
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#51665A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input id="login-email" type="text" inputMode="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t('example@email.com অথবা 017XXXXXXXX', 'example@email.com or 017XXXXXXXX')} className={authInputCls} />
                  </div>
                </div>
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label htmlFor="login-password" className="block text-xs font-bold text-[#006A4E] dark:text-[#18C37D]">
                      {t('পাসওয়ার্ড', 'Password')}
                    </label>
                    <button
                      type="button"
                      onClick={() => { setForgotMode(true); setAuthError(null); setAuthSuccess(null); }}
                      className="text-xs font-bold text-[#006A4E] dark:text-[#18C37D] hover:underline cursor-pointer"
                    >
                      {t('পাসওয়ার্ড ভুলে গেছেন?', 'Forgot password?')}
                    </button>
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#51665A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={t('আপনার পাসওয়ার্ড লিখুন', 'Enter your password')}
                      className={`${authInputCls} pr-11`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? t('পাসওয়ার্ড লুকান', 'Hide password') : t('পাসওয়ার্ড দেখুন', 'Show password')}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-[#51665A] hover:text-[#006A4E] dark:hover:text-[#18C37D] cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={isAuthBusy}
                  className="w-full rounded-xl bg-[#006A4E] hover:bg-[#00513B] dark:bg-[#18C37D] dark:text-[#081711] text-white font-extrabold text-sm sm:text-base py-3 min-h-[48px] inline-flex items-center justify-center gap-2 cursor-pointer transition disabled:opacity-60"
                >
                  {activeAction === 'email' ? (
                    <><Loader2 className="w-4 h-4 animate-spin" /> {t('লগইন হচ্ছে...', 'Signing in...')}</>
                  ) : (
                    <><LogIn className="w-4 h-4" /> {t('লগইন করুন', 'Sign In')}</>
                  )}
                </button>
              </motion.form>
            ) : (
              <motion.form
                key="signup"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2, ease: EASE_CIVIC }}
                onSubmit={handleEmailSignup}
                noValidate
                className="space-y-3.5"
              >
                <div className="rounded-xl bg-[#E8F4EE] dark:bg-[#142F25] border border-[#006A4E]/15 px-3.5 py-2.5 text-xs text-[#132019] dark:text-[#E7F0EA] leading-relaxed">
                  <strong>{t('প্রার্থী নিবন্ধন:', 'Candidate Registration:')}</strong>{' '}
                  {t('অনুমোদিত প্রার্থী নিজের প্যানেল থেকে মাঠ কর্মী অ্যাকাউন্ট তৈরি করতে পারবেন।', 'Approved candidates can create field worker accounts from their panel.')}
                </div>
                <div>
                  <label htmlFor="signup-name" className="block text-xs font-bold text-[#006A4E] dark:text-[#18C37D] mb-1">
                    {t('প্রার্থীর পূর্ণ নাম', 'Candidate Full Name')}
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-[#51665A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input id="signup-name" type="text" autoComplete="name" required value={authName} onChange={(e) => setAuthName(e.target.value)} placeholder={t('যেমন: মোঃ রফিকুল ইসলাম', 'e.g., Md. Rafiqul Islam')} className={authInputCls} />
                  </div>
                </div>
                <div>
                  <label htmlFor="signup-email" className="block text-xs font-bold text-[#006A4E] dark:text-[#18C37D] mb-1">
                    {t('ইমেইল ঠিকানা', 'Email Address')}
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#51665A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input id="signup-email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="example@email.com" className={authInputCls} />
                  </div>
                </div>
                <div>
                  <label htmlFor="signup-password" className="block text-xs font-bold text-[#006A4E] dark:text-[#18C37D] mb-1">
                    {t('পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)', 'Password (min 6 characters)')}
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#51665A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input id="signup-password" type={showPassword ? 'text' : 'password'} autoComplete="new-password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} placeholder={t('কমপক্ষে ৬ অক্ষরের পাসওয়ার্ড', 'At least 6 characters')} className={`${authInputCls} pr-11`} />
                    <button type="button" onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? t('পাসওয়ার্ড লুকান', 'Hide password') : t('পাসওয়ার্ড দেখুন', 'Show password')} className="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-[#51665A] hover:text-[#006A4E] cursor-pointer">
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <div>
                  <label htmlFor="signup-confirm" className="block text-xs font-bold text-[#006A4E] dark:text-[#18C37D] mb-1">
                    {t('পাসওয়ার্ড নিশ্চিত করুন', 'Confirm Password')}
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#51665A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input id="signup-confirm" type={showConfirmPassword ? 'text' : 'password'} autoComplete="new-password" required minLength={6} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} placeholder={t('পাসওয়ার্ডটি আবার লিখুন', 'Re-enter your password')} className={`${authInputCls} pr-11`} />
                    <button type="button" onClick={() => setShowConfirmPassword((v) => !v)} aria-label={showConfirmPassword ? t('পাসওয়ার্ড লুকান', 'Hide password') : t('পাসওয়ার্ড দেখুন', 'Show password')} className="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-[#51665A] hover:text-[#006A4E] cursor-pointer">
                      {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={isAuthBusy}
                  className="w-full rounded-xl bg-[#006A4E] hover:bg-[#00513B] dark:bg-[#18C37D] dark:text-[#081711] text-white font-extrabold text-sm sm:text-base py-3 min-h-[48px] inline-flex items-center justify-center gap-2 cursor-pointer transition disabled:opacity-60"
                >
                  {activeAction === 'email' ? (
                    <><Loader2 className="w-4 h-4 animate-spin" /> {t('অ্যাকাউন্ট তৈরি হচ্ছে...', 'Creating account...')}</>
                  ) : (
                    t('অ্যাকাউন্ট খুলুন ও এগিয়ে যান', 'Create Account & Continue')
                  )}
                </button>
              </motion.form>
            )}
          </AnimatePresence>

          <div className="space-y-3.5">
            <div className="flex items-center gap-3 text-xs font-semibold text-[#51665A] dark:text-[#9CB5A8]">
              <span className="h-px flex-1 bg-[#E0E7E2] dark:bg-[#1D3B2E]" />
              {t('অথবা', 'OR')}
              <span className="h-px flex-1 bg-[#E0E7E2] dark:bg-[#1D3B2E]" />
            </div>
            <button
              type="button"
              onClick={handleGoogleClick}
              disabled={isAuthBusy}
              className="w-full rounded-xl border border-[#E0E7E2] dark:border-[#1D3B2E] bg-[#FAF8F4] dark:bg-[#0B1B15] hover:border-[#006A4E]/50 dark:hover:border-[#18C37D]/50 text-[#132019] dark:text-[#EFF5F1] font-bold text-sm py-3 min-h-[48px] inline-flex items-center justify-center gap-2.5 cursor-pointer transition disabled:opacity-60"
            >
              {activeAction === 'google' ? (
                <><Loader2 className="w-4 h-4 animate-spin text-[#006A4E]" /> {t('চালু হচ্ছে...', 'Connecting...')}</>
              ) : (
                <><GoogleGlyph /> {t('Google দিয়ে নিরাপদে লগইন করুন', 'Continue securely with Google')}</>
              )}
            </button>
          </div>

          {!forgotMode && authTab === 'login' && (
            <p className="text-[11px] text-center text-[#51665A] dark:text-[#9CB5A8] leading-relaxed">
              {t('মাঠ কর্মীরা প্রার্থীর দেওয়া ', 'Field workers sign in using the ')}
              <strong className="text-[#132019] dark:text-[#EFF5F1]">
                {t('মোবাইল নম্বর', 'mobile number')}
              </strong>
              {t(' ও পাসওয়ার্ড দিয়ে লগইন করুন।', ' & password provided by their candidate.')}
            </p>
          )}

          <p className="text-xs text-center text-[#51665A] dark:text-[#9CB5A8]">
            {t('সহায়তা:', 'Support:')}{' '}
            <span className="tabular-nums font-bold text-[#006A4E] dark:text-[#18C37D]">
              {BRAND_INFO.phonePrimary}
            </span>
          </p>
        </motion.div>
      </div>
    );
  }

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
        setMsg('প্রোফাইল তৈরি করা যায়নি। আবার চেষ্টা করুন। (' + ((error as any)?.code || (error as any)?.message || '') + ')');
      } finally {
        setBusy(false);
      }
    };

    return (
      <form
        onSubmit={handleComplete}
        className="max-w-lg mx-auto my-8 rounded-2xl bg-white dark:bg-[#0F241C] border border-[#E0E7E2] dark:border-[#1D3B2E] p-6 sm:p-8 space-y-4"
      >
        <div className="space-y-1">
          <p className="text-xs font-bold text-[#006A4E] dark:text-[#18C37D]">প্রার্থী (অ্যাডমিন) নিবন্ধন</p>
          <h2 className="text-2xl font-extrabold text-[#132019] dark:text-[#EFF5F1]">প্রার্থীর তথ্য সম্পন্ন করুন</h2>
          <p className="text-xs text-[#51665A] dark:text-[#9CB5A8]">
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
        {msg && <p className="text-sm font-semibold text-[#C62828]">{msg}</p>}
        <button type="submit" disabled={busy} className="w-full rounded-xl bg-[#006A4E] hover:bg-[#00513B] text-white font-extrabold py-3 min-h-[48px] cursor-pointer">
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
            ? 'আপনার নিবন্ধনের অনুরোধ সুপার অ্যাডমিনের কাছে পাঠানো হয়েছে। ইমেইল যাচাই সম্পন্ন করলে অনুমোদনের পর প্যানেল চালু হবে।'
            : undefined
        }
      />
    );
  }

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
    <div className="max-w-3xl mx-auto space-y-5">
      <div className="rounded-2xl bg-white dark:bg-[#0F241C] border border-[#E0E7E2] dark:border-[#1D3B2E] p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-bold text-[#006A4E] dark:text-[#18C37D]">
            {getRoleLabelBn(effectiveRole)} · {getStatusLabelBn(superAdmin ? 'approved' : profile.status)}
          </p>
          <h2 className="text-2xl font-extrabold">{profile.name}</h2>
          <p className="text-xs sm:text-sm text-[#51665A] dark:text-[#9CB5A8] tabular-nums">
            {[profile.phone, profile.email, profile.union, profile.ward ? `ওয়ার্ড ${profile.ward}` : '', profile.assignedCenter]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {superAdmin && (
            <button type="button" onClick={() => onNavigate('admin')} className="rounded-xl bg-[#C62828] text-white font-bold px-4 py-2.5 min-h-[42px] text-sm inline-flex items-center gap-2 cursor-pointer">
              <Shield className="w-4 h-4" /> {t('সুপার অ্যাডমিন', 'Super Admin')}
            </button>
          )}
          {candidateAdmin && (
            <button type="button" onClick={() => onNavigate('admin_panel')} className="rounded-xl bg-[#006A4E] text-white font-bold px-4 py-2.5 min-h-[42px] text-sm inline-flex items-center gap-2 cursor-pointer">
              <Shield className="w-4 h-4" /> {t('প্রার্থী প্যানেল', 'Candidate Panel')}
            </button>
          )}
          {fieldWorker && (
            <button type="button" onClick={() => onNavigate('worker_dashboard')} className="rounded-xl bg-[#006A4E] text-white font-bold px-4 py-2.5 min-h-[42px] text-sm inline-flex items-center gap-2 cursor-pointer">
              <User className="w-4 h-4" /> {t('কর্মী ড্যাশবোর্ড', 'Worker Dashboard')}
            </button>
          )}
          <button type="button" onClick={onLogout} className="rounded-xl border border-[#E0E7E2] dark:border-[#1D3B2E] px-4 py-2.5 min-h-[42px] text-sm font-bold inline-flex items-center gap-2 cursor-pointer hover:bg-[#F2F5F2] dark:hover:bg-[#142F25]">
            <LogOut className="w-4 h-4" /> {t('লগআউট', 'Log out')}
          </button>
        </div>
      </div>

      {profile.role === 'worker' && (
        <div className="rounded-2xl bg-[#E8F4EE] dark:bg-[#142F25] border border-[#006A4E]/20 p-5 space-y-3">
          <div className="flex items-start gap-3">
            <MapPin className="w-5 h-5 text-[#006A4E] dark:text-[#18C37D] shrink-0 mt-0.5" />
            <div>
              <h3 className="font-extrabold text-sm">{t('কর্মী লাইভ লোকেশন সম্মতি', 'Worker Live Location Consent')}</h3>
              <p className="text-xs text-[#51665A] dark:text-[#9CB5A8] mt-1 leading-relaxed">
                {t(
                  'আপনার লাইভ লোকেশন শুধু প্রার্থী অ্যাডমিন ও সুপার অ্যাডমিনের কাছে যাবে (অ্যাপ খোলা ও GPS চালু থাকলে)।',
                  'Your live location is shared only with your Candidate Admin and Super Admin while GPS is active.',
                )}
              </p>
            </div>
          </div>
          {profile.locationConsent ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#006A4E] dark:text-[#18C37D]">
                <Check className="w-4 h-4" /> {t('লোকেশন শেয়ার চালু আছে', 'Location sharing is active')}
              </span>
              <button type="button" onClick={() => onUpdateProfile({ locationConsent: false })} className="rounded-xl bg-[#C62828] text-white text-xs font-bold px-3.5 py-2 cursor-pointer">
                {t('সম্মতি প্রত্যাহার করুন', 'Revoke Consent')}
              </button>
            </div>
          ) : (
            <button type="button" onClick={() => onUpdateProfile({ locationConsent: true })} className="rounded-xl bg-[#006A4E] text-white text-xs font-bold px-5 py-2.5 min-h-[40px] cursor-pointer">
              {t('একমত আছি (চালু করুন)', 'I Agree (Enable)')}
            </button>
          )}
        </div>
      )}

      <div className="rounded-2xl bg-white dark:bg-[#0F241C] border border-[#E0E7E2] dark:border-[#1D3B2E] p-6 space-y-4">
        <h3 className="font-extrabold text-base">{t('প্রোফাইল তথ্য', 'Profile Details')}</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder={t('নাম', 'Name')} className={inputCls} />
          <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder={t('মোবাইল', 'Mobile')} className={`${inputCls} tabular-nums`} />
          <input value={union} onChange={(e) => setUnion(e.target.value)} placeholder={t('ইউনিয়ন / পৌরসভা', 'Union / Municipality')} className={inputCls} />
          <input value={ward} onChange={(e) => setWard(e.target.value)} placeholder={t('ওয়ার্ড', 'Ward')} className={inputCls} />
          <input value={symbol} onChange={(e) => setSymbol(e.target.value)} placeholder={t('প্রতীক / মার্কা', 'Election Symbol')} className={inputCls} />
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={async () => {
              await onUpdateProfile({ name, phone, union, ward, symbol });
              setMsg(t('তথ্য আপডেট হয়েছে।', 'Profile updated.'));
            }}
            className="rounded-xl bg-[#006A4E] hover:bg-[#00513B] text-white text-sm font-bold px-5 py-2.5 min-h-[42px] cursor-pointer"
          >
            {t('আপডেট করুন', 'Save Changes')}
          </button>
          {msg && <p className="text-xs font-bold text-[#006A4E] dark:text-[#18C37D]">{msg}</p>}
        </div>
      </div>

      <div className="rounded-2xl bg-white dark:bg-[#0F241C] border border-[#E0E7E2] dark:border-[#1D3B2E] p-6 space-y-3">
        <h3 className="font-extrabold text-base">{t('আপনার অনুমোদিত সুবিধাসমূহ', 'Your Enabled Features')}</h3>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {FEATURE_LIST.map((f) => {
            const ok = hasFeaturePermission(profile, f.key);
            return (
              <div
                key={f.key}
                className={`rounded-xl px-3 py-2 text-xs font-bold border ${
                  ok
                    ? 'bg-[#E8F4EE] dark:bg-[#16372A] border-[#006A4E]/20 text-[#006A4E] dark:text-[#18C37D]'
                    : 'bg-[#F2F5F2] dark:bg-[#142F25]/60 border-transparent text-[#51665A]/70 dark:text-[#9CB5A8]/60'
                }`}
              >
                {ok ? '✓ ' : '🔒 '}
                {lang === 'en' ? f.key.toUpperCase() : f.label}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
