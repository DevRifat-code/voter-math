import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Lock,
  Phone,
  Clock3,
  MailCheck,
  RefreshCw,
  Send,
  LogOut,
  CheckCircle2,
  AlertCircle,
  MessageCircle,
} from 'lucide-react';
import { BRAND_INFO } from '../types/app';
import { refreshAuthVerification, resendVerificationEmail } from '../lib/firebase';
import { getCooldownRemainingSeconds } from '../utils/electionMath';
import { EASE_CIVIC } from './MotionPrimitives';
import { useLanguage } from '../lib/i18n';

export function PendingApprovalScreen({
  userName,
  status = 'pending',
  roleLabel = 'প্রার্থী (অ্যাডমিন)',
  onLogout,
}: {
  userName?: string;
  status?: 'pending' | 'rejected' | 'suspended' | string;
  roleLabel?: string;
  onLogout: () => void;
}) {
  const { t } = useLanguage();
  const isRejected = status === 'rejected';
  const isSuspended = status === 'suspended';

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: EASE_CIVIC }}
      className="max-w-lg mx-auto my-8 rounded-2xl bg-white dark:bg-[#0F241C] border border-[#E0E7E2] dark:border-[#1D3B2E] p-6 sm:p-8 text-center space-y-5"
    >
      <div
        className={`w-14 h-14 mx-auto rounded-2xl flex items-center justify-center ${
          isRejected || isSuspended
            ? 'bg-[#C62828]/10 text-[#C62828] dark:text-[#EF5350]'
            : 'bg-[#D99400]/12 text-[#A97100] dark:text-[#F5B82E]'
        }`}
      >
        {isRejected || isSuspended ? <Lock className="w-7 h-7" /> : <Clock3 className="w-7 h-7" />}
      </div>

      <div className="space-y-2">
        <p className="text-xs font-bold text-[#006A4E] dark:text-[#18C37D]">
          {roleLabel} ·{' '}
          {isRejected
            ? t('আবেদন বাতিল', 'Rejected')
            : isSuspended
              ? t('স্থগিত', 'Suspended')
              : t('অনুমোদনের অপেক্ষায়', 'Pending Approval')}
        </p>
        <h2 className="text-2xl font-extrabold text-[#132019] dark:text-[#EFF5F1]">
          {isRejected
            ? t('আপনার আবেদনটি বাতিল করা হয়েছে', 'Your application was rejected')
            : isSuspended
              ? t('আপনার অ্যাকাউন্টটি স্থগিত', 'Your account is suspended')
              : t('অ্যাকাউন্ট অনুমোদনের অপেক্ষায়', 'Account pending approval')}
        </h2>
        <p className="text-sm text-[#51665A] dark:text-[#9CB5A8] leading-relaxed">
          {isRejected
            ? t(
                `${userName ? `${userName}, ` : ''}আপনার প্রার্থী নিবন্ধনের আবেদনটি অনুমোদিত হয়নি। বিস্তারিত জানতে নিচের নম্বরে যোগাযোগ করুন।`,
                `${userName ? `${userName}, ` : ''}your candidate registration request was not approved. Please contact us below for details.`,
              )
            : isSuspended
              ? t(
                  `${userName ? `${userName}, ` : ''}আপনার অ্যাকাউন্টটি সাময়িকভাবে স্থগিত আছে। চালু করতে অ্যাডমিনের সাথে যোগাযোগ করুন।`,
                  `${userName ? `${userName}, ` : ''}your account is temporarily suspended. Please contact an admin to reactivate it.`,
                )
              : t(
                  `${userName ? `${userName}, ` : ''}আপনার নিবন্ধনের অনুরোধ সুপার অ্যাডমিনের কাছে পাঠানো হয়েছে। অনুমোদন হলেই প্রার্থী প্যানেল চালু হবে।`,
                  `${userName ? `${userName}, ` : ''}your registration request has been sent to the Super Admin. Your panel will unlock upon approval.`,
                )}
        </p>
      </div>

      <div className="rounded-xl bg-[#FAF8F4] dark:bg-[#142F25] border border-[#E0E7E2] dark:border-[#1D3B2E] p-4 space-y-1">
        <p className="text-xs text-[#51665A] dark:text-[#9CB5A8]">
          {t('দ্রুত অনুমোদনের জন্য কল বা WhatsApp করুন', 'Call or WhatsApp for faster approval')}
        </p>
        <a
          href={`tel:${BRAND_INFO.phonePrimary.replace(/-/g, '')}`}
          className="inline-flex items-center gap-2 text-xl font-extrabold text-[#006A4E] dark:text-[#18C37D] tabular-nums"
        >
          <Phone className="w-5 h-5" />
          {BRAND_INFO.phonePrimary}
        </a>
        <p className="text-xs text-[#51665A] dark:text-[#9CB5A8] tabular-nums">
          {t('বিকল্প নম্বর:', 'Alternate:')} {BRAND_INFO.phoneSecondary}
        </p>
      </div>

      <div className="flex flex-col sm:flex-row gap-2.5 justify-center">
        <a
          href={`https://wa.me/${BRAND_INFO.whatsappNumber}?text=${encodeURIComponent(`আসসালামু আলাইকুম, আমি ভোটের মাঠ অ্যাপে প্রার্থী (অ্যাডমিন) হিসেবে নিবন্ধন করেছি (${userName || 'প্রার্থী'})। অনুগ্রহ করে অনুমোদন দিন।`)}`}
          target="_blank"
          rel="noopener noreferrer"
          className="rounded-xl bg-[#006A4E] hover:bg-[#00513B] text-white font-bold px-5 py-2.5 min-h-[44px] inline-flex items-center justify-center gap-2 text-sm transition-colors"
        >
          <MessageCircle className="w-4 h-4" />
          {t('WhatsApp-এ জানান', 'Notify on WhatsApp')}
        </a>
        <button
          type="button"
          onClick={onLogout}
          className="rounded-xl border border-[#E0E7E2] dark:border-[#1D3B2E] hover:bg-[#F2F5F2] dark:hover:bg-[#142F25] px-5 py-2.5 min-h-[44px] font-bold text-sm cursor-pointer transition-colors"
        >
          {t('লগআউট', 'Log out')}
        </button>
      </div>
    </motion.div>
  );
}

