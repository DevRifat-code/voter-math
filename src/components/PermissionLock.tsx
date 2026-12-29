import { useEffect, useState } from 'react';
import { Lock, Phone, Clock3, MailCheck, RefreshCw, Send, LogOut, CheckCircle2, AlertCircle } from 'lucide-react';
import { BRAND_INFO } from '../types/app';
import { refreshAuthVerification, resendVerificationEmail } from '../lib/firebase';
import { getCooldownRemainingSeconds, toBengaliDigits } from '../utils/electionMath';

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
  const isRejected = status === 'rejected';
  const isSuspended = status === 'suspended';

  return (
    <div className="max-w-xl mx-auto my-8 rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-6 sm:p-8 text-center shadow-sm">
      <div
        className={`w-16 h-16 mx-auto mb-4 rounded-full flex items-center justify-center ${
          isRejected || isSuspended
            ? 'bg-[#D32F2F]/12 text-[#D32F2F] dark:text-[#EF5350]'
            : 'bg-[#F2A900]/15 text-[#9A6B00] dark:text-[#F5B82E]'
        }`}
      >
        {isRejected || isSuspended ? <Lock className="w-8 h-8" /> : <Clock3 className="w-8 h-8" />}
      </div>
      <div className="inline-flex items-center gap-2 rounded-full bg-[#E6F4EA] dark:bg-[#16372A] px-3.5 py-1 text-xs font-extrabold text-[#006A4E] dark:text-[#19C37D] mb-3">
        <span>{roleLabel}</span>
        <span>·</span>
        <span>
          {isRejected ? 'আবেদন বাতিল হয়েছে' : isSuspended ? 'অ্যাকাউন্ট স্থগিত' : 'অনুমোদনের অপেক্ষায়'}
        </span>
      </div>
      <h2 className="text-2xl md:text-3xl font-extrabold text-[#1A1A1A] dark:text-white mb-2">
        {isRejected
          ? 'আপনার আবেদনটি বাতিল করা হয়েছে'
          : isSuspended
            ? 'আপনার অ্যাকাউন্টটি সাময়িকভাবে স্থগিত'
            : 'আপনার অ্যাকাউন্ট অনুমোদনের অপেক্ষায়'}
      </h2>
      <p className="text-base text-[#555555] dark:text-[#B6C7BE] mb-6 leading-relaxed">
        {isRejected
          ? `${userName ? `${userName}, ` : ''}আপনার প্রার্থী (অ্যাডমিন) নিবন্ধনের আবেদনটি অনুমোদিত হয়নি। বিস্তারিত জানতে নিচের নম্বরে যোগাযোগ করুন।`
          : isSuspended
            ? `${userName ? `${userName}, ` : ''}আপনার অ্যাকাউন্টটি বর্তমানে স্থগিত আছে। পুনরায় চালু করতে অ্যাডমিনের সাথে যোগাযোগ করুন।`
            : `${userName ? `${userName}, ` : ''}আপনার প্রার্থী (অ্যাডমিন) নিবন্ধনের অনুরোধ সুপার অ্যাডমিনের কাছে পাঠানো হয়েছে। অনুমোদন হওয়ার পর আপনি আপনার প্রার্থী প্যানেল ও মাঠ কর্মী ব্যবস্থাপনা চালু করতে পারবেন।`}
      </p>
      <div className="rounded-2xl bg-[#E6F4EA] dark:bg-[#16372A] p-5 mb-6">
        <p className="text-sm text-[#1A1A1A] dark:text-[#DCE6DE] mb-1">দ্রুত অনুমোদনের জন্য কল বা WhatsApp করুন:</p>
        <a
          href={`tel:${BRAND_INFO.phonePrimary.replace(/-/g, '')}`}
          className="inline-flex items-center gap-2 text-2xl font-extrabold text-[#006A4E] dark:text-[#19C37D] tabular-nums"
        >
          <Phone className="w-6 h-6" />
          {BRAND_INFO.phonePrimary}
        </a>
        <p className="text-sm text-[#555555] dark:text-[#B6C7BE] mt-1 tabular-nums">
          বিকল্প নম্বর: {BRAND_INFO.phoneSecondary}
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <a
          href={`https://wa.me/${BRAND_INFO.whatsappNumber}?text=${encodeURIComponent(`আসসালামু আলাইকুম, আমি ভোটের মাঠ অ্যাপে প্রার্থী (অ্যাডমিন) হিসেবে নিবন্ধন করেছি (${userName || 'প্রার্থী'})। অনুগ্রহ করে অনুমোদন দিন।`)}`}
          target="_blank"
          rel="noopener noreferrer"
          className="rounded-full bg-[#006A4E] text-white font-bold px-6 py-3 min-h-[48px] inline-flex items-center gap-2 hover:bg-[#00523C] transition"
        >
          WhatsApp-এ জানান
        </a>
        <button
          type="button"
          onClick={onLogout}
          className="rounded-full border border-[#DCE6DE] dark:border-[#214738] px-6 py-3 min-h-[48px] font-semibold text-[#1A1A1A] dark:text-white hover:bg-black/5 dark:hover:bg-white/5 transition cursor-pointer"
        >
          লগআউট
        </button>
      </div>
    </div>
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
  return (
    <div className="max-w-xl mx-auto my-8 rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-8 text-center shadow-sm">
      <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-[#D32F2F]/12 text-[#D32F2F] dark:text-[#EF5350] flex items-center justify-center">
        <Lock className="w-8 h-8" />
      </div>
      <h2 className="text-2xl font-extrabold text-[#1A1A1A] dark:text-white mb-2">
        {featureLabel}
      </h2>
      <p className="text-base text-[#555555] dark:text-[#B6C7BE] mb-6">
        এই সুবিধাটি আপনার অ্যাকাউন্টে চালু নেই — চালু করতে কল করুন{' '}
        <span className="font-bold text-[#006A4E] dark:text-[#19C37D] tabular-nums">{BRAND_INFO.phonePrimary}</span>
      </p>
      <div className="flex flex-wrap items-center justify-center gap-3">
        {!isLoggedIn && (
          <button
            type="button"
            onClick={onGoLogin}
            className="rounded-full bg-[#006A4E] text-white font-bold px-6 py-3 min-h-[48px] hover:bg-[#00523C] transition cursor-pointer"
          >
            লগইন / অ্যাকাউন্ট খুলুন
          </button>
        )}
        <a
          href={`tel:${BRAND_INFO.phonePrimary.replace(/-/g, '')}`}
          className="rounded-full bg-[#E6F4EA] dark:bg-[#16372A] text-[#006A4E] dark:text-[#19C37D] font-bold px-6 py-3 min-h-[48px] inline-flex items-center gap-2 tabular-nums"
        >
          <Phone className="w-5 h-5" />
          কল করুন {BRAND_INFO.phonePrimary}
        </a>
      </div>
    </div>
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
  const [sending, setSending] = useState(false);
  const [checking, setChecking] = useState(false);
  const [lastSentAt, setLastSentAt] = useState(0);
  const [cooldownSec, setCooldownSec] = useState(0);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!lastSentAt) return;
    const tick = () => {
      setCooldownSec(getCooldownRemainingSeconds(lastSentAt, VERIFY_RESEND_COOLDOWN_MS));
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [lastSentAt]);

  const handleResend = async () => {
    const remaining = getCooldownRemainingSeconds(lastSentAt, VERIFY_RESEND_COOLDOWN_MS);
    if (remaining > 0) {
      setErrorMsg(`অনুগ্রহ করে ${toBengaliDigits(remaining)} সেকেন্ড অপেক্ষা করে আবার পাঠান।`);
      return;
    }
    setSending(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await resendVerificationEmail();
      setLastSentAt(Date.now());
      setSuccessMsg('যাচাইকরণ লিংক আপনার ইমেইলে পাঠানো হয়েছে। ইনবক্স অথবা স্প্যাম ফোল্ডার দেখুন।');
    } catch {
      setErrorMsg('যাচাইকরণ ইমেইল পাঠানো যায়নি। কিছুক্ষণ পর আবার চেষ্টা করুন।');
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
        setSuccessMsg('আপনার ইমেইল সফলভাবে যাচাই হয়েছে!');
        onVerified();
      } else {
        setErrorMsg('এখনো যাচাই সম্পন্ন হয়নি। ইমেইলের লিংকে ক্লিক করার পর আবার যাচাই করুন।');
      }
    } catch {
      setErrorMsg('অবস্থা যাচাই করা যায়নি। ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন।');
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="max-w-xl mx-auto my-8 rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-6 sm:p-8 text-center shadow-sm space-y-5">
      <div className="w-16 h-16 mx-auto rounded-full bg-[#F2A900]/15 text-[#9A6B00] dark:text-[#F5B82E] flex items-center justify-center">
        <MailCheck className="w-8 h-8" />
      </div>
      <div className="space-y-2">
        <span className="inline-flex items-center rounded-full bg-[#E6F4EA] dark:bg-[#16372A] px-3.5 py-1 text-xs font-extrabold text-[#006A4E] dark:text-[#19C37D]">
          ইমেইল নিরাপত্তা যাচাই
        </span>
        <h2 className="text-2xl md:text-3xl font-extrabold text-[#1A1A1A] dark:text-white">
          ইমেইল যাচাই করুন
        </h2>
        <p className="text-sm sm:text-base text-[#555555] dark:text-[#B6C7BE] leading-relaxed">
          নিরাপত্তার জন্য তথ্য দেখার আগে আপনার ইমেইল{' '}
          {email ? <strong className="text-[#1A1A1A] dark:text-white break-all">({email})</strong> : ''}{' '}
          যাচাই করা প্রয়োজন। আমরা আপনার ইনবক্সে একটি যাচাইকরণ লিংক পাঠিয়েছি।
        </p>
        {contextNote && (
          <p className="text-xs font-semibold text-[#006A4E] dark:text-[#19C37D] bg-[#E6F4EA] dark:bg-[#16372A] rounded-2xl px-4 py-2.5">
            {contextNote}
          </p>
        )}
      </div>

      {successMsg && (
        <div role="status" className="rounded-2xl bg-[#E6F4EA] dark:bg-[#16372A] border border-[#006A4E]/30 px-4 py-3 text-sm font-bold text-[#00523C] dark:text-[#A7F3D0] flex items-center gap-2 text-left">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}
      {errorMsg && (
        <div role="alert" className="rounded-2xl bg-[#D32F2F]/10 border border-[#D32F2F]/30 px-4 py-3 text-sm font-bold text-[#B71C1C] dark:text-[#FF8A80] flex items-center gap-2 text-left">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="flex flex-col sm:flex-row flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          disabled={checking}
          onClick={handleCheckVerified}
          className="w-full sm:w-auto rounded-full bg-[#006A4E] hover:bg-[#00523C] text-white font-bold px-6 py-3 min-h-[48px] inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
        >
          <RefreshCw className={`w-4 h-4 ${checking ? 'animate-spin' : ''}`} />
          {checking ? 'যাচাই হচ্ছে...' : 'আমি যাচাই করেছি (রিফ্রেশ)'}
        </button>
        <button
          type="button"
          disabled={sending || cooldownSec > 0}
          onClick={handleResend}
          className="w-full sm:w-auto rounded-full bg-[#E6F4EA] dark:bg-[#16372A] text-[#006A4E] dark:text-[#19C37D] font-bold px-6 py-3 min-h-[48px] inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
        >
          <Send className="w-4 h-4" />
          {sending
            ? 'পাঠানো হচ্ছে...'
            : cooldownSec > 0
              ? `আবার পাঠান (${toBengaliDigits(cooldownSec)} সে.)`
              : 'যাচাইকরণ ইমেইল আবার পাঠান'}
        </button>
      </div>

      <div className="pt-2">
        <button
          type="button"
          onClick={onLogout}
          className="rounded-full border border-[#DCE6DE] dark:border-[#214738] px-6 py-2.5 min-h-[44px] font-semibold text-sm text-[#1A1A1A] dark:text-white inline-flex items-center gap-2 hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          লগআউট
        </button>
      </div>
    </div>
  );
}
