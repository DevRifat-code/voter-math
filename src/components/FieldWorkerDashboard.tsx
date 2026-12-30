import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ClipboardList,
  MapPin,
  PlusCircle,
  RefreshCw,
  BarChart3,
  Check,
  CheckCircle2,
  Megaphone,
  Video,
  Copy,
  ExternalLink,
  Share2,
  WifiOff,
  Clock,
  LayoutDashboard,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import type {
  AppUserProfile,
  CandidateVideoRecord,
  CenterReportRecord,
  MovementRecord,
  NoticeRecord,
  VoterRecord,
  VoterStance,
  WorkerTaskRecord,
} from '../types/app';
import {
  addMovement,
  addVoter,
  completeWorkerTask,
  fetchCandidateNotices,
  fetchCandidateVideos,
  fetchMyCollection,
  flushOfflineQueue,
  upsertCenterReport,
} from '../lib/db';
import {
  computeCenterTotals,
  getTenantCandidateId,
  summarizeVoters,
  toBengaliDigits,
} from '../utils/electionMath';
import {
  enqueueOfflineItem,
  isLikelyNetworkError,
  readOfflineQueue,
} from '../utils/offlineQueue';
import { PosterStudio } from './PosterStudio';
import { LiveSafety } from './LiveSafety';
import { TabPanel, SPRING_UI } from './MotionPrimitives';
import { useLanguage } from '../lib/i18n';

export type WorkerTab = 'overview' | 'survey' | 'centers' | 'media' | 'safety';

const inputCls =
  'w-full min-h-[44px] rounded-xl border border-[#E0E7E2] dark:border-[#1D3B2E] bg-[#FAF8F4] dark:bg-[#0B1B15] px-3.5 py-2 text-sm text-[#132019] dark:text-[#EFF5F1] focus:outline-none focus:ring-2 focus:ring-[#006A4E]/35 dark:focus:ring-[#18C37D]/35';

