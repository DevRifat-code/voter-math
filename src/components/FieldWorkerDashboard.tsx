import React, { useEffect, useMemo, useState } from 'react';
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
import { computeCenterTotals, getTenantCandidateId, summarizeVoters, toBengaliDigits } from '../utils/electionMath';
import {
  enqueueOfflineItem,
  isLikelyNetworkError,
  readOfflineQueue,
} from '../utils/offlineQueue';

const inputCls =
  'w-full min-h-[44px] rounded-xl border border-[#DCE6DE] dark:border-[#214738] bg-[#FFFDF8] dark:bg-[#0B1F17] px-3.5 py-2 text-sm text-[#1A1A1A] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#006A4E]';

export function FieldWorkerDashboard({
  profile,
  onToggleDutyLocation,
}: {
  profile: AppUserProfile;
  onToggleDutyLocation: (onDuty: boolean, consent: boolean) => Promise<void>;
}) {
  const candidateId = getTenantCandidateId(profile);
  const todayIso = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' });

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
      fetchCandidateVideos(candidateId, true).catch(() => []), // ONLY ON (visibleToWorkers === true) videos!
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
      setVName('');
      setVPhone('');
      setVNote('');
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
      setRHouses('');
      setRSupporters('');
      setRProblems('');
      setRMet('');
      setRResult('');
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

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <span className="inline-flex items-center rounded-full bg-[#E6F4EA] dark:bg-[#16372A] px-3 py-1 text-xs font-extrabold text-[#006A4E] dark:text-[#19C37D]">
            মাঠ পর্যায়ের কর্মী ড্যাশবোর্ড
          </span>
          <h2 className="text-2xl font-extrabold text-[#1A1A1A] dark:text-white">{profile.name}</h2>
          <p className="text-xs text-[#555555] dark:text-[#B6C7BE]">
            দায়িত্বপ্রাপ্ত এলাকা: {profile.assignedUnion || profile.union || '—'}
            {profile.assignedWard ? ` · ওয়ার্ড ${profile.assignedWard}` : ''}
            {profile.assignedCenter ? ` · ${profile.assignedCenter}` : ''}
          </p>
        </div>
        <button
          type="button"
          onClick={loadData}
          className="rounded-full bg-[#E6F4EA] dark:bg-[#16372A] text-[#006A4E] dark:text-[#19C37D] font-bold px-4 py-2.5 min-h-[44px] inline-flex items-center gap-2 cursor-pointer"
        >
          <RefreshCw className="w-4 h-4" /> রিফ্রেশ
        </button>
      </div>

      {feedback && (
        <div className="rounded-2xl bg-[#E6F4EA] dark:bg-[#16372A] px-4 py-2.5 text-sm font-bold text-[#006A4E] dark:text-[#19C37D]">
          {feedback}
        </div>
      )}
      {errMsg && (
        <div className="rounded-2xl bg-[#D32F2F]/10 px-4 py-2.5 text-sm font-bold text-[#B71C1C] dark:text-[#FF8A80]">
          {errMsg}
        </div>
      )}

      {/* Offline Sync Status Card */}
      {pendingQueue > 0 && (
        <div className="rounded-2xl bg-[#FFF3CD] dark:bg-[#3A2E05] border border-[#F2A900]/40 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-[#664D03] dark:text-[#F5B82E]">
          <span className="inline-flex items-center gap-2">
            <WifiOff className="w-4 h-4" />
            {toBengaliDigits(pendingQueue)}টি অফলাইন এন্ট্রি সিঙ্কের অপেক্ষায় আছে
          </span>
          <button
            type="button"
            disabled={syncing}
            onClick={handleManualSync}
            className="rounded-full bg-[#006A4E] text-white px-4 py-1.5 text-xs font-bold cursor-pointer disabled:opacity-60"
          >
            {syncing ? 'সিঙ্ক হচ্ছে...' : 'এখনই সিঙ্ক করুন'}
          </button>
        </div>
      )}

      {/* Candidate Notices Banner */}
      {notices.length > 0 && (
        <div className="rounded-3xl bg-[#FFF8EC] dark:bg-[#16372A] border border-[#F2A900]/40 p-5 space-y-3">
          <h3 className="text-base font-extrabold flex items-center gap-2 text-[#8C6200] dark:text-[#F5B82E]">
            <Megaphone className="w-5 h-5" /> নোটিশ বোর্ড ({toBengaliDigits(notices.length)})
          </h3>
          <div className="space-y-2">
            {notices.slice(0, 5).map((nt) => (
              <div key={nt.id} className="rounded-2xl bg-white dark:bg-[#0B1F17] p-3.5 border border-[#DCE6DE] dark:border-[#214738]">
                <p className="font-extrabold text-sm">{nt.title}</p>
                <p className="text-xs text-[#333333] dark:text-[#D3DFD8] mt-1 whitespace-pre-wrap">{nt.body}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Summary KPI */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-4">
          <p className="text-xs font-semibold text-[#555555] dark:text-[#B6C7BE]">মোট ভোটার</p>
          <p className="text-3xl font-extrabold tabular-nums text-[#006A4E] dark:text-[#19C37D]">{toBengaliDigits(summary.total)}</p>
        </div>
        <div className="rounded-2xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-4">
          <p className="text-xs font-semibold text-[#555555] dark:text-[#B6C7BE]">আমার সমর্থক</p>
          <p className="text-3xl font-extrabold tabular-nums text-[#006A4E] dark:text-[#19C37D]">{toBengaliDigits(summary.mine)}</p>
        </div>
        <div className="rounded-2xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-4">
          <p className="text-xs font-semibold text-[#555555] dark:text-[#B6C7BE]">প্রতিপক্ষ / কঠিন</p>
          <p className="text-3xl font-extrabold tabular-nums text-[#D32F2F] dark:text-[#EF5350]">
            {toBengaliDigits(summary.opponent + summary.hard)}
          </p>
        </div>
        <div className="rounded-2xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-4">
          <p className="text-xs font-semibold text-[#555555] dark:text-[#B6C7BE]">আমার বাকি কাজ</p>
          <p className="text-3xl font-extrabold tabular-nums text-[#9A6B00] dark:text-[#F5B82E]">
            {toBengaliDigits(tasks.filter((t) => t.status !== 'completed').length)}
          </p>
        </div>
      </div>

      {/* Assigned Daily Tasks */}
      <div className="rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-5 space-y-3">
        <h3 className="text-lg font-extrabold flex items-center gap-2 text-[#006A4E] dark:text-[#19C37D]">
          <CheckCircle2 className="w-5 h-5" /> আমার দৈনিক কাজ ({toBengaliDigits(tasks.length)})
        </h3>
        {tasks.length === 0 ? (
          <p className="text-sm text-[#555555] dark:text-[#B6C7BE]">বর্তমানে আপনার জন্য কোনো কাজ নির্ধারিত নেই।</p>
        ) : (
          <div className="space-y-2.5">
            {tasks.map((tk) => (
              <div
                key={tk.id}
                className="rounded-2xl bg-[#FFF8EC] dark:bg-[#0B1F17] border border-[#DCE6DE] dark:border-[#214738] p-4 flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <p className="font-extrabold text-sm">{tk.title}</p>
                  <p className="text-xs text-[#555555] dark:text-[#B6C7BE]">
                    {tk.area ? `${tk.area} · ` : ''}তারিখ: {tk.dueDate}
                  </p>
                  {tk.instructions && <p className="text-xs text-[#7A847D] mt-0.5">{tk.instructions}</p>}
                </div>
                {tk.status === 'completed' ? (
                  <span className="rounded-full bg-[#E6F4EA] text-[#006A4E] text-xs font-bold px-3.5 py-2 inline-flex items-center gap-1">
                    <Check className="w-3.5 h-3.5" /> সম্পন্ন হয়েছে
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleCompleteTask(tk.id)}
                    className="rounded-full bg-[#006A4E] text-white text-xs font-bold px-4 py-2 min-h-[38px] cursor-pointer"
                  >
                    সম্পন্ন হয়েছে
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Shared Campaign Videos (Read + Share ONLY — strictly ON videos only) */}
      <div className="rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-5 space-y-3">
        <h3 className="text-lg font-extrabold flex items-center gap-2 text-[#006A4E] dark:text-[#19C37D]">
          <Video className="w-5 h-5" /> প্রচার ভিডিও (শেয়ার করুন)
        </h3>
        {sharedVideos.length === 0 ? (
          <p className="text-sm text-[#555555] dark:text-[#B6C7BE]">এখনো শেয়ার করার মতো কোনো ভিডিও চালু করা হয়নি।</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {sharedVideos.map((cv) => {
              const shareText = `${cv.title}${cv.description ? ` — ${cv.description}` : ''}`;
              return (
                <div key={cv.id} className="rounded-2xl bg-[#FFF8EC] dark:bg-[#0B1F17] border border-[#DCE6DE] dark:border-[#214738] p-4 space-y-2.5">
                  {cv.thumbnailUrl && (
                    <img src={cv.thumbnailUrl} alt={cv.title} className="w-full h-36 object-cover rounded-xl" />
                  )}
                  <p className="font-extrabold text-sm">{cv.title}</p>
                  {cv.description && <p className="text-xs text-[#555555] dark:text-[#B6C7BE]">{cv.description}</p>}
                  <div className="flex flex-wrap gap-2 pt-1">
                    <a
                      href={cv.videoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-full bg-[#006A4E] text-white text-xs font-bold px-3.5 py-2 inline-flex items-center gap-1"
                    >
                      <ExternalLink className="w-3.5 h-3.5" /> দেখুন
                    </a>
                    <a
                      href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(cv.videoUrl)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-full bg-[#1877F2] text-white text-xs font-bold px-3.5 py-2 inline-flex items-center gap-1"
                    >
                      <Share2 className="w-3.5 h-3.5" /> Facebook
                    </a>
                    <a
                      href={`https://wa.me/?text=${encodeURIComponent(`${shareText}\n${cv.videoUrl}`)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-full bg-[#25D366] text-white text-xs font-bold px-3.5 py-2 inline-flex items-center gap-1"
                    >
                      <Share2 className="w-3.5 h-3.5" /> WhatsApp
                    </a>
                    <button
                      type="button"
                      onClick={() => copyLink(cv.videoUrl)}
                      className="rounded-full border border-[#006A4E] text-[#006A4E] dark:text-[#19C37D] text-xs font-bold px-3.5 py-2 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" /> লিংক কপি
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Voter Survey Entry (4 stances + visit note + date + worker name) */}
      <form
        onSubmit={handleSaveVoter}
        className="rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-5 space-y-3"
      >
        <h3 className="text-lg font-extrabold flex items-center gap-2 text-[#006A4E] dark:text-[#19C37D]">
          <PlusCircle className="w-5 h-5" /> বাড়ি বাড়ি ভোটার জরিপ এন্ট্রি
        </h3>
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
          <input value={vNote} onChange={(e) => setVNote(e.target.value)} placeholder="সাক্ষাতের নোট (ঐচ্ছিক)" className={inputCls} />
        </div>
        <p className="text-[11px] text-[#7A847D]">
          কর্মী: {profile.name} · তারিখ: {todayIso} (স্বয়ংক্রিয়ভাবে সংরক্ষিত হবে)
        </p>
        <button
          type="submit"
          disabled={savingVoter}
          className="rounded-full bg-[#006A4E] text-white font-bold px-6 py-2.5 min-h-[44px] cursor-pointer disabled:opacity-60"
        >
          {savingVoter ? 'সংরক্ষণ হচ্ছে...' : 'ভোটার যোগ করুন'}
        </button>
      </form>

      {/* Center Turnout & Result Updater */}
      <form
        onSubmit={handleSaveCenterReport}
        className="rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-5 space-y-3"
      >
        <h3 className="text-lg font-extrabold flex items-center gap-2">
          <BarChart3 className="w-5 h-5 text-[#006A4E]" /> ভোটকেন্দ্র উপস্থিতি ও ফলাফল আপডেট
        </h3>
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
                  className="rounded-xl bg-[#FFF8EC] dark:bg-[#0B1F17] border border-[#DCE6DE] dark:border-[#214738] px-3 py-2 text-xs text-left cursor-pointer"
                >
                  <span className="font-bold block">{c.centerName}</span>
                  <span className="text-[#555555]">উপস্থিতি: {toBengaliDigits(t.turnoutPercent)}%</span>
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
        <button type="submit" disabled={crSaving} className="rounded-full bg-[#006A4E] text-white font-bold px-6 py-2.5 min-h-[44px] cursor-pointer disabled:opacity-60">
          {crSaving ? 'আপডেট হচ্ছে...' : 'কেন্দ্রের হিসাব আপডেট করুন'}
        </button>
      </form>

      {/* Survey center-wise counts */}
      {centerCounts.length > 0 && (
        <div className="rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-5 space-y-3">
          <h3 className="text-base font-extrabold">জরিপ অনুযায়ী কেন্দ্রভিত্তিক হিসাব</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {centerCounts.map((c) => (
              <div key={c.center} className="rounded-2xl bg-[#FFF8EC] dark:bg-[#0B1F17] border border-[#DCE6DE] dark:border-[#214738] p-3.5 text-xs space-y-1">
                <p className="font-extrabold text-sm">{c.center}</p>
                <p className="text-[#555555] dark:text-[#B6C7BE]">
                  মোট: {toBengaliDigits(c.total)} · আমার: {toBengaliDigits(c.mine)} · ভাবছে: {toBengaliDigits(c.thinking)} · প্রতিপক্ষ: {toBengaliDigits(c.opponent)} · কঠিন: {toBengaliDigits(c.hard)}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Enhanced Daily field report */}
      <form
        onSubmit={handleSaveReport}
        className="rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-5 space-y-3"
      >
        <h3 className="text-lg font-extrabold flex items-center gap-2 text-[#006A4E] dark:text-[#19C37D]">
          <ClipboardList className="w-5 h-5" /> দৈনিক মাঠ রিপোর্ট জমা দিন
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input type="date" value={rDate} onChange={(e) => setRDate(e.target.value)} className={inputCls} />
          <input required value={rPlace} onChange={(e) => setRPlace(e.target.value)} placeholder="স্থান / কেন্দ্র *" className={inputCls} />
          <input value={rPara} onChange={(e) => setRPara(e.target.value)} placeholder="পাড়া / এলাকা" className={inputCls} />
          <input value={rMet} onChange={(e) => setRMet(e.target.value)} placeholder="কতজন/কাদের সাথে কথা হয়েছে" className={inputCls} />
          <input type="number" min={0} value={rHouses} onChange={(e) => setRHouses(e.target.value)} placeholder="পরিদর্শনকৃত বাড়ি সংখ্যা" className={`${inputCls} tabular-nums`} />
          <input type="number" min={0} value={rSupporters} onChange={(e) => setRSupporters(e.target.value)} placeholder="নতুন সমর্থক পাওয়া গেছে" className={`${inputCls} tabular-nums`} />
          <textarea rows={2} value={rProblems} onChange={(e) => setRProblems(e.target.value)} placeholder="মাঠের সমস্যা বা অভিযোগ (যদি থাকে)" className={`${inputCls} sm:col-span-2`} />
          <textarea rows={2} value={rResult} onChange={(e) => setRResult(e.target.value)} placeholder="আজকের প্রতিক্রিয়া ও সারসংক্ষেপ" className={`${inputCls} sm:col-span-2`} />
        </div>
        <button
          type="submit"
          disabled={savingReport}
          className="rounded-full bg-[#006A4E] text-white font-bold px-6 py-2.5 min-h-[44px] cursor-pointer disabled:opacity-60"
        >
          {savingReport ? 'পাঠানো হচ্ছে...' : 'রিপোর্ট জমা দিন'}
        </button>
      </form>

      {/* Submitted reports count summary */}
      {reports.length > 0 && (
        <p className="text-xs text-[#555555] dark:text-[#B6C7BE] text-center">
          মোট জমা দেওয়া দৈনিক রিপোর্ট: {toBengaliDigits(reports.length)}টি
        </p>
      )}

      {/* Duty-Hours Opt-in Worker GPS Sharing (Explicit Permission + Start/Stop Duty) */}
      <div className="rounded-3xl bg-[#E6F4EA] dark:bg-[#16372A] border border-[#006A4E]/30 p-5 space-y-3">
        <div className="flex items-start gap-2.5">
          <MapPin className="w-5 h-5 text-[#006A4E] dark:text-[#19C37D] shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h3 className="text-sm font-extrabold text-[#1A1A1A] dark:text-white flex items-center gap-2">
              ডিউটি সময়ে লাইভ লোকেশন শেয়ার
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                  profile.onDuty && profile.locationConsent
                    ? 'bg-[#006A4E] text-white'
                    : 'bg-black/10 dark:bg-white/10 text-[#333333] dark:text-[#D3DFD8]'
                }`}
              >
                {profile.onDuty && profile.locationConsent ? 'ডিউটি চালু' : 'ডিউটি বন্ধ'}
              </span>
            </h3>
            <p className="text-xs text-[#1A1A1A] dark:text-[#E7F0EA] leading-relaxed">
              শুধুমাত্র <strong>ডিউটি সময়ে</strong> আপনার প্রার্থী (অ্যাডমিন) ও সুপার অ্যাডমিন আপনার অবস্থান দেখতে পাবেন। ডিউটি বন্ধ থাকলে কোনো ট্র্যাকিং হয় না এবং অন্য কোনো প্রার্থী বা পাবলিক কখনোই অবস্থান দেখতে পারবেন না।
            </p>
            {profile.onDuty && profile.dutyStartedAt && (
              <p className="text-[11px] text-[#006A4E] dark:text-[#19C37D] font-bold inline-flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" />
                ডিউটি শুরু: {new Date(profile.dutyStartedAt).toLocaleTimeString('bn-BD', { hour: 'numeric', minute: '2-digit' })}
              </p>
            )}
          </div>
        </div>

        {!profile.onDuty || !profile.locationConsent ? (
          <div className="space-y-2.5 pt-1">
            <label className="flex items-start gap-2 text-xs font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={consentChecked}
                onChange={(e) => setConsentChecked(e.target.checked)}
                className="w-4 h-4 mt-0.5 accent-[#006A4E]"
              />
              <span>আমি স্বেচ্ছায় শুধু ডিউটি সময়ে আমার লাইভ অবস্থান শেয়ার করতে সম্মত আছি।</span>
            </label>
            <button
              type="button"
              disabled={!consentChecked}
              onClick={() => onToggleDutyLocation(true, true)}
              className="rounded-full bg-[#006A4E] text-white text-xs font-extrabold px-5 py-2.5 min-h-[42px] cursor-pointer disabled:opacity-50"
            >
              ডিউটি শুরু করুন (লোকেশন চালু)
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={() => onToggleDutyLocation(false, true)}
              className="rounded-full bg-[#D32F2F] text-white text-xs font-extrabold px-5 py-2.5 min-h-[42px] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" /> ডিউটি শেষ করুন (লোকেশন বন্ধ)
            </button>
            <button
              type="button"
              onClick={() => {
                setConsentChecked(false);
                onToggleDutyLocation(false, false);
              }}
              className="rounded-full border border-[#D32F2F] text-[#D32F2F] text-xs font-bold px-4 py-2 min-h-[42px] cursor-pointer"
            >
              সম্মতি প্রত্যাহার
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