export function PermissionLockScreen({
  featureLabel,
  onGoLogin,
  isLoggedIn,
}: {
  featureLabel: string;
  onGoLogin: () => void;
  isLoggedIn: boolean;
}) {
  const { t } = useLanguage();
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.32, ease: EASE_CIVIC }}
      className="max-w-lg mx-auto my-8 rounded-2xl bg-white dark:bg-[#0F241C] border border-[#E0E7E2] dark:border-[#1D3B2E] p-7 text-center space-y-5"
    >
      <div className="w-14 h-14 mx-auto rounded-2xl bg-[#C62828]/10 text-[#C62828] dark:text-[#EF5350] flex items-center justify-center">
        <Lock className="w-7 h-7" />
      </div>
      <div className="space-y-1.5">
        <h2 className="text-xl font-extrabold text-[#132019] dark:text-[#EFF5F1]">
          {featureLabel}
        </h2>
        <p className="text-sm text-[#51665A] dark:text-[#9CB5A8] leading-relaxed">
          {t('এই সুবিধাটি আপনার অ্যাকাউন্টে চালু নেই — চালু করতে যোগাযোগ করুন ', 'This feature is not enabled on your account — contact us to unlock it: ')}
          <span className="font-bold text-[#006A4E] dark:text-[#18C37D] tabular-nums">
            {BRAND_INFO.phonePrimary}
          </span>
        </p>
      </div>
      <div className="flex flex-col sm:flex-row gap-2.5 justify-center">
        {!isLoggedIn && (
          <button
            type="button"
            onClick={onGoLogin}
            className="rounded-xl bg-[#006A4E] hover:bg-[#00513B] text-white font-bold px-5 py-2.5 min-h-[44px] text-sm transition-colors cursor-pointer"
          >
            {t('লগইন / অ্যাকাউন্ট খুলুন', 'Login / Register')}
          </button>
        )}
        <a
          href={`tel:${BRAND_INFO.phonePrimary.replace(/-/g, '')}`}
          className="rounded-xl bg-[#E8F4EE] dark:bg-[#16372A] text-[#006A4E] dark:text-[#18C37D] font-bold px-5 py-2.5 min-h-[44px] inline-flex items-center justify-center gap-2 text-sm tabular-nums"
        >
          <Phone className="w-4 h-4" />
          {t('কল করুন', 'Call')} {BRAND_INFO.phonePrimary}
        </a>
      </div>
    </motion.div>
  );
}