export function FieldWorkerDashboard({
  profile,
  onToggleDutyLocation,
  activeTab,
  onTabChange,
  hideTabs = false,
}: {
  profile: AppUserProfile;
  onToggleDutyLocation: (onDuty: boolean, consent: boolean) => Promise<void>;
  activeTab?: WorkerTab;
  onTabChange?: (next: WorkerTab) => void;
  hideTabs?: boolean;
}) {
  const { t, n } = useLanguage();
  const candidateId = getTenantCandidateId(profile);
  const todayIso = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' });

  const [internalTab, setInternalTab] = useState<WorkerTab>('overview');
  const tab = activeTab ?? internalTab;
  const setTab = (next: WorkerTab) => {
    setInternalTab(next);
    onTabChange?.(next);
  };
  const [voters, setVoters] = useState<VoterRecord[]>([]);
  const [reports, setReports] = useState<MovementRecord[]>([]);
  const [tasks, setTasks] = useState<WorkerTaskRecord[]>([]);
  const [notices, setNotices] = useState<NoticeRecord[]>([]);
  const [sharedVideos, setSharedVideos] = useState<CandidateVideoRecord[]>([]);
  const [centerReports, setCenterReports] = useState<CenterReportRecord[]>([]);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [pendingQueue, setPendingQueue] = useState<number>(() => readOfflineQueue().length);
  const [syncing, setSyncing] = useState(false);
  const [consentChecked, setConsentChecked] = useState<boolean>(Boolean(profile.locationConsent));

  useEffect(() => {
    const refresh = () => setPendingQueue(readOfflineQueue().length);
    window.addEventListener('vm-offline-queue-changed', refresh);
    return () => window.removeEventListener('vm-offline-queue-changed', refresh);
  }, []);

  const handleManualSync = async () => {
    if (!navigator.onLine || syncing) return;
    setSyncing(true);
    try {
      const res = await flushOfflineQueue();
      setPendingQueue(res.remaining);
      if (res.synced > 0) {
        setFeedback(`${toBengaliDigits(res.synced)}টি অফলাইন এন্ট্রি সফলভাবে সিঙ্ক হয়েছে।`);
        await loadData();
      } else {
        setFeedback('কোনো নতুন অফলাইন এন্ট্রি বাকি নেই।');
      }
    } finally {
      setSyncing(false);
    }
  };

  // Voter survey form
  const [vName, setVName] = useState('');
  const [vPara, setVPara] = useState('');
  const [vHouse, setVHouse] = useState('');
  const [vCenter, setVCenter] = useState(profile.assignedCenter || '');
  const [vWard, setVWard] = useState(profile.assignedWard || profile.ward || '');
  const [vPhone, setVPhone] = useState('');
  const [vStance, setVStance] = useState<VoterStance>('mine');
  const [vNote, setVNote] = useState('');
  const [savingVoter, setSavingVoter] = useState(false);

  // Daily field report form
  const [rDate, setRDate] = useState(todayIso);
  const [rPlace, setRPlace] = useState(profile.assignedCenter || '');
  const [rPara, setRPara] = useState('');
  const [rHouses, setRHouses] = useState('');
  const [rSupporters, setRSupporters] = useState('');
  const [rProblems, setRProblems] = useState('');
  const [rMet, setRMet] = useState('');
  const [rResult, setRResult] = useState('');
  const [savingReport, setSavingReport] = useState(false);

  // Center turnout & result update form
  const [crEditingId, setCrEditingId] = useState('');
  const [crName, setCrName] = useState(profile.assignedCenter || '');
  const [crWard, setCrWard] = useState(profile.assignedWard || profile.ward || '');
  const [crTotalVoters, setCrTotalVoters] = useState('');
  const [crVotesCast, setCrVotesCast] = useState('');
  const [crMyVotes, setCrMyVotes] = useState('');
  const [crOppVotes, setCrOppVotes] = useState('');
  const [crOtherVotes, setCrOtherVotes] = useState('');
  const [crSaving, setCrSaving] = useState(false);

  const loadData = async () => {
    if (!candidateId) return;
    const [vt, mv, tk, nt, vid, cr] = await Promise.all([
      fetchMyCollection<VoterRecord>('voters', candidateId, 300).catch(() => []),
      fetchMyCollection<MovementRecord>('movements', candidateId, 60).catch(() => []),
      fetchMyCollection<WorkerTaskRecord>('workerTasks', candidateId, 100).catch(() => []),
      fetchCandidateNotices(candidateId).catch(() => []),
      fetchCandidateVideos(candidateId, true).catch(() => []),
      fetchMyCollection<CenterReportRecord>('centerReports', candidateId, 50).catch(() => []),
    ]);
    setVoters(vt);
    setReports(mv);
    setTasks(tk.filter((t) => !t.assignedWorkerUid || t.assignedWorkerUid === profile.uid));
    setNotices(nt);
    setSharedVideos(vid);
    setCenterReports(cr);
  };

  useEffect(() => {
    loadData();
  }, [candidateId]);

  const summary = useMemo(() => summarizeVoters(voters), [voters]);

  const centerCounts = useMemo(() => {
    const map = new Map<string, VoterRecord[]>();
    for (const v of voters) {
      const key = (v.center || '').trim() || 'কেন্দ্র উল্লেখ নেই';
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(v);
    }
    return [...map.entries()].map(([center, list]) => ({ center, ...summarizeVoters(list) }));
  }, [voters]);

  const handleSaveVoter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vName.trim() || !candidateId) return;
    setSavingVoter(true);
    setFeedback(null);
    setErrMsg(null);
    const payload = {
      name: vName,
      para: vPara || 'সাধারণ পাড়া',
      house: vHouse,
      center: vCenter,
      ward: vWard,
      phone: vPhone,
      stance: vStance,
      note: vNote,
      surveyedByName: profile.name,
      surveyedAt: todayIso,
      voted: false,
    };
    try {
      if (!navigator.onLine) {
        enqueueOfflineItem({ kind: 'voter', candidateId, actorUid: profile.uid, payload });
        setVName(''); setVPhone(''); setVNote('');
        setFeedback('অফলাইন: ভোটার জরিপ স্থানীয়ভাবে সংরক্ষিত হয়েছে — নেট এলে স্বয়ংক্রিয়ভাবে সিঙ্ক হবে।');
        return;
      }
      await addVoter(candidateId, payload, profile.uid);
      setVName(''); setVPhone(''); setVNote('');
      setFeedback('ভোটার জরিপ তথ্য সফলভাবে সংরক্ষিত হয়েছে।');
      await loadData();
    } catch (err) {
      if (isLikelyNetworkError(err)) {
        enqueueOfflineItem({ kind: 'voter', candidateId, actorUid: profile.uid, payload });
        setVName(''); setVPhone(''); setVNote('');
        setFeedback('নেট সমস্যা: ভোটার জরিপ কিউতে রাখা হয়েছে — সংযোগ ফিরলে সিঙ্ক হবে।');
      } else {
        setErrMsg('ভোটার তথ্য সংরক্ষণ করা যায়নি।');
      }
    } finally {
      setSavingVoter(false);
    }
  };

  const handleSaveReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rPlace.trim() || !candidateId) return;
    setSavingReport(true);
    setFeedback(null);
    setErrMsg(null);
    const payload = {
      date: rDate,
      place: rPlace,
      para: rPara || `ওয়ার্ড ${profile.assignedWard || ''}`.trim() || 'এলাকা',
      workerName: profile.name,
      housesVisited: Number(rHouses) || 0,
      supportersFound: Number(rSupporters) || 0,
      problems: rProblems,
      metWith: rMet,
      result: rResult,
    };
    try {
      if (!navigator.onLine) {
        enqueueOfflineItem({ kind: 'movement', candidateId, actorUid: profile.uid, payload });
        setRHouses(''); setRSupporters(''); setRProblems(''); setRMet(''); setRResult('');
        setFeedback('অফলাইন: দৈনিক মাঠ রিপোর্ট স্থানীয়ভাবে সংরক্ষিত হয়েছে — নেট এলে সিঙ্ক হবে।');
        return;
      }
      await addMovement(candidateId, payload, profile.uid);
      setRHouses(''); setRSupporters(''); setRProblems(''); setRMet(''); setRResult('');
      setFeedback('দৈনিক মাঠ রিপোর্ট জমা হয়েছে।');
      await loadData();
    } catch (err) {
      if (isLikelyNetworkError(err)) {
        enqueueOfflineItem({ kind: 'movement', candidateId, actorUid: profile.uid, payload });
        setRHouses(''); setRSupporters(''); setRProblems(''); setRMet(''); setRResult('');
        setFeedback('নেট সমস্যা: রিপোর্ট কিউতে রাখা হয়েছে — সংযোগ ফিরলে সিঙ্ক হবে।');
      } else {
        setErrMsg('রিপোর্ট জমা দেওয়া যায়নি।');
      }
    } finally {
      setSavingReport(false);
    }
  };

  const handleCompleteTask = async (taskId: string) => {
    try {
      await completeWorkerTask(taskId, profile.uid);
      setTasks((prev) =>
        prev.map((t) => (t.id === taskId ? { ...t, status: 'completed', completedByUid: profile.uid } : t)),
      );
      setFeedback('কাজটি সম্পন্ন হিসেবে চিহ্নিত হয়েছে।');
    } catch {
      setErrMsg('কাজের অবস্থা আপডেট করা যায়নি।');
    }
  };

  const handleSaveCenterReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!crName.trim() || !candidateId) return;
    setCrSaving(true);
    setFeedback(null);
    setErrMsg(null);
    const payload = {
      id: crEditingId || undefined,
      centerName: crName,
      ward: crWard,
      totalVoters: Number(crTotalVoters) || 0,
      votesCast: Number(crVotesCast) || 0,
      myVotes: Number(crMyVotes) || 0,
      opponentVotes: Number(crOppVotes) || 0,
      otherVotes: Number(crOtherVotes) || 0,
      updatedByUid: profile.uid,
      updatedByName: profile.name,
    };
    try {
      if (!navigator.onLine) {
        enqueueOfflineItem({ kind: 'centerReport', candidateId, actorUid: profile.uid, payload });
        setCrEditingId('');
        setFeedback('অফলাইন: কেন্দ্রের হিসাব কিউতে সংরক্ষিত হয়েছে — নেট এলে সিঙ্ক হবে।');
        return;
      }
      await upsertCenterReport(candidateId, payload);
      setCrEditingId('');
      setFeedback('ভোটকেন্দ্রের উপস্থিতি ও ফলাফল আপডেট হয়েছে।');
      await loadData();
    } catch (err) {
      if (isLikelyNetworkError(err)) {
        enqueueOfflineItem({ kind: 'centerReport', candidateId, actorUid: profile.uid, payload });
        setCrEditingId('');
        setFeedback('নেট সমস্যা: কেন্দ্রের হিসাব কিউতে রাখা হয়েছে — সংযোগ ফিরলে সিঙ্ক হবে।');
      } else {
        setErrMsg('ভোটকেন্দ্রের তথ্য আপডেট করা যায়নি।');
      }
    } finally {
      setCrSaving(false);
    }
  };

  const copyLink = (url: string) => {
    navigator.clipboard?.writeText(url).catch(() => {});
    setFeedback('ভিডিও লিংক কপি হয়েছে।');
  };

  const pendingTasksCount = tasks.filter((t) => t.status !== 'completed').length;

  const tabs: Array<{ id: WorkerTab; label: string; icon: typeof LayoutDashboard; badge?: number }> = [
    { id: 'overview', label: t('ওভারভিউ', 'Overview'), icon: LayoutDashboard, badge: pendingTasksCount || undefined },
    { id: 'survey', label: t('জরিপ ও রিপোর্ট', 'Survey & Reports'), icon: PlusCircle },
    { id: 'centers', label: t('কেন্দ্র হিসাব', 'Center Counts'), icon: BarChart3 },
    { id: 'media', label: t('পোস্টার ও ভিডিও', 'Posters & Videos'), icon: Sparkles },
    { id: 'safety', label: t('নিরাপত্তা', 'Safety'), icon: ShieldAlert },
  ];

  return (
    <div className="max-w-5xl mx-auto space-y-5">
      {/* Contextual Worker Header */}
      <div className="rounded-2xl bg-white dark:bg-[#0F241C] border border-[#E0E7E2] dark:border-[#1D3B2E] p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <p className="text-xs font-bold text-[#006A4E] dark:text-[#18C37D]">
            {t('মাঠ কর্মী ড্যাশবোর্ড', 'Field Worker Dashboard')}
          </p>
          <h1 className="text-2xl font-extrabold text-[#132019] dark:text-[#EFF5F1] truncate">
            {profile.name}
          </h1>
          <p className="text-xs text-[#51665A] dark:text-[#9CB5A8] tabular-nums">
            {[
              profile.assignedUnion || profile.union || t('দায়িত্বপ্রাপ্ত এলাকা', 'Assigned Area'),
              profile.assignedWard ? `${t('ওয়ার্ড', 'Ward')} ${profile.assignedWard}` : '',
              profile.assignedCenter || '',
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>
        <button
          type="button"
          onClick={loadData}
          className="rounded-xl border border-[#E0E7E2] dark:border-[#1D3B2E] hover:bg-[#F2F5F2] dark:hover:bg-[#142F25] text-xs font-bold px-4 py-2.5 min-h-[42px] inline-flex items-center gap-2 cursor-pointer transition-colors"
        >
          <RefreshCw className="w-4 h-4 text-[#006A4E] dark:text-[#18C37D]" /> {t('রিফ্রেশ', 'Refresh')}
        </button>
      </div>

      {/* Segmented Animated Navigation (hidden when hosted in unified App sidebar) */}
      {!hideTabs && (
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none p-1 rounded-2xl bg-[#F2F5F2] dark:bg-[#0F241C] border border-[#E0E7E2] dark:border-[#1D3B2E]">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setTab(t.id);
                  setFeedback(null);
                  setErrMsg(null);
                }}
                className={`relative inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 min-h-[40px] text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  active
                    ? 'text-white dark:text-[#081711]'
                    : 'text-[#51665A] dark:text-[#9CB5A8] hover:text-[#132019] dark:hover:text-[#EFF5F1]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="worker-tab-pill"
                    transition={SPRING_UI}
                    className="absolute inset-0 rounded-xl bg-[#006A4E] dark:bg-[#18C37D] shadow-sm"
                  />
                )}
                <Icon className="relative z-10 w-3.5 h-3.5" />
                <span className="relative z-10">{t.label}</span>
                {t.badge ? (
                  <span className="relative z-10 rounded-md bg-[#C62828] text-white text-[10px] font-extrabold px-1.5 py-0.5 tabular-nums leading-none">
                    {toBengaliDigits(t.badge)}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      )}

      {feedback && (
        <div className="rounded-xl bg-[#E8F4EE] dark:bg-[#16372A] border border-[#006A4E]/20 px-4 py-2.5 text-xs font-bold text-[#006A4E] dark:text-[#18C37D]">
          {feedback}
        </div>
      )}
      {errMsg && (
        <div className="rounded-xl bg-[#C62828]/10 border border-[#C62828]/25 px-4 py-2.5 text-xs font-bold text-[#C62828] dark:text-[#EF5350]">
          {errMsg}
        </div>
      )}

      {pendingQueue > 0 && (
        <div className="rounded-xl bg-[#FFF3CD] dark:bg-[#3A2E05] border border-[#D99400]/35 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-[#664D03] dark:text-[#F5B82E]">
          <span className="inline-flex items-center gap-2">
            <WifiOff className="w-4 h-4" />
            {t(`${n(pendingQueue)}টি অফলাইন এন্ট্রি সিঙ্কের অপেক্ষায় আছে`, `${pendingQueue} offline entries pending sync`)}
          </span>
          <button
            type="button"
            disabled={syncing}
            onClick={handleManualSync}
            className="rounded-lg bg-[#006A4E] text-white px-3.5 py-1.5 text-xs font-bold cursor-pointer disabled:opacity-60"
          >
            {syncing ? t('সিঙ্ক হচ্ছে...', 'Syncing...') : t('এখনই সিঙ্ক করুন', 'Sync Now')}
          </button>
        </div>
      )}

      <TabPanel tabKey={tab}>
        {/* TAB 1: OVERVIEW */}
        {tab === 'overview' && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
              {[
                { label: t('মোট ভোটার', 'Total Voters'), value: summary.total, color: 'text-[#006A4E] dark:text-[#18C37D]' },
                { label: t('আমার সমর্থক', 'Supporters'), value: summary.mine, color: 'text-[#006A4E] dark:text-[#18C37D]' },
                { label: t('প্রতিপক্ষ / কঠিন', 'Opponent / Hard'), value: summary.opponent + summary.hard, color: 'text-[#C62828] dark:text-[#EF5350]' },
                { label: t('বাকি কাজ', 'Pending Tasks'), value: pendingTasksCount, color: 'text-[#A97100] dark:text-[#F5B82E]' },
              ].map((kpi) => (
                <div key={kpi.label} className="rounded-2xl bg-white dark:bg-[#0F241C] border border-[#E0E7E2] dark:border-[#1D3B2E] p-4">
                  <p className="text-xs font-semibold text-[#51665A] dark:text-[#9CB5A8]">{kpi.label}</p>
                  <p className={`text-3xl font-extrabold tabular-nums mt-1 ${kpi.color}`}>
                    {n(kpi.value)}
                  </p>
                </div>
              ))}
            </div>

            {notices.length > 0 && (
              <div className="rounded-2xl bg-[#E8F4EE] dark:bg-[#142F25] border border-[#006A4E]/15 p-5 space-y-3">
                <h2 className="text-sm font-extrabold flex items-center gap-2 text-[#006A4E] dark:text-[#18C37D]">
                  <Megaphone className="w-4 h-4" /> নোটিশ বোর্ড ({toBengaliDigits(notices.length)})
                </h2>
                <div className="space-y-2">
                  {notices.slice(0, 5).map((nt) => (
                    <div key={nt.id} className="rounded-xl bg-white dark:bg-[#0F241C] p-3.5 border border-[#E0E7E2] dark:border-[#1D3B2E]">
                      <p className="font-bold text-sm">{nt.title}</p>
                      <p className="text-xs text-[#51665A] dark:text-[#9CB5A8] mt-1 whitespace-pre-wrap">{nt.body}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="rounded-2xl bg-white dark:bg-[#0F241C] border border-[#E0E7E2] dark:border-[#1D3B2E] p-5 space-y-3">
              <h2 className="text-base font-extrabold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#006A4E] dark:text-[#18C37D]" />
                আমার দৈনিক কাজ ({toBengaliDigits(tasks.length)})
              </h2>
              {tasks.length === 0 ? (
                <p className="text-sm text-[#51665A] dark:text-[#9CB5A8]">বর্তমানে আপনার জন্য কোনো কাজ নির্ধারিত নেই।</p>
              ) : (
                <div className="divide-y divide-[#E0E7E2] dark:divide-[#1D3B2E]">
                  {tasks.map((tk) => (
                    <div key={tk.id} className="py-3.5 first:pt-1 last:pb-1 flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-bold text-sm">{tk.title}</p>
                        <p className="text-xs text-[#51665A] dark:text-[#9CB5A8] tabular-nums">
                          {tk.area ? `${tk.area} · ` : ''}তারিখ: {tk.dueDate}
                        </p>
                        {tk.instructions && <p className="text-xs text-[#51665A]/80 mt-0.5">{tk.instructions}</p>}
                      </div>
                      {tk.status === 'completed' ? (
                        <span className="text-xs font-bold text-[#006A4E] dark:text-[#18C37D] inline-flex items-center gap-1">
                          <Check className="w-3.5 h-3.5" /> সম্পন্ন
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleCompleteTask(tk.id)}
                          className="rounded-xl bg-[#006A4E] hover:bg-[#00513B] text-white text-xs font-bold px-3.5 py-2 min-h-[38px] cursor-pointer"
                        >
                          সম্পন্ন করুন
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Duty-hours GPS Sharing */}
            <div className="rounded-2xl bg-white dark:bg-[#0F241C] border border-[#E0E7E2] dark:border-[#1D3B2E] p-5 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <MapPin className="w-5 h-5 text-[#006A4E] dark:text-[#18C37D] shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-sm font-extrabold">ডিউটি সময়ে লাইভ লোকেশন</h3>
                    <p className="text-xs text-[#51665A] dark:text-[#9CB5A8] mt-1 leading-relaxed">
                      শুধু ডিউটি চালু থাকলে আপনার প্রার্থী অ্যাডমিন ও সুপার অ্যাডমিন আপনার অবস্থান দেখতে পাবেন।
                    </p>
                    {profile.onDuty && profile.dutyStartedAt && (
                      <p className="text-[11px] text-[#006A4E] dark:text-[#18C37D] font-bold inline-flex items-center gap-1 mt-1">
                        <Clock className="w-3.5 h-3.5" />
                        শুরু: {new Date(profile.dutyStartedAt).toLocaleTimeString('bn-BD', { hour: 'numeric', minute: '2-digit' })}
                      </p>
                    )}
                  </div>
                </div>
                <span className={`text-xs font-extrabold shrink-0 ${profile.onDuty && profile.locationConsent ? 'text-[#006A4E] dark:text-[#18C37D]' : 'text-[#51665A] dark:text-[#9CB5A8]'}`}>
                  {profile.onDuty && profile.locationConsent ? 'চালু' : 'বন্ধ'}
                </span>
              </div>

              {!profile.onDuty || !profile.locationConsent ? (
                <div className="space-y-2.5 pt-1">
                  <label className="flex items-start gap-2 text-xs font-semibold cursor-pointer">
                    <input type="checkbox" checked={consentChecked} onChange={(e) => setConsentChecked(e.target.checked)} className="w-4 h-4 mt-0.5 accent-[#006A4E]" />
                    <span>আমি স্বেচ্ছায় ডিউটি সময়ে আমার লাইভ অবস্থান শেয়ার করতে সম্মত আছি।</span>
                  </label>
                  <button
                    type="button"
                    disabled={!consentChecked}
                    onClick={() => onToggleDutyLocation(true, true)}
                    className="rounded-xl bg-[#006A4E] text-white text-xs font-bold px-4 py-2.5 min-h-[40px] cursor-pointer disabled:opacity-50"
                  >
                    ডিউটি শুরু করুন
                  </button>
                </div>
              ) : (
                <div className="flex flex-wrap gap-2 pt-1">
                  <button type="button" onClick={() => onToggleDutyLocation(false, true)} className="rounded-xl bg-[#C62828] text-white text-xs font-bold px-4 py-2 min-h-[40px] inline-flex items-center gap-1.5 cursor-pointer">
                    <Check className="w-3.5 h-3.5" /> ডিউটি শেষ করুন
                  </button>
                  <button
                    type="button"
                    onClick={() => { setConsentChecked(false); onToggleDutyLocation(false, false); }}
                    className="rounded-xl border border-[#C62828]/35 text-[#C62828] dark:text-[#EF5350] text-xs font-bold px-4 py-2 min-h-[40px] cursor-pointer"
                  >
                    সম্মতি প্রত্যাহার
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: VOTER SURVEY & DAILY REPORT */}
        {tab === 'survey' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <form onSubmit={handleSaveVoter} className="rounded-2xl bg-white dark:bg-[#0F241C] border border-[#E0E7E2] dark:border-[#1D3B2E] p-5 space-y-3">
              <h2 className="text-base font-extrabold flex items-center gap-2 text-[#006A4E] dark:text-[#18C37D]">
                <PlusCircle className="w-4 h-4" /> ভোটার জরিপ এন্ট্রি
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input required value={vName} onChange={(e) => setVName(e.target.value)} placeholder="ভোটারের নাম *" className={inputCls} />
                <input value={vPhone} onChange={(e) => setVPhone(e.target.value)} placeholder="মোবাইল (ঐচ্ছিক)" className={`${inputCls} tabular-nums`} />
                <input value={vPara} onChange={(e) => setVPara(e.target.value)} placeholder="পাড়া / গ্রাম" className={inputCls} />
                <input value={vHouse} onChange={(e) => setVHouse(e.target.value)} placeholder="বাড়ির নাম" className={inputCls} />
                <input value={vCenter} onChange={(e) => setVCenter(e.target.value)} placeholder="ভোট কেন্দ্র" className={inputCls} />
                <input value={vWard} onChange={(e) => setVWard(e.target.value)} placeholder="ওয়ার্ড" className={inputCls} />
                <select value={vStance} onChange={(e) => setVStance(e.target.value as VoterStance)} className={inputCls}>
                  <option value="mine">আমার সমর্থক</option>
                  <option value="thinking">ভাবছে</option>
                  <option value="opponent">প্রতিপক্ষ</option>
                  <option value="hard">কঠিন</option>
                </select>
                <input value={vNote} onChange={(e) => setVNote(e.target.value)} placeholder="নোট (ঐচ্ছিক)" className={inputCls} />
              </div>
              <button type="submit" disabled={savingVoter} className="rounded-xl bg-[#006A4E] hover:bg-[#00513B] text-white text-sm font-bold px-5 py-2.5 min-h-[44px] cursor-pointer disabled:opacity-60">
                {savingVoter ? 'সংরক্ষণ হচ্ছে...' : 'ভোটার যোগ করুন'}
              </button>
            </form>

            <form onSubmit={handleSaveReport} className="rounded-2xl bg-white dark:bg-[#0F241C] border border-[#E0E7E2] dark:border-[#1D3B2E] p-5 space-y-3">
              <h2 className="text-base font-extrabold flex items-center gap-2 text-[#006A4E] dark:text-[#18C37D]">
                <ClipboardList className="w-4 h-4" /> দৈনিক মাঠ রিপোর্ট ({toBengaliDigits(reports.length)})
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input type="date" value={rDate} onChange={(e) => setRDate(e.target.value)} className={inputCls} />
                <input required value={rPlace} onChange={(e) => setRPlace(e.target.value)} placeholder="স্থান / কেন্দ্র *" className={inputCls} />
                <input value={rPara} onChange={(e) => setRPara(e.target.value)} placeholder="পাড়া / এলাকা" className={inputCls} />
                <input value={rMet} onChange={(e) => setRMet(e.target.value)} placeholder="কাদের সাথে কথা হয়েছে" className={inputCls} />
                <input type="number" min={0} value={rHouses} onChange={(e) => setRHouses(e.target.value)} placeholder="বাড়ি সংখ্যা" className={`${inputCls} tabular-nums`} />
                <input type="number" min={0} value={rSupporters} onChange={(e) => setRSupporters(e.target.value)} placeholder="নতুন সমর্থক" className={`${inputCls} tabular-nums`} />
                <textarea rows={2} value={rProblems} onChange={(e) => setRProblems(e.target.value)} placeholder="মাঠের সমস্যা" className={`${inputCls} sm:col-span-2`} />
                <textarea rows={2} value={rResult} onChange={(e) => setRResult(e.target.value)} placeholder="আজকের সারসংক্ষেপ" className={`${inputCls} sm:col-span-2`} />
              </div>
              <button type="submit" disabled={savingReport} className="rounded-xl bg-[#006A4E] hover:bg-[#00513B] text-white text-sm font-bold px-5 py-2.5 min-h-[44px] cursor-pointer disabled:opacity-60">
                {savingReport ? 'পাঠানো হচ্ছে...' : 'রিপোর্ট জমা দিন'}
              </button>
            </form>
          </div>
        )}

        {/* TAB 3: CENTERS */}
        {tab === 'centers' && (
          <div className="space-y-5">
            <form onSubmit={handleSaveCenterReport} className="rounded-2xl bg-white dark:bg-[#0F241C] border border-[#E0E7E2] dark:border-[#1D3B2E] p-5 space-y-3">
              <h2 className="text-base font-extrabold flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-[#006A4E] dark:text-[#18C37D]" />
                ভোটকেন্দ্র উপস্থিতি ও ফলাফল আপডেট
              </h2>
              {centerReports.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {centerReports.map((c) => {
                    const t = computeCenterTotals([c]);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          setCrEditingId(c.id);
                          setCrName(c.centerName);
                          setCrWard(c.ward || '');
                          setCrTotalVoters(String(c.totalVoters));
                          setCrVotesCast(String(c.votesCast));
                          setCrMyVotes(String(c.myVotes));
                          setCrOppVotes(String(c.opponentVotes));
                          setCrOtherVotes(String(c.otherVotes || 0));
                        }}
                        className="rounded-xl bg-[#FAF8F4] dark:bg-[#142F25] border border-[#E0E7E2] dark:border-[#1D3B2E] px-3 py-2 text-xs text-left cursor-pointer hover:border-[#006A4E]/45"
                      >
                        <span className="font-bold block">{c.centerName}</span>
                        <span className="text-[#51665A] dark:text-[#9CB5A8] tabular-nums">উপস্থিতি: {toBengaliDigits(t.turnoutPercent)}%</span>
                      </button>
                    );
                  })}
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input required value={crName} onChange={(e) => setCrName(e.target.value)} placeholder="ভোটকেন্দ্রের নাম *" className={inputCls} />
                <input value={crWard} onChange={(e) => setCrWard(e.target.value)} placeholder="ওয়ার্ড" className={inputCls} />
                <input type="number" min={0} value={crTotalVoters} onChange={(e) => setCrTotalVoters(e.target.value)} placeholder="মোট ভোটার" className={`${inputCls} tabular-nums`} />
                <input type="number" min={0} value={crVotesCast} onChange={(e) => setCrVotesCast(e.target.value)} placeholder="প্রদত্ত ভোট" className={`${inputCls} tabular-nums`} />
                <input type="number" min={0} value={crMyVotes} onChange={(e) => setCrMyVotes(e.target.value)} placeholder="আমাদের ভোট" className={`${inputCls} tabular-nums`} />
                <input type="number" min={0} value={crOppVotes} onChange={(e) => setCrOppVotes(e.target.value)} placeholder="প্রতিদ্বন্দ্বীর ভোট" className={`${inputCls} tabular-nums`} />
                <input type="number" min={0} value={crOtherVotes} onChange={(e) => setCrOtherVotes(e.target.value)} placeholder="অন্যান্য ভোট" className={`${inputCls} tabular-nums`} />
              </div>
              <button type="submit" disabled={crSaving} className="rounded-xl bg-[#006A4E] text-white text-sm font-bold px-5 py-2.5 min-h-[44px] cursor-pointer disabled:opacity-60">
                {crSaving ? 'আপডেট হচ্ছে...' : 'কেন্দ্রের হিসাব আপডেট করুন'}
              </button>
            </form>

            {centerCounts.length > 0 && (
              <div className="rounded-2xl bg-white dark:bg-[#0F241C] border border-[#E0E7E2] dark:border-[#1D3B2E] p-5 space-y-3">
                <h3 className="text-sm font-extrabold">জরিপ অনুযায়ী কেন্দ্রভিত্তিক হিসাব</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {centerCounts.map((c) => (
                    <div key={c.center} className="rounded-xl bg-[#FAF8F4] dark:bg-[#142F25] border border-[#E0E7E2] dark:border-[#1D3B2E] p-3.5 text-xs space-y-1">
                      <p className="font-extrabold text-sm">{c.center}</p>
                      <p className="text-[#51665A] dark:text-[#9CB5A8] tabular-nums">
                        মোট: {toBengaliDigits(c.total)} · আমার: {toBengaliDigits(c.mine)} · ভাবছে: {toBengaliDigits(c.thinking)} · প্রতিপক্ষ: {toBengaliDigits(c.opponent)} · কঠিন: {toBengaliDigits(c.hard)}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 4: SHARED VIDEOS & POSTER STUDIO */}
        {tab === 'media' && (
          <div className="space-y-5">
            <div className="rounded-2xl bg-white dark:bg-[#0F241C] border border-[#E0E7E2] dark:border-[#1D3B2E] p-5 space-y-3">
              <h2 className="text-base font-extrabold flex items-center gap-2 text-[#006A4E] dark:text-[#18C37D]">
                <Video className="w-4 h-4" /> প্রচার ভিডিও (শেয়ার করুন)
              </h2>
              {sharedVideos.length === 0 ? (
                <p className="text-sm text-[#51665A] dark:text-[#9CB5A8]">এখনো শেয়ার করার মতো কোনো ভিডিও চালু করা হয়নি।</p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {sharedVideos.map((cv) => {
                    const shareText = `${cv.title}${cv.description ? ` — ${cv.description}` : ''}`;
                    return (
                      <div key={cv.id} className="rounded-xl bg-[#FAF8F4] dark:bg-[#142F25] border border-[#E0E7E2] dark:border-[#1D3B2E] p-4 space-y-2.5">
                        {cv.thumbnailUrl && (
                          <img src={cv.thumbnailUrl} alt={cv.title} className="w-full h-36 object-cover rounded-lg" />
                        )}
                        <p className="font-extrabold text-sm">{cv.title}</p>
                        {cv.description && <p className="text-xs text-[#51665A] dark:text-[#9CB5A8]">{cv.description}</p>}
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          <a href={cv.videoUrl} target="_blank" rel="noopener noreferrer" className="rounded-lg bg-[#006A4E] text-white text-xs font-bold px-3 py-1.5 inline-flex items-center gap-1">
                            <ExternalLink className="w-3.5 h-3.5" /> দেখুন
                          </a>
                          <a href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(cv.videoUrl)}`} target="_blank" rel="noopener noreferrer" className="rounded-lg bg-[#1877F2] text-white text-xs font-bold px-3 py-1.5 inline-flex items-center gap-1">
                            <Share2 className="w-3.5 h-3.5" /> Facebook
                          </a>
                          <a href={`https://wa.me/?text=${encodeURIComponent(`${shareText}\n${cv.videoUrl}`)}`} target="_blank" rel="noopener noreferrer" className="rounded-lg bg-[#25D366] text-white text-xs font-bold px-3 py-1.5 inline-flex items-center gap-1">
                            <Share2 className="w-3.5 h-3.5" /> WhatsApp
                          </a>
                          <button type="button" onClick={() => copyLink(cv.videoUrl)} className="rounded-lg border border-[#E0E7E2] dark:border-[#1D3B2E] text-xs font-bold px-3 py-1.5 inline-flex items-center gap-1 cursor-pointer">
                            <Copy className="w-3.5 h-3.5" /> কপি
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="rounded-2xl bg-white dark:bg-[#0F241C] border border-[#E0E7E2] dark:border-[#1D3B2E] p-5 space-y-3">
              <h2 className="text-base font-extrabold">প্রার্থীর পোস্টার ও প্রোগ্রামের ছবি</h2>
              <PosterStudio profile={profile} />
            </div>
          </div>
        )}

        {/* TAB 5: SAFETY */}
        {tab === 'safety' && <LiveSafety profile={profile} defaultOpen />}
      </TabPanel>
    </div>
  );
}
