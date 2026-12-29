import React, { useState } from 'react';
import { LogIn, LogOut, Shield, MapPin, Check, User } from 'lucide-react';
import { BRAND_INFO, FEATURE_LIST, type AppUserProfile, type AppView } from '../types/app';
import { PendingApprovalScreen } from './PermissionLock';
import { hasFeaturePermission } from '../utils/electionMath';

interface Props {
  isAuthenticated: boolean;
  authEmail?: string | null;
  profile: AppUserProfile | null;
  onGoogleLogin: () => Promise<void>;
  onCompleteProfile: (data: { name: string; phone: string; post: string; union: string; ward: string }) => Promise<void>;
  onUpdateProfile: (data: Partial<Pick<AppUserProfile, 'name' | 'phone' | 'post' | 'union' | 'ward' | 'symbol' | 'locationConsent'>>) => Promise<void>;
  onLogout: () => Promise<void>;
  onNavigate: (view: AppView) => void;
}

const inputCls =
  'w-full min-h-[48px] rounded-2xl border border-[#DCE6DE] dark:border-[#214738] bg-[#FFFDF8] dark:bg-[#0B1F17] px-4 py-2.5 text-base text-[#1A1A1A] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#006A4E]';

export function AccountPanel({
  isAuthenticated,
  authEmail,
  profile,
  onGoogleLogin,
  onCompleteProfile,
  onUpdateProfile,
  onLogout,
  onNavigate,
}: Props) {
  const [name, setName] = useState(profile?.name || '');
  const [phone, setPhone] = useState(profile?.phone || '');
  const [post, setPost] = useState(profile?.post || 'মেম্বার');
  const [union, setUnion] = useState(profile?.union || '');
  const [ward, setWard] = useState(profile?.ward || '');
  const [symbol, setSymbol] = useState(profile?.symbol || '');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  if (!isAuthenticated) {
    return (
      <div className="max-w-lg mx-auto my-8 rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-8 text-center space-y-5 shadow-sm">
        <div className="w-16 h-16 mx-auto rounded-full bg-[#E6F4EA] dark:bg-[#16372A] text-[#006A4E] dark:text-[#19C37D] flex items-center justify-center">
          <User className="w-8 h-8" />
        </div>
        <h2 className="text-2xl sm:text-3xl font-extrabold text-[#1A1A1A] dark:text-white">
          লগইন / অ্যাকাউন্ট খুলুন
        </h2>
        <p className="text-base text-[#555555] dark:text-[#B6C7BE]">
          ভোটার স্লিপ, ভোটার হিসাব, ডিজাইন, প্রতিশ্রুতি ট্র্যাকার ও খাতা ব্যবহার করতে লগইন করুন। আপনার অ্যাকাউন্ট, অনুমোদন ও সব ডেটা একই কেন্দ্রীয় ডাটাবেসে নিরাপদে সংরক্ষিত থাকে।
        </p>
        <button
          type="button"
          onClick={async () => {
            setBusy(true);
            setMsg(null);
            try {
              await onGoogleLogin();
            } catch {
              setMsg('লগইন করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।');
            } finally {
              setBusy(false);
            }
          }}
          disabled={busy}
          className="w-full rounded-full bg-[#006A4E] hover:bg-[#00523C] dark:bg-[#19C37D] dark:text-[#0B1F17] text-white font-extrabold text-base py-4 min-h-[54px] inline-flex items-center justify-center gap-2 cursor-pointer transition"
        >
          <LogIn className="w-5 h-5" />
          {busy ? 'চালু হচ্ছে...' : 'Google দিয়ে নিরাপদে লগইন করুন'}
        </button>
        {msg && <p className="text-sm font-semibold text-[#D32F2F]">{msg}</p>}
        <p className="text-xs text-[#555555] dark:text-[#B6C7BE]">
          সহায়তার জন্য কল / WhatsApp: <span className="tabular-nums font-bold">{BRAND_INFO.phonePrimary}</span>
        </p>
      </div>
    );
  }

  // Signed in with Google, now complete Bangla profile for shared DB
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
      } catch {
        setMsg('প্রোফাইল তৈরি করা যায়নি। আবার চেষ্টা করুন।');
      } finally {
        setBusy(false);
      }
    };

    return (
      <form
        onSubmit={handleComplete}
        className="max-w-lg mx-auto my-8 rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-6 sm:p-8 space-y-4 shadow-sm"
      >
        <h2 className="text-2xl font-extrabold text-[#006A4E] dark:text-[#19C37D]">
          আপনার তথ্য সম্পন্ন করুন
        </h2>
        <p className="text-xs text-[#555555] dark:text-[#B6C7BE]">{authEmail}</p>
        <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="আপনার পূর্ণ নাম *" className={inputCls} />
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
        {msg && <p className="text-sm font-semibold text-[#D32F2F]">{msg}</p>}
        <button type="submit" disabled={busy} className="w-full rounded-full bg-[#006A4E] text-white font-extrabold py-3.5 min-h-[52px] cursor-pointer">
          {busy ? 'সংরক্ষণ হচ্ছে...' : 'অ্যাকাউন্ট জমা দিন'}
        </button>
      </form>
    );
  }

  // Pending / Suspended screen for non-admin users
  if (profile.role !== 'admin' && profile.status !== 'approved') {
    return <PendingApprovalScreen userName={profile.name} onLogout={onLogout} />;
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-bold text-[#006A4E] dark:text-[#19C37D]">
            {profile.role === 'admin' ? '👑 মাস্টার অ্যাডমিন' : profile.role === 'worker' ? 'কর্মী অ্যাকাউন্ট' : 'অনুমোদিত অ্যাকাউন্ট'}
          </p>
          <h2 className="text-2xl font-extrabold mt-0.5">{profile.name}</h2>
          <p className="text-sm text-[#555555] dark:text-[#B6C7BE] tabular-nums">
            {profile.phone} {profile.union ? `· ${profile.union}` : ''} {profile.ward ? `· ${profile.ward}` : ''}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {profile.role === 'admin' && (
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className="rounded-full bg-[#D32F2F] text-white font-bold px-5 py-2.5 min-h-[44px] inline-flex items-center gap-2 cursor-pointer"
            >
              <Shield className="w-4 h-4" /> অ্যাডমিন প্যানেল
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