const VERIFY_RESEND_COOLDOWN_MS = 60_000;

export function EmailVerificationScreen({
  email,
  onVerified,
  onLogout,
  contextNote,
}: {
  email?: string | null;
  onVerified: () => void;
  onLogout: () => void;
  contextNote?: string;
}) {
  const { t, n } = useLanguage();
  const [sending, setSending] = useState(false);
  const [checking, setChecking] = useState(false);
  const [lastSentAt, setLastSentAt] = useState(0);
  const [cooldownSec, setCooldownSec] = useState(0);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!lastSentAt) return;
    const tick = () => setCooldownSec(getCooldownRemainingSeconds(lastSentAt, VERIFY_RESEND_COOLDOWN_MS));
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [lastSentAt]);

  const handleResend = async () => {
    const remaining = getCooldownRemainingSeconds(lastSentAt, VERIFY_RESEND_COOLDOWN_MS);
    if (remaining > 0) {
      setErrorMsg(t(`অনুগ্রহ করে ${n(remaining)} সেকেন্ড অপেক্ষা করে আবার পাঠান।`, `Please wait ${remaining} seconds before resending.`));
      return;
    }
    setSending(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await resendVerificationEmail();
      setLastSentAt(Date.now());
      setSuccessMsg(
        t(
          'যাচাইকরণ লিংক আপনার ইমেইলে পাঠানো হয়েছে। ইনবক্স অথবা স্প্যাম ফোল্ডার দেখুন।',
          'Verification link sent to your email. Please check your inbox or spam folder.',
        ),
      );
    } catch {
      setErrorMsg(t('যাচাইকরণ ইমেইল পাঠানো যায়নি। কিছুক্ষণ পর আবার চেষ্টা করুন।', 'Could not send verification email. Please try again later.'));
    } finally {
      setSending(false);
    }
  };

  const handleCheckVerified = async () => {
    setChecking(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const verified = await refreshAuthVerification();
      if (verified) {
        setSuccessMsg(t('আপনার ইমেইল সফলভাবে যাচাই হয়েছে!', 'Your email has been verified!'));
        onVerified();
      } else {
        setErrorMsg(
          t(
            'এখনো যাচাই সম্পন্ন হয়নি। ইমেইলের লিংকে ক্লিক করার পর আবার যাচাই করুন।',
            'Not verified yet. Click the link in your email, then try checking again.',
          ),
        );
      }
    } catch {
      setErrorMsg(t('অবস্থা যাচাই করা যায়নি। ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন।', 'Could not check status. Check your connection and retry.'));
    } finally {
      setChecking(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: EASE_CIVIC }}
      className="max-w-lg mx-auto my-8 rounded-2xl bg-white dark:bg-[#0F241C] border border-[#E0E7E2] dark:border-[#1D3B2E] p-6 sm:p-8 text-center space-y-5"
    >
      <div className="w-14 h-14 mx-auto rounded-2xl bg-[#D99400]/12 text-[#A97100] dark:text-[#F5B82E] flex items-center justify-center">
        <MailCheck className="w-7 h-7" />
      </div>
      <div className="space-y-2">
        <p className="text-xs font-bold text-[#006A4E] dark:text-[#18C37D]">
          {t('ইমেইল নিরাপত্তা যাচাই', 'Email Security Verification')}
        </p>
        <h2 className="text-2xl font-extrabold text-[#132019] dark:text-[#EFF5F1]">
          {t('ইমেইল যাচাই করুন', 'Verify Your Email')}
        </h2>
        <p className="text-sm text-[#51665A] dark:text-[#9CB5A8] leading-relaxed">
          {t('নিরাপত্তার জন্য তথ্য দেখার আগে আপনার ইমেইল ', 'For security, please verify your email ')}
          {email ? <strong className="text-[#132019] dark:text-[#EFF5F1] break-all">({email})</strong> : ''}{' '}
          {t('যাচাই করুন। আপনার ইনবক্সে একটি যাচাইকরণ লিংক পাঠানো হয়েছে।', 'before accessing data. A verification link has been sent to your inbox.')}
        </p>
        {contextNote && (
          <p className="text-xs font-semibold text-[#006A4E] dark:text-[#18C37D] bg-[#E8F4EE] dark:bg-[#16372A] rounded-xl px-4 py-2.5">
            {contextNote}
          </p>
        )}
      </div>

      {successMsg && (
        <div role="status" className="rounded-xl bg-[#E8F4EE] dark:bg-[#16372A] border border-[#006A4E]/25 px-4 py-3 text-xs font-bold text-[#00513B] dark:text-[#A7F3D0] flex items-center gap-2 text-left">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}
      {errorMsg && (
        <div role="alert" className="rounded-xl bg-[#C62828]/10 border border-[#C62828]/25 px-4 py-3 text-xs font-bold text-[#B71C1C] dark:text-[#FF8A80] flex items-center gap-2 text-left">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="flex flex-col sm:flex-row gap-2.5 justify-center">
        <button
          type="button"
          disabled={checking}
          onClick={handleCheckVerified}
          className="rounded-xl bg-[#006A4E] hover:bg-[#00513B] text-white font-bold px-5 py-2.5 min-h-[44px] inline-flex items-center justify-center gap-2 text-sm cursor-pointer disabled:opacity-60 transition-colors"
        >
          <RefreshCw className={`w-4 h-4 ${checking ? 'animate-spin' : ''}`} />
          {checking ? t('যাচাই হচ্ছে...', 'Checking...') : t('আমি যাচাই করেছি', 'I Have Verified')}
        </button>
        <button
          type="button"
          disabled={sending || cooldownSec > 0}
          onClick={handleResend}
          className="rounded-xl bg-[#E8F4EE] dark:bg-[#16372A] text-[#006A4E] dark:text-[#18C37D] font-bold px-5 py-2.5 min-h-[44px] inline-flex items-center justify-center gap-2 text-sm cursor-pointer disabled:opacity-60"
        >
          <Send className="w-4 h-4" />
          {sending
            ? t('পাঠানো হচ্ছে...', 'Sending...')
            : cooldownSec > 0
              ? t(`আবার পাঠান (${n(cooldownSec)} সে.)`, `Resend (${cooldownSec}s)`)
              : t('পুনরায় লিংক পাঠান', 'Resend Link')}
        </button>
      </div>

      <button
        type="button"
        onClick={onLogout}
        className="rounded-xl border border-[#E0E7E2] dark:border-[#1D3B2E] px-5 py-2 min-h-[40px] font-bold text-xs text-[#51665A] dark:text-[#9CB5A8] inline-flex items-center gap-2 hover:bg-[#F2F5F2] dark:hover:bg-[#142F25] cursor-pointer transition-colors"
      >
        <LogOut className="w-3.5 h-3.5" /> {t('লগআউট', 'Log out')}
      </button>
    </motion.div>
  );
}
