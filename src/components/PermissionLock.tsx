import { Lock, Phone, Clock3 } from 'lucide-react';
import { BRAND_INFO } from '../types/app';

export function PendingApprovalScreen({ userName, onLogout }: { userName?: string; onLogout: () => void }) {
  return (
    <div className="max-w-xl mx-auto my-8 rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-8 text-center shadow-sm">
      <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-[#F2A900]/15 text-[#9A6B00] dark:text-[#F5B82E] flex items-center justify-center">
        <Clock3 className="w-8 h-8" />
      </div>
      <h2 className="text-2xl md:text-3xl font-extrabold text-[#1A1A1A] dark:text-white mb-2">
        আপনার অ্যাকাউন্ট অনুমোদনের অপেক্ষায় আছে
      </h2>
      <p className="text-base text-[#555555] dark:text-[#B6C7BE] mb-6">
        {userName ? `${userName}, ` : ''}ধন্যবাদ! অ্যাডমিন আপনার অ্যাকাউন্ট যাচাই করে চালু করে দেওয়ার পর আপনি সব অনুমোদিত সুবিধা ব্যবহার করতে পারবেন।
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
          href={`https://wa.me/${BRAND_INFO.whatsappNumber}?text=${encodeURIComponent(`আসসালামু আলাইকুম, আমি ভোটের মাঠ অ্যাপে নতুন অ্যাকাউন্ট খুলেছি (${userName || 'ব্যবহারকারী'})। অনুগ্রহ করে অনুমোদন দিন।`)}`}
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
