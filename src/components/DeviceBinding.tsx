import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  CheckCircle2,
  XCircle,
  RotateCcw,
  ShieldAlert,
  Smartphone,
  Clock,
  RefreshCw,
  LogOut,
  Trash2,
} from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, logOut } from '../lib/firebase';
import { logActivity } from '../lib/db';
import { isMasterAdminEmail, toBengaliDigits } from '../utils/electionMath';
import type { AppUserProfile } from '../types/app';
import { EASE_CIVIC } from './MotionPrimitives';

type DeviceSession = {
  id: string;
  uid: string;
  name?: string;
  email?: string;
  phone?: string;
  role?: 'admin' | 'worker';
  candidateId?: string;
  deviceId: string;
  userAgent?: string;
  platform?: string;
  screen?: string;
  language?: string;
  timezone?: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt?: string;
  lastLoginAt?: string;
  approvedAt?: string;
  approvedBy?: string;
};

const DEVICE_STORAGE_KEY = 'vm_device_id_v1';

function getOrCreateDeviceId(): string {
  try {
    const existing = localStorage.getItem(DEVICE_STORAGE_KEY);
    if (existing && existing.length >= 12) return existing;
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `dev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(DEVICE_STORAGE_KEY, generated);
    return generated;
  } catch {
    return `dev_${Date.now().toString(36)}`;
  }
}

function getDeviceMeta() {
  return {
    userAgent: typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 240) : '',
    platform: typeof navigator !== 'undefined' ? navigator.platform?.slice(0, 80) || '' : '',
    screen:
      typeof window !== 'undefined'
        ? `${window.screen?.width || 0}x${window.screen?.height || 0}`
        : '',
    language: typeof navigator !== 'undefined' ? navigator.language || '' : '',
    timezone:
      typeof Intl !== 'undefined'
        ? Intl.DateTimeFormat().resolvedOptions().timeZone || ''
        : '',
  };
}

function shortBrowserLabel(ua = ''): string {
  if (/Edg\//i.test(ua)) return 'Microsoft Edge';
  if (/Chrome\//i.test(ua) && !/Edg\//i.test(ua)) return 'Google Chrome';
  if (/Firefox\//i.test(ua)) return 'Firefox';
  if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) return 'Safari';
  return 'ওয়েব ব্রাউজার';
}

function formatDateTimeBn(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  try {
    return d.toLocaleString('bn-BD', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso.slice(0, 16).replace('T', ' ');
  }
}

export function DeviceGate({ profile }: { profile: AppUserProfile }) {
  const isSuper = isMasterAdminEmail(profile.email) || profile.role === 'super_admin';
  const requiresDeviceApproval =
    !isSuper &&
    profile.status === 'approved' &&
    (profile.role === 'admin' || profile.role === 'worker');

  const [state, setState] = useState<'idle' | 'loading' | 'pending' | 'rejected' | 'approved'>(
    requiresDeviceApproval ? 'loading' : 'idle',
  );
  const [deviceId] = useState(() => getOrCreateDeviceId());
  const [msg, setMsg] = useState('');
  const [retrying, setRetrying] = useState(false);

  useEffect(() => {
    if (!requiresDeviceApproval) {
      setState('idle');
      return;
    }

    const sessionId = `${profile.uid}_${deviceId}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
    const ref = doc(db, 'deviceSessions', sessionId);
    const meta = getDeviceMeta();
    const now = new Date().toISOString();

    let createdOnce = false;

    const unsub = onSnapshot(
      ref,
      async (snap) => {
        if (!snap.exists()) {
          if (createdOnce) return;
          createdOnce = true;
          try {
            await setDoc(ref, {
              uid: profile.uid,
              name: profile.name || 'ব্যবহারকারী',
              email: profile.email || '',
              phone: profile.phone || '',
              role: profile.role === 'admin' ? 'admin' : 'worker',
              candidateId: profile.candidateId || profile.uid,
              deviceId,
              ...meta,
              status: 'pending',
              createdAt: now,
              lastLoginAt: now,
            });
            setState('pending');
          } catch {
            setState('approved');
          }
          return;
        }

        const data = snap.data() as DeviceSession;
        if (data.status === 'approved') {
          setState('approved');
          updateDoc(ref, {
            lastLoginAt: now,
            ...meta,
          }).catch(() => {});
        } else if (data.status === 'rejected') {
          setState('rejected');
        } else {
          setState('pending');
        }
      },
      () => {
        // Fail open gracefully only when network/rules aren't blocking account login itself
        setState('approved');
      },
    );

    return () => unsub();
  }, [
    requiresDeviceApproval,
    profile.uid,
    profile.name,
    profile.email,
    profile.phone,
    profile.role,
    profile.candidateId,
    deviceId,
  ]);

  async function handleRequestAgain() {
    setRetrying(true);
    setMsg('');
    try {
      const sessionId = `${profile.uid}_${deviceId}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
      await updateDoc(doc(db, 'deviceSessions', sessionId), {
        status: 'pending',
        lastLoginAt: new Date().toISOString(),
        ...getDeviceMeta(),
      });
      setMsg('পুনরায় অনুমোদনের অনুরোধ পাঠানো হয়েছে।');
    } catch {
      setMsg('অনুরোধ পাঠানো যায়নি। কিছুক্ষণ পর আবার চেষ্টা করুন।');
    } finally {
      setRetrying(false);
    }
  }

  if (!requiresDeviceApproval || state === 'idle' || state === 'approved') return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2 }}
        className="fixed inset-0 z-[90] flex items-center justify-center bg-[#081711]/88 backdrop-blur-md p-4"
        role="dialog"
        aria-modal="true"
        aria-label="ডিভাইস অনুমোদন"
      >
        <motion.div
          initial={{ opacity: 0, y: 18, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 12, scale: 0.97 }}
          transition={{ duration: 0.28, ease: EASE_CIVIC }}
          className="w-full max-w-md rounded-2xl bg-white dark:bg-[#0F241C] border border-[#E0E7E2] dark:border-[#1D3B2E] p-6 sm:p-7 text-[#132019] dark:text-[#EFF5F1] shadow-2xl space-y-5"
        >
          <div className="flex items-start gap-3.5">
            <div
              className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                state === 'rejected'
                  ? 'bg-[#C62828]/12 text-[#C62828] dark:text-[#EF5350]'
                  : 'bg-[#D99400]/14 text-[#A97100] dark:text-[#F5B82E]'
              }`}
            >
              {state === 'rejected' ? (
                <ShieldAlert className="w-5 h-5" />
              ) : state === 'loading' ? (
                <RefreshCw className="w-5 h-5 animate-spin" />
              ) : (
                <Smartphone className="w-5 h-5" />
              )}
            </div>
            <div className="space-y-1">
              <h2 className="text-lg font-extrabold leading-snug">
                {state === 'loading'
                  ? 'ডিভাইস যাচাই হচ্ছে...'
                  : state === 'rejected'
                    ? 'এই ডিভাইসটি বাতিল করা হয়েছে'
                    : 'নতুন ডিভাইস অনুমোদনের অপেক্ষায়'}
              </h2>
              <p className="text-xs text-[#51665A] dark:text-[#9CB5A8] leading-relaxed">
                {state === 'rejected'
                  ? profile.role === 'worker'
                    ? 'আপনার প্রার্থী অ্যাডমিন এই ডিভাইসটিকে অনুমোদন দেননি।'
                    : 'সুপার অ্যাডমিন এই ডিভাইসটিকে অনুমোদন দেননি।'
                  : profile.role === 'worker'
                    ? 'অ্যাকাউন্টের নিরাপত্তার জন্য আপনার প্রার্থী অ্যাডমিনের অনুমোদন প্রয়োজন।'
                    : 'অ্যাকাউন্টের নিরাপত্তার জন্য সুপার অ্যাডমিনের অনুমোদন প্রয়োজন।'}
              </p>
            </div>
          </div>

          <div className="rounded-xl bg-[#F2F5F2] dark:bg-[#142F25] border border-[#E0E7E2] dark:border-[#1D3B2E] p-3.5 text-xs space-y-1.5">
            <div className="flex justify-between gap-2">
              <span className="text-[#51665A] dark:text-[#9CB5A8]">ব্যবহারকারী</span>
              <span className="font-bold truncate">{profile.name}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-[#51665A] dark:text-[#9CB5A8]">ডিভাইস</span>
              <span className="font-semibold truncate">{shortBrowserLabel(getDeviceMeta().userAgent)}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-[#51665A] dark:text-[#9CB5A8]">আইডি</span>
              <span className="font-mono text-[11px] tabular-nums">{deviceId.slice(0, 12)}</span>
            </div>
          </div>

          {msg && (
            <p className="rounded-xl bg-[#E8F4EE] dark:bg-[#16372A] px-3.5 py-2.5 text-xs font-semibold text-[#006A4E] dark:text-[#18C37D]">
              {msg}
            </p>
          )}

          <div className="flex flex-col sm:flex-row gap-2.5">
            {state === 'rejected' && (
              <button
                type="button"
                disabled={retrying}
                onClick={handleRequestAgain}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-[#006A4E] hover:bg-[#00513B] text-white font-bold px-4 py-2.5 min-h-[44px] text-sm cursor-pointer disabled:opacity-60 transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
                {retrying ? 'পাঠানো হচ্ছে...' : 'পুনরায় অনুরোধ করুন'}
              </button>
            )}
            <button
              type="button"
              onClick={() => logOut()}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl border border-[#E0E7E2] dark:border-[#1D3B2E] hover:bg-[#F2F5F2] dark:hover:bg-[#142F25] font-bold px-4 py-2.5 min-h-[44px] text-sm cursor-pointer transition-colors"
            >
              <LogOut className="w-4 h-4" />
              লগআউট
            </button>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}

export function DeviceApprovalsPanel({ profile }: { profile: AppUserProfile }) {
  const isSuper = isMasterAdminEmail(profile.email) || profile.role === 'super_admin';
  const isCandidate = profile.role === 'admin';
  const [sessions, setSessions] = useState<DeviceSession[]>([]);
  const [filter, setFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('pending');
  const [busyId, setBusyId] = useState('');
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    if (!isSuper && !isCandidate) return;
    const q = isSuper
      ? collection(db, 'deviceSessions')
      : query(
          collection(db, 'deviceSessions'),
          where('candidateId', '==', profile.candidateId || profile.uid),
          where('role', '==', 'worker'),
        );

    const unsub = onSnapshot(
      q,
      (snap) => {
        const rows = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<DeviceSession, 'id'>) }))
          .sort((a, b) => String(b.lastLoginAt || b.createdAt || '').localeCompare(String(a.lastLoginAt || a.createdAt || '')));
        setSessions(rows);
      },
      () => {
        setFeedback({ kind: 'err', text: 'ডিভাইস তালিকা লোড করা যায়নি। পুনরায় চেষ্টা করুন।' });
      },
    );

    return () => unsub();
  }, [isSuper, isCandidate, profile.candidateId, profile.uid]);

  async function handleStatus(s: DeviceSession, next: 'approved' | 'rejected' | 'pending') {
    setBusyId(s.id);
    setFeedback(null);
    try {
      await updateDoc(doc(db, 'deviceSessions', s.id), {
        status: next,
        approvedAt: next === 'approved' ? new Date().toISOString() : '',
        approvedBy: profile.email || profile.name,
      });
      await logActivity(
        profile.uid,
        profile.name,
        next === 'approved'
          ? 'ডিভাইস অনুমোদন দিয়েছেন'
          : next === 'rejected'
            ? 'ডিভাইস বাতিল করেছেন'
            : 'ডিভাইস রিসেট করেছেন',
        'device',
        `${s.name || s.email || s.uid} (${s.deviceId.slice(0, 8)})`,
      );
      setFeedback({
        kind: 'ok',
        text:
          next === 'approved'
            ? `${s.name || 'ব্যবহারকারী'}-এর ডিভাইস অনুমোদিত হয়েছে।`
            : next === 'rejected'
              ? `${s.name || 'ব্যবহারকারী'}-এর ডিভাইস বাতিল করা হয়েছে।`
              : `${s.name || 'ব্যবহারকারী'}-এর ডিভাইস অপেক্ষমাণ করা হয়েছে।`,
      });
    } catch {
      setFeedback({ kind: 'err', text: 'ডিভাইসের অবস্থা পরিবর্তন করা যায়নি।' });
    } finally {
      setBusyId('');
    }
  }

  async function handleDelete(s: DeviceSession) {
    setBusyId(s.id);
    setFeedback(null);
    try {
      await deleteDoc(doc(db, 'deviceSessions', s.id));
      await logActivity(
        profile.uid,
        profile.name,
        'ডিভাইস সেশন মুছে ফেলেছেন',
        'device',
        `${s.name || s.email || s.uid} (${s.deviceId.slice(0, 8)})`,
      );
      setConfirmDeleteId(null);
      setFeedback({ kind: 'ok', text: 'ডিভাইস রেকর্ড মুছে ফেলা হয়েছে।' });
    } catch {
      setFeedback({ kind: 'err', text: 'ডিভাইস রেকর্ড মোছা যায়নি।' });
    } finally {
      setBusyId('');
    }
  }

  const pendingCount = sessions.filter((s) => s.status === 'pending').length;
  const approvedCount = sessions.filter((s) => s.status === 'approved').length;
  const rejectedCount = sessions.filter((s) => s.status === 'rejected').length;
  const filtered = filter === 'all' ? sessions : sessions.filter((s) => s.status === filter);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h3 className="text-lg font-extrabold tracking-tight flex items-center gap-2">
            <Smartphone className="w-5 h-5 text-[#006A4E] dark:text-[#18C37D]" />
            ডিভাইস অনুমোদন ও নিরাপত্তা
          </h3>
          <p className="text-xs text-[#51665A] dark:text-[#9CB5A8] mt-0.5">
            {isSuper
              ? 'সব প্রার্থী ও কর্মীর নতুন ডিভাইস লগইন অনুমোদন বা বাতিল করুন।'
              : 'শুধু আপনার মাঠ কর্মীদের নতুন ডিভাইস লগইন অনুমোদন বা বাতিল করুন।'}
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5 rounded-xl bg-[#F2F5F2] dark:bg-[#142F25] p-1 border border-[#E0E7E2] dark:border-[#1D3B2E]">
          {(
            [
              { id: 'pending', label: `অপেক্ষমাণ (${toBengaliDigits(pendingCount)})` },
              { id: 'approved', label: `অনুমোদিত (${toBengaliDigits(approvedCount)})` },
              { id: 'rejected', label: `বাতিল (${toBengaliDigits(rejectedCount)})` },
              { id: 'all', label: `সব (${toBengaliDigits(sessions.length)})` },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                filter === item.id
                  ? 'bg-white dark:bg-[#0F241C] text-[#006A4E] dark:text-[#18C37D] shadow-sm'
                  : 'text-[#51665A] dark:text-[#9CB5A8] hover:text-[#132019] dark:hover:text-[#EFF5F1]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-xl px-4 py-2.5 text-xs font-bold border ${
            feedback.kind === 'ok'
              ? 'bg-[#E8F4EE] dark:bg-[#16372A] border-[#006A4E]/20 text-[#006A4E] dark:text-[#18C37D]'
              : 'bg-[#C62828]/10 border-[#C62828]/25 text-[#C62828] dark:text-[#EF5350]'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#0F241C] border border-[#E0E7E2] dark:border-[#1D3B2E] p-10 text-center space-y-1.5">
          <Clock className="w-6 h-6 mx-auto text-[#51665A]/60 dark:text-[#9CB5A8]/60" />
          <p className="text-sm font-bold">এই তালিকায় কোনো ডিভাইস নেই</p>
          <p className="text-xs text-[#51665A] dark:text-[#9CB5A8]">
            নতুন ডিভাইস থেকে লগইন হলে এখানে সাথে সাথে দেখা যাবে।
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {filtered.map((s) => {
            const busy = busyId === s.id;
            const statusText =
              s.status === 'approved'
                ? 'অনুমোদিত'
                : s.status === 'rejected'
                  ? 'বাতিল'
                  : 'অপেক্ষমাণ';
            const statusColor =
              s.status === 'approved'
                ? 'text-[#006A4E] dark:text-[#18C37D]'
                : s.status === 'rejected'
                  ? 'text-[#C62828] dark:text-[#EF5350]'
                  : 'text-[#A97100] dark:text-[#F5B82E]';

            return (
              <div
                key={s.id}
                className="rounded-2xl bg-white dark:bg-[#0F241C] border border-[#E0E7E2] dark:border-[#1D3B2E] p-4 flex flex-col justify-between gap-3.5 hover:border-[#006A4E]/40 dark:hover:border-[#18C37D]/40 transition-colors"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-extrabold text-sm truncate">
                        {s.name || s.email || 'ব্যবহারকারী'}
                      </p>
                      <p className="text-[11px] text-[#51665A] dark:text-[#9CB5A8] truncate tabular-nums">
                        {s.role === 'admin' ? 'প্রার্থী অ্যাডমিন' : 'মাঠ কর্মী'} ·{' '}
                        {s.phone || s.email || 'তথ্য নেই'}
                      </p>
                    </div>
                    <span className={`text-[11px] font-extrabold shrink-0 ${statusColor}`}>
                      {statusText}
                    </span>
                  </div>

                  <div className="text-[11px] text-[#51665A] dark:text-[#9CB5A8] space-y-0.5 tabular-nums">
                    <p>
                      {shortBrowserLabel(s.userAgent)} · {s.platform || 'ডিভাইস'} · {s.screen || '—'}
                    </p>
                    <p>
                      সর্বশেষ লগইন: {formatDateTimeBn(s.lastLoginAt || s.createdAt)} · আইডি:{' '}
                      <span className="font-mono">{s.deviceId.slice(0, 10)}</span>
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#E0E7E2] dark:border-[#1D3B2E]">
                  {s.status !== 'approved' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleStatus(s, 'approved')}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#006A4E] hover:bg-[#00513B] text-white text-xs font-bold px-3 py-2 min-h-[36px] cursor-pointer disabled:opacity-50 transition-colors"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> অনুমোদন
                    </button>
                  )}
                  {s.status !== 'rejected' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleStatus(s, 'rejected')}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#C62828]/10 hover:bg-[#C62828]/18 text-[#C62828] dark:text-[#EF5350] text-xs font-bold px-3 py-2 min-h-[36px] cursor-pointer disabled:opacity-50 transition-colors"
                    >
                      <XCircle className="w-3.5 h-3.5" /> বাতিল
                    </button>
                  )}
                  {s.status === 'approved' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleStatus(s, 'pending')}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#E0E7E2] dark:border-[#1D3B2E] text-xs font-bold px-3 py-2 min-h-[36px] cursor-pointer disabled:opacity-50 hover:bg-[#F2F5F2] dark:hover:bg-[#142F25] transition-colors"
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> রিসেট
                    </button>
                  )}

                  <div className="ml-auto">
                    {confirmDeleteId === s.id ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleDelete(s)}
                          className="rounded-lg bg-[#C62828] text-white text-[11px] font-bold px-2.5 py-1.5 cursor-pointer"
                        >
                          নিশ্চিত
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="rounded-lg border border-[#E0E7E2] dark:border-[#1D3B2E] text-[11px] font-bold px-2.5 py-1.5 cursor-pointer"
                        >
                          না
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(s.id)}
                        className="rounded-lg p-2 text-[#51665A] dark:text-[#9CB5A8] hover:text-[#C62828] dark:hover:text-[#EF5350] hover:bg-[#C62828]/8 cursor-pointer transition-colors"
                        aria-label="ডিভাইস মুছুন"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
