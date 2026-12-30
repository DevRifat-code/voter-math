import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Shield,
  Users,
  UserPlus,
  ClipboardList,
  Wallet,
  Video,
  Copy,
  Check,
  RefreshCw,
  BarChart3,
  Image,
  Megaphone,
  ToggleLeft,
  ToggleRight,
  Download,
  Printer,
  Share2,
  CheckCircle2,
  ExternalLink,
  MapPin,
  CreditCard,
  Database,
  Upload,
  CalendarClock,
  Smartphone,
  Sparkles,
  ShieldAlert,
  Camera,
} from 'lucide-react';
import { DeviceApprovalsPanel } from './DeviceBinding';
import { PosterStudio } from './PosterStudio';
import { WorkerLiveMonitor } from './WorkerLiveMonitor';
import { TabPanel } from './MotionPrimitives';
import { useLanguage } from '../lib/i18n';
import {
  BRAND_INFO,
  type AppUserProfile,
  type AppView,
  type CampaignSettings,
  type CandidateVideoRecord,
  type CenterReportRecord,
  type LedgerRecord,
  type MovementRecord,
  type NoticeRecord,
  type PaymentRecord,
  type PosterOrderRecord,
  type PromiseRecord,
  type ScheduledPostRecord,
  type VideoOrder,
  type VoterRecord,
  type WorkerLocationRecord,
  type WorkerTaskRecord,
} from '../types/app';
import {
  addLedgerEntry,
  addMovement,
  addPromise,
  addVoter,
  addWorkerTask,
  candidateAdminCreateWorker,
  candidateAdminFetchMyOrders,
  candidateAdminFetchWorkerLocations,
  candidateAdminFetchWorkers,
  candidateAdminToggleWorkerStatus,
  fetchCandidateNotices,
  fetchCandidatePayments,
  fetchCandidatePosterOrders,
  fetchCandidateVideos,
  fetchGlobalNotices,
  fetchMyCollection,
  getCampaignSettings,
  postNotice,
  saveCampaignSettings,
  submitPosterOrder,
  submitVideoOrder,
  toggleCandidateVideoVisibility,
  updateScheduledPostStatus,
  upsertCenterReport,
} from '../lib/db';
import {
  computeBudgetSummary,
  computeCenterTotals,
  computePaymentSummary,
  getStatusLabelBn,
  summarizeVoters,
  toBengaliDigits,
} from '../utils/electionMath';
import {
  buildBackupPayload,
  downloadTextFile,
  toCsvString,
  validateBackupRestorePayload,
  type ValidatedRestoreResult,
} from '../utils/backupHelpers';

export type CandidateTab =
  | 'workers'
  | 'videos'
  | 'posters'
  | 'tasks'
  | 'centers'
  | 'budget'
  | 'payments'
  | 'locations'
  | 'backup'
  | 'devices'
  | 'studio'
  | 'live_camera'
  | 'safety'
  | 'notices';
type Tab = CandidateTab;

function formatMinutesAgoBn(ts: unknown): string {
  if (!ts) return 'অজানা';
  const date =
    typeof (ts as { toDate?: () => Date }).toDate === 'function'
      ? (ts as { toDate: () => Date }).toDate()
      : new Date(String(ts));
  const diffMin = Math.max(0, Math.round((Date.now() - date.getTime()) / 60000));
  if (diffMin < 1) return 'এইমাত্র';
  if (diffMin < 60) return `${toBengaliDigits(diffMin)} মিনিট আগে`;
  const hrs = Math.round(diffMin / 60);
  if (hrs < 24) return `${toBengaliDigits(hrs)} ঘণ্টা আগে`;
  return `${toBengaliDigits(Math.round(hrs / 24))} দিন আগে`;
}

function getPaymentOrderTypeLabelBn(t: PaymentRecord['orderType']): string {
  if (t === 'video') return 'ভিডিও অর্ডার';
  if (t === 'poster') return 'পোস্টার অর্ডার';
  return 'অন্যান্য';
}

const inputCls =
  'w-full min-h-[44px] rounded-xl border border-[#E0E7E2] dark:border-[#1D3B2E] bg-[#FAF8F4] dark:bg-[#0B1B15] px-3.5 py-2 text-sm text-[#132019] dark:text-[#EFF5F1] focus:outline-none focus:ring-2 focus:ring-[#006A4E] dark:focus:ring-[#18C37D]';

function getOrderStatusLabelBn(status: VideoOrder['status'] | PosterOrderRecord['status']): string {
  switch (status) {
    case 'new':
    case 'pending':
      return 'অপেক্ষমাণ';
    case 'in_progress':
      return 'তৈরি হচ্ছে';
    case 'delivered':
      return 'ডেলিভারি হয়েছে';
    case 'cancelled':
      return 'বাতিল';
    default:
      return status;
  }
}

export function CandidateAdminPanel({
  profile,
  onNavigate,
  activeTab,
  onTabChange,
  hideSidebar = false,
}: {
  profile: AppUserProfile;
  onNavigate: (view: AppView) => void;
  activeTab?: CandidateTab;
  onTabChange?: (next: CandidateTab) => void;
  hideSidebar?: boolean;
}) {
  const { t, n } = useLanguage();
  const cid = profile.candidateId || profile.uid;
  const [internalTab, setInternalTab] = useState<Tab>('workers');
  const tab = activeTab ?? internalTab;
  const setTab = (next: Tab) => {
    setInternalTab(next);
    onTabChange?.(next);
  };
  const [workers, setWorkers] = useState<AppUserProfile[]>([]);
  const [voters, setVoters] = useState<VoterRecord[]>([]);
  const [ledgers, setLedgers] = useState<LedgerRecord[]>([]);
  const [movements, setMovements] = useState<MovementRecord[]>([]);
  const [orders, setOrders] = useState<VideoOrder[]>([]);
  const [deliveredVideos, setDeliveredVideos] = useState<CandidateVideoRecord[]>([]);
  const [posterOrders, setPosterOrders] = useState<PosterOrderRecord[]>([]);
  const [tasks, setTasks] = useState<WorkerTaskRecord[]>([]);
  const [centerReports, setCenterReports] = useState<CenterReportRecord[]>([]);
  const [globalNotices, setGlobalNotices] = useState<NoticeRecord[]>([]);
  const [candidateNotices, setCandidateNotices] = useState<NoticeRecord[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [workerLocations, setWorkerLocations] = useState<WorkerLocationRecord[]>([]);
  const [selectedLoc, setSelectedLoc] = useState<WorkerLocationRecord | null>(null);
  const [promises, setPromises] = useState<PromiseRecord[]>([]);
  const [scheduledPosts, setScheduledPosts] = useState<ScheduledPostRecord[]>([]);
  const [campaign, setCampaign] = useState<CampaignSettings | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [panelErr, setPanelErr] = useState<string | null>(null);

  // Backup / Safe restore state
  const [restorePreview, setRestorePreview] = useState<ValidatedRestoreResult | null>(null);
  const [restoreBusy, setRestoreBusy] = useState(false);
  const [restoreErr, setRestoreErr] = useState<string | null>(null);

  const mapElRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);

  // Worker creation form state
  const [wName, setWName] = useState('');
  const [wPhone, setWPhone] = useState('');
  const [wEmail, setWEmail] = useState('');
  const [wWard, setWWard] = useState(profile.ward || '');
  const [wCenter, setWCenter] = useState('');
  const [wRoleLabel, setWRoleLabel] = useState('মাঠ পর্যায়ের কর্মী');
  const [wPassword, setWPassword] = useState('');
  const [creating, setCreating] = useState(false);
  const [formErr, setFormErr] = useState<string | null>(null);
  const [createdCreds, setCreatedCreds] = useState<{ name: string; email: string; password: string; phone: string } | null>(null);
  const [copied, setCopied] = useState(false);

  // Video order request form (Candidate Admin CANNOT upload videos directly!)
  const [voQtyChoice, setVoQtyChoice] = useState<'1' | '3' | '5' | '10' | 'custom'>('1');
  const [voCustomQty, setVoCustomQty] = useState('');
  const [voType, setVoType] = useState('পরিচিতি ও প্রতিশ্রুতি ভিডিও');
  const [voSymbolInfo, setVoSymbolInfo] = useState(profile.symbol || '');
  const [voScript, setVoScript] = useState('');
  const [voSlogan, setVoSlogan] = useState('');
  const [voSubmitting, setVoSubmitting] = useState(false);

  // Poster order form
  const [poQty, setPoQty] = useState('১০০০ কপি / ১টি ডিজাইন');
  const [poSize, setPoSize] = useState('A3 সাদাকালো পোস্টার');
  const [poNotes, setPoNotes] = useState('');
  const [poSubmitting, setPoSubmitting] = useState(false);

  // Task assignment form
  const [tkWorkerUid, setTkWorkerUid] = useState('');
  const [tkTitle, setTkTitle] = useState('');
  const [tkArea, setTkArea] = useState('');
  const [tkDueDate, setTkDueDate] = useState(() => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' }));
  const [tkInstructions, setTkInstructions] = useState('');
  const [tkSaving, setTkSaving] = useState(false);

  // Center turnout & live result form
  const [crEditingId, setCrEditingId] = useState('');
  const [crName, setCrName] = useState('');
  const [crWard, setCrWard] = useState(profile.ward || '');
  const [crTotalVoters, setCrTotalVoters] = useState('');
  const [crVotesCast, setCrVotesCast] = useState('');
  const [crMyVotes, setCrMyVotes] = useState('');
  const [crOppVotes, setCrOppVotes] = useState('');
  const [crOtherVotes, setCrOtherVotes] = useState('');
  const [crSaving, setCrSaving] = useState(false);

  // Budget & expense form
  const [budgetLimitInput, setBudgetLimitInput] = useState('');
  const [expCategory, setExpCategory] = useState('পোস্টার ও লিফলেট');
  const [expTitle, setExpTitle] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expDate, setExpDate] = useState(() => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' }));
  const [expPaidBy, setExpPaidBy] = useState(profile.name || '');
  const [expNote, setExpNote] = useState('');
  const [expSaving, setExpSaving] = useState(false);

  // Notice form
  const [ntTitle, setNtTitle] = useState('');
  const [ntBody, setNtBody] = useState('');
  const [ntSaving, setNtSaving] = useState(false);

  const showToast = (msg: string) => {
    setPanelErr(null);
    setToast(msg);
    window.setTimeout(() => setToast(null), 3500);
  };

  const loadData = async () => {
    const [wk, vt, lg, mv, ord, dv, po, tk, cr, gn, cn, camp, pays, locs, prm, sps] = await Promise.all([
      candidateAdminFetchWorkers(cid).catch(() => []),
      fetchMyCollection<VoterRecord>('voters', cid, 300).catch(() => []),
      fetchMyCollection<LedgerRecord>('ledgers', cid, 200).catch(() => []),
      fetchMyCollection<MovementRecord>('movements', cid, 100).catch(() => []),
      candidateAdminFetchMyOrders(cid).catch(() => []),
      fetchCandidateVideos(cid, false).catch(() => []),
      fetchCandidatePosterOrders(cid).catch(() => []),
      fetchMyCollection<WorkerTaskRecord>('workerTasks', cid, 100).catch(() => []),
      fetchMyCollection<CenterReportRecord>('centerReports', cid, 100).catch(() => []),
      fetchGlobalNotices().catch(() => []),
      fetchCandidateNotices(cid).catch(() => []),
      getCampaignSettings(cid).catch(() => null),
      fetchCandidatePayments(cid).catch(() => []),
      candidateAdminFetchWorkerLocations(cid).catch(() => []),
      fetchMyCollection<PromiseRecord>('promises', cid, 200).catch(() => []),
      fetchMyCollection<ScheduledPostRecord>('scheduledPosts', cid, 100).catch(() => []),
    ]);
    setWorkers(wk);
    setVoters(vt);
    setLedgers(lg);
    setMovements(mv);
    setOrders(ord);
    setDeliveredVideos(dv);
    setPosterOrders(po);
    setTasks(tk);
    setCenterReports(cr);
    setGlobalNotices(gn);
    setCandidateNotices(cn);
    setCampaign(camp);
    setPayments(pays);
    setWorkerLocations(locs);
    setPromises(prm);
    setScheduledPosts(sps);
    if (camp?.budgetLimit !== undefined) {
      setBudgetLimitInput(String(camp.budgetLimit));
    }
  };

  useEffect(() => {
    loadData();
  }, [profile.uid]);

  // Refresh own workers' duty-hours live locations while viewing locations tab
  useEffect(() => {
    if (tab !== 'locations') return;
    const t = window.setInterval(() => {
      candidateAdminFetchWorkerLocations(cid).then(setWorkerLocations).catch(() => {});
    }, 15000);
    return () => window.clearInterval(t);
  }, [tab, cid]);

  // Mount/update Leaflet map for own workers only
  useEffect(() => {
    if (tab !== 'locations') {
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        layerRef.current = null;
      }
      return;
    }
    if (!mapElRef.current) return;
    if (!mapRef.current) {
      mapRef.current = L.map(mapElRef.current).setView([25.7985, 88.4585], 13);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap',
      }).addTo(mapRef.current);
      layerRef.current = L.layerGroup().addTo(mapRef.current);
    }
    const group = layerRef.current!;
    group.clearLayers();
    workerLocations.forEach((loc) => {
      const isLive = Boolean(loc.onDuty && loc.sharing);
      L.circleMarker([loc.lat, loc.lng], {
        radius: 10,
        color: '#FFFFFF',
        weight: 2,
        fillColor: isLive ? '#006A4E' : '#94A3B8',
        fillOpacity: 0.95,
      })
        .bindPopup(
          `<strong>${loc.name}</strong><br/>${loc.area || ''} · ${isLive ? 'ডিউটি চালু (লাইভ)' : 'ডিউটি বন্ধ'}`,
        )
        .addTo(group);
    });
    if (selectedLoc?.trail && selectedLoc.trail.length > 1) {
      L.polyline(
        selectedLoc.trail.map((pt) => [pt.lat, pt.lng] as [number, number]),
        { color: '#D32F2F', weight: 3 },
      ).addTo(group);
      mapRef.current.setView([selectedLoc.lat, selectedLoc.lng], 15);
    }
  }, [tab, workerLocations, selectedLoc]);

  useEffect(() => {
    return () => {
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        layerRef.current = null;
      }
    };
  }, []);

  const voterSummary = useMemo(() => summarizeVoters(voters), [voters]);
  const centerTotals = useMemo(() => computeCenterTotals(centerReports), [centerReports]);

  const expenses = useMemo(() => ledgers.filter((l) => l.type === 'expense'), [ledgers]);
  const budgetSummary = useMemo(
    () => computeBudgetSummary(Number(campaign?.budgetLimit) || 0, expenses),
    [campaign?.budgetLimit, expenses],
  );
  const paymentSummary = useMemo(() => computePaymentSummary(payments), [payments]);
  const pendingPosts = useMemo(
    () => scheduledPosts.filter((p) => p.status === 'pending' || p.status === 'draft'),
    [scheduledPosts],
  );

  const centerSurveyStats = useMemo(() => {
    const map = new Map<string, VoterRecord[]>();
    for (const v of voters) {
      const key = (v.center || '').trim() || 'কেন্দ্র উল্লেখ নেই';
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(v);
    }
    return [...map.entries()]
      .map(([center, list]) => ({ center, ...summarizeVoters(list) }))
      .sort((a, b) => b.total - a.total);
  }, [voters]);

  const handleCreateWorker = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormErr(null);
    setCreatedCreds(null);
    if (!wName.trim() || !wPhone.trim()) {
      setFormErr('কর্মীর নাম ও মোবাইল নম্বর আবশ্যক।');
      return;
    }
    if (wPassword.length < 6) {
      setFormErr('অস্থায়ী পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।');
      return;
    }
    setCreating(true);
    try {
      const result = await candidateAdminCreateWorker({
        adminProfile: profile,
        name: wName,
        phone: wPhone,
        emailOrPhone: wEmail.trim() || wPhone.trim(),
        tempPassword: wPassword,
        ward: wWard,
        center: wCenter,
        roleLabel: wRoleLabel,
      });
      setCreatedCreds({
        name: wName.trim(),
        email: result.loginEmail,
        password: result.tempPassword,
        phone: wPhone.trim(),
      });
      setWName('');
      setWPhone('');
      setWEmail('');
      setWCenter('');
      setWPassword('');
      await loadData();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('email-already-in-use')) {
        setFormErr('এই ইমেইল বা মোবাইল দিয়ে আগেই একটি অ্যাকাউন্ট তৈরি করা হয়েছে।');
      } else {
        setFormErr('কর্মী অ্যাকাউন্ট তৈরি করা যায়নি। তথ্য যাচাই করে আবার চেষ্টা করুন।');
      }
    } finally {
      setCreating(false);
    }
  };

  const handleCopyCreds = () => {
    if (!createdCreds) return;
    const text = `ভোটের মাঠ — মাঠ কর্মী লগইন তথ্য\nনাম: ${createdCreds.name}\nইমেইল: ${createdCreds.email}\nঅস্থায়ী পাসওয়ার্ড: ${createdCreds.password}\nলগইন: ${window.location.origin}`;
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const handleToggleWorker = async (w: AppUserProfile) => {
    const next = w.status === 'approved' ? 'suspended' : 'approved';
    await candidateAdminToggleWorkerStatus(w.uid, next);
    setWorkers((prev) => prev.map((x) => (x.uid === w.uid ? { ...x, status: next } : x)));
  };

  const handleSubmitVideoOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    const qtyLabel = voQtyChoice === 'custom' ? (voCustomQty.trim() || 'কাস্টম') : `${toBengaliDigits(voQtyChoice)}টি ভিডিও`;
    setVoSubmitting(true);
    setPanelErr(null);
    try {
      await submitVideoOrder({
        ownerUid: cid,
        candidateId: cid,
        ownerAdminId: cid,
        candidateName: profile.name,
        post: profile.post || 'প্রার্থী',
        union: profile.union || profile.assignedUnion || 'ইউনিয়ন',
        ward: profile.ward || profile.assignedWard || '',
        symbolName: voSymbolInfo.trim() || profile.symbol || '',
        videoType: voType,
        quantity: qtyLabel,
        messageProblems: voScript.trim(),
        slogan: voSlogan.trim(),
        contactPhone: profile.phone || '',
        orderedBy: 'প্রার্থী অ্যাডমিন',
      });
      setVoScript('');
      setVoSlogan('');
      setVoCustomQty('');
      showToast('ভিডিও অর্ডার সুপার অ্যাডমিনের কাছে পাঠানো হয়েছে।');
      await loadData();
    } catch {
      setPanelErr('ভিডিও অর্ডার পাঠানো যায়নি। আবার চেষ্টা করুন।');
    } finally {
      setVoSubmitting(false);
    }
  };

  const handleToggleVideoVisibility = async (cv: CandidateVideoRecord) => {
    const next = !cv.visibleToWorkers;
    setDeliveredVideos((prev) => prev.map((x) => (x.id === cv.id ? { ...x, visibleToWorkers: next } : x)));
    try {
      await toggleCandidateVideoVisibility(cv.id, next);
      showToast(next ? 'ভিডিওটি আপনার মাঠ কর্মীদের জন্য চালু করা হয়েছে।' : 'ভিডিওটি মাঠ কর্মীদের থেকে লুকানো হয়েছে।');
    } catch {
      setDeliveredVideos((prev) => prev.map((x) => (x.id === cv.id ? { ...x, visibleToWorkers: !next } : x)));
      setPanelErr('ভিডিওর অবস্থা পরিবর্তন করা যায়নি।');
    }
  };

  const handleSubmitPosterOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!poQty.trim() || !poSize.trim()) return;
    setPoSubmitting(true);
    setPanelErr(null);
    try {
      await submitPosterOrder({
        candidateId: cid,
        candidateName: profile.name,
        quantity: poQty,
        sizeType: poSize,
        notes: poNotes,
        contactPhone: profile.phone || '',
      });
      setPoNotes('');
      showToast('পোস্টার অর্ডার সুপার অ্যাডমিনের কাছে পাঠানো হয়েছে।');
      await loadData();
    } catch {
      setPanelErr('পোস্টার অর্ডার পাঠানো যায়নি।');
    } finally {
      setPoSubmitting(false);
    }
  };

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tkTitle.trim()) return;
    setTkSaving(true);
    setPanelErr(null);
    try {
      const assigned = workers.find((w) => w.uid === tkWorkerUid);
      await addWorkerTask(cid, {
        assignedWorkerUid: assigned ? assigned.uid : '',
        assignedWorkerName: assigned ? assigned.name : 'সকল কর্মী',
        title: tkTitle,
        area: tkArea,
        dueDate: tkDueDate,
        instructions: tkInstructions,
      });
      setTkTitle('');
      setTkArea('');
      setTkInstructions('');
      showToast('দৈনিক কাজ নির্ধারণ করা হয়েছে।');
      await loadData();
    } catch {
      setPanelErr('কাজ নির্ধারণ করা যায়নি।');
    } finally {
      setTkSaving(false);
    }
  };

  const handleSaveCenterReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!crName.trim()) return;
    setCrSaving(true);
    setPanelErr(null);
    try {
      await upsertCenterReport(cid, {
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
      });
      setCrEditingId('');
      setCrName('');
      setCrTotalVoters('');
      setCrVotesCast('');
      setCrMyVotes('');
      setCrOppVotes('');
      setCrOtherVotes('');
      showToast('ভোটকেন্দ্রের উপস্থিতি ও ফলাফল আপডেট হয়েছে।');
      await loadData();
    } catch {
      setPanelErr('ভোটকেন্দ্রের তথ্য সংরক্ষণ করা যায়নি।');
    } finally {
      setCrSaving(false);
    }
  };

  const handleSaveBudgetLimit = async () => {
    const val = Math.max(0, Number(budgetLimitInput) || 0);
    try {
      await saveCampaignSettings(cid, { budgetLimit: val });
      setCampaign((prev) => ({ ...(prev || { ownerUid: cid }), budgetLimit: val }));
      showToast('মোট প্রচার বাজেট সংরক্ষিত হয়েছে।');
    } catch {
      setPanelErr('বাজেট সংরক্ষণ করা যায়নি।');
    }
  };

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(expAmount);
    if (!expTitle.trim() || !Number.isFinite(amt) || amt <= 0) {
      setPanelErr('খরচের বিবরণ এবং সঠিক টাকার পরিমাণ লিখুন।');
      return;
    }
    setExpSaving(true);
    setPanelErr(null);
    try {
      await addLedgerEntry(cid, {
        type: 'expense',
        title: expTitle.trim(),
        subtitle: expCategory,
        amount: amt,
        date: expDate,
        para: expPaidBy.trim(),
        note: expNote.trim(),
      });
      setExpTitle('');
      setExpAmount('');
      setExpNote('');
      showToast('খরচের হিসাব যোগ হয়েছে।');
      await loadData();
    } catch {
      setPanelErr('খরচ যোগ করা যায়নি।');
    } finally {
      setExpSaving(false);
    }
  };

  const handlePostCandidateNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ntTitle.trim() || !ntBody.trim()) return;
    setNtSaving(true);
    setPanelErr(null);
    try {
      await postNotice({
        scope: 'candidate',
        candidateId: cid,
        authorUid: profile.uid,
        authorName: profile.name,
        title: ntTitle,
        body: ntBody,
      });
      setNtTitle('');
      setNtBody('');
      showToast('আপনার সকল মাঠ কর্মীর জন্য নোটিশ প্রকাশিত হয়েছে।');
      await loadData();
    } catch {
      setPanelErr('নোটিশ প্রকাশ করা যায়নি।');
    } finally {
      setNtSaving(false);
    }
  };

  const handleCopyText = (text: string, msg: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    showToast(msg);
  };

  const handleCandidatePostStatus = async (postId: string, status: ScheduledPostRecord['status']) => {
    try {
      await updateScheduledPostStatus(postId, status);
      setScheduledPosts((prev) => prev.map((p) => (p.id === postId ? { ...p, status } : p)));
      showToast(status === 'approved' ? 'পোস্ট অনুমোদিত হয়েছে।' : 'পোস্ট বাতিল করা হয়েছে।');
    } catch {
      setPanelErr('পোস্টের অবস্থা আপডেট করা যায়নি।');
    }
  };

  const todayStamp = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' });

  const handleExportFullJson = () => {
    const payload = buildBackupPayload({
      scope: 'tenant',
      candidateId: cid,
      data: {
        voters: voters as unknown as Array<Record<string, unknown>>,
        ledgers: ledgers as unknown as Array<Record<string, unknown>>,
        promises: promises as unknown as Array<Record<string, unknown>>,
        centerReports: centerReports as unknown as Array<Record<string, unknown>>,
        movements: movements as unknown as Array<Record<string, unknown>>,
        workers: workers as unknown as Array<Record<string, unknown>>,
        tasks: tasks as unknown as Array<Record<string, unknown>>,
        payments: payments as unknown as Array<Record<string, unknown>>,
      },
    });
    downloadTextFile(`voter-math-backup-${todayStamp()}.json`, JSON.stringify(payload, null, 2), 'application/json;charset=utf-8');
    showToast('সম্পূর্ণ JSON ব্যাকআপ ডাউনলোড হয়েছে।');
  };

  const handleExportCsv = (kind: 'voters' | 'expenses' | 'promises' | 'centers' | 'payments' | 'movements') => {
    const date = todayStamp();
    if (kind === 'voters') {
      const csv = toCsvString(
        voters as unknown as Array<Record<string, unknown>>,
        [
          { key: 'name', label: 'নাম' },
          { key: 'guardian', label: 'পিতা/স্বামী' },
          { key: 'voterNo', label: 'ভোটার নং/ক্রমিক' },
          { key: 'para', label: 'পাড়া' },
          { key: 'house', label: 'বাড়ি' },
          { key: 'ward', label: 'ওয়ার্ড' },
          { key: 'center', label: 'ভোটকেন্দ্র' },
          { key: 'phone', label: 'মোবাইল' },
          { key: 'stance', label: 'সমর্থন অবস্থা' },
          { key: 'voted', label: 'ভোট দিয়েছেন' },
          { key: 'note', label: 'নোট' },
        ],
      );
      downloadTextFile(`voters-${date}.csv`, csv, 'text/csv;charset=utf-8');
    } else if (kind === 'expenses') {
      const csv = toCsvString(
        expenses as unknown as Array<Record<string, unknown>>,
        [
          { key: 'date', label: 'তারিখ' },
          { key: 'subtitle', label: 'খাত' },
          { key: 'title', label: 'বিবরণ' },
          { key: 'amount', label: 'টাকা' },
          { key: 'para', label: 'পরিশোধকারী' },
          { key: 'note', label: 'নোট' },
        ],
      );
      downloadTextFile(`expenses-${date}.csv`, csv, 'text/csv;charset=utf-8');
    } else if (kind === 'promises') {
      const csv = toCsvString(
        promises as unknown as Array<Record<string, unknown>>,
        [
          { key: 'date', label: 'তারিখ' },
          { key: 'para', label: 'পাড়া' },
          { key: 'title', label: 'প্রতিশ্রুতি' },
          { key: 'category', label: 'ধরন' },
          { key: 'status', label: 'অবস্থা' },
          { key: 'note', label: 'নোট' },
        ],
      );
      downloadTextFile(`promises-${date}.csv`, csv, 'text/csv;charset=utf-8');
    } else if (kind === 'centers') {
      const csv = toCsvString(
        centerReports as unknown as Array<Record<string, unknown>>,
        [
          { key: 'centerName', label: 'ভোটকেন্দ্র' },
          { key: 'ward', label: 'ওয়ার্ড' },
          { key: 'totalVoters', label: 'মোট ভোটার' },
          { key: 'votesCast', label: 'প্রদত্ত ভোট' },
          { key: 'myVotes', label: 'আমার ভোট' },
          { key: 'opponentVotes', label: 'প্রতিদ্বন্দ্বীর ভোট' },
          { key: 'otherVotes', label: 'অন্যান্য' },
        ],
      );
      downloadTextFile(`center-reports-${date}.csv`, csv, 'text/csv;charset=utf-8');
    } else if (kind === 'payments') {
      const csv = toCsvString(
        payments as unknown as Array<Record<string, unknown>>,
        [
          { key: 'paymentDate', label: 'তারিখ' },
          { key: 'title', label: 'বিবরণ' },
          { key: 'orderType', label: 'ধরন' },
          { key: 'paymentMethod', label: 'মাধ্যম' },
          { key: 'totalAmount', label: 'মোট বিল' },
          { key: 'paidAmount', label: 'পরিশোধিত' },
          { key: 'dueAmount', label: 'বাকি' },
          { key: 'note', label: 'নোট' },
        ],
      );
      downloadTextFile(`payments-${date}.csv`, csv, 'text/csv;charset=utf-8');
    } else {
      const csv = toCsvString(
        movements as unknown as Array<Record<string, unknown>>,
        [
          { key: 'date', label: 'তারিখ' },
          { key: 'workerName', label: 'কর্মী' },
          { key: 'place', label: 'স্থান' },
          { key: 'para', label: 'পাড়া' },
          { key: 'housesVisited', label: 'বাড়ি পরিদর্শন' },
          { key: 'supportersFound', label: 'নতুন সমর্থক' },
          { key: 'result', label: 'ফলাফল' },
          { key: 'problems', label: 'সমস্যা' },
        ],
      );
      downloadTextFile(`field-reports-${date}.csv`, csv, 'text/csv;charset=utf-8');
    }
    showToast('CSV ফাইল ডাউনলোড হয়েছে।');
  };

  const handleSelectRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setRestoreErr(null);
    setRestorePreview(null);
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const validated = validateBackupRestorePayload(text, cid, false);
      if (!validated.ok) {
        setRestoreErr(validated.error || 'ব্যাকআপ ফাইলটি যাচাই করা যায়নি।');
        return;
      }
      setRestorePreview(validated);
    } catch {
      setRestoreErr('ফাইল পড়া যায়নি। আবার চেষ্টা করুন।');
    } finally {
      e.target.value = '';
    }
  };

  const handleConfirmRestore = async () => {
    if (!restorePreview || !restorePreview.ok) return;
    setRestoreBusy(true);
    setRestoreErr(null);
    try {
      let imported = 0;
      for (const v of restorePreview.voters) {
        await addVoter(cid, v, profile.uid);
        imported += 1;
      }
      for (const p of restorePreview.promises) {
        await addPromise(cid, p);
        imported += 1;
      }
      for (const l of restorePreview.ledgers) {
        await addLedgerEntry(cid, l);
        imported += 1;
      }
      for (const m of restorePreview.movements) {
        await addMovement(cid, m, profile.uid);
        imported += 1;
      }
      for (const c of restorePreview.centerReports) {
        await upsertCenterReport(cid, {
          ...c,
          updatedByUid: profile.uid,
          updatedByName: profile.name,
        });
        imported += 1;
      }
      setRestorePreview(null);
      showToast(`মোট ${toBengaliDigits(imported)}টি এন্ট্রি নিরাপদে আপনার অ্যাকাউন্টে যুক্ত হয়েছে।`);
      await loadData();
    } catch {
      setRestoreErr('রিস্টোর করার সময় সমস্যা হয়েছে। কিছু এন্ট্রি বাকি থাকতে পারে।');
    } finally {
      setRestoreBusy(false);
    }
  };

  return (
    <div className="space-y-5 overflow-x-hidden">
      {/* Header */}
      <div className="rounded-2xl bg-white dark:bg-[#0F241C] border border-[#E0E7E2] dark:border-[#1D3B2E] p-5 sm:p-6 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          <span className="inline-flex items-center gap-1.5 rounded-md bg-[#006A4E]/10 text-[#006A4E] dark:bg-[#18C37D]/15 dark:text-[#18C37D] px-2.5 py-1 text-xs font-extrabold">
            <Shield className="w-3.5 h-3.5" /> {t('প্রার্থী (অ্যাডমিন) প্যানেল', 'Candidate (Admin) Panel')}
          </span>
          <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#132019] dark:text-[#EFF5F1]">
            {profile.name}
          </h2>
          <p className="text-xs sm:text-sm text-[#56695F] dark:text-[#9DB2A6]">
            {profile.post || t('প্রার্থী', 'Candidate')} {profile.union ? `· ${profile.union}` : ''} {profile.ward ? `· ${t('ওয়ার্ড', 'Ward')} ${profile.ward}` : ''} — {t('আপনার সব তথ্য অন্য প্রার্থীদের থেকে সম্পূর্ণ আলাদা ও নিরাপদ।', 'All your data is strictly isolated from other candidates.')}
          </p>
        </div>
        <button
          type="button"
          onClick={loadData}
          className="rounded-xl bg-[#006A4E] hover:bg-[#00553E] dark:bg-[#18C37D] dark:text-[#081711] dark:hover:bg-[#14A96C] text-white font-bold px-4 py-2.5 min-h-[44px] inline-flex items-center gap-2 cursor-pointer transition shrink-0"
        >
          <RefreshCw className="w-4 h-4" /> {t('রিফ্রেশ', 'Refresh')}
        </button>
      </div>

      {toast && (
        <div className="rounded-xl bg-[#E6F4EA] dark:bg-[#16372A] border border-[#006A4E]/20 px-4 py-2.5 text-sm font-bold text-[#006A4E] dark:text-[#18C37D]">
          {toast}
        </div>
      )}
      {panelErr && (
        <div className="rounded-xl bg-[#C62828]/10 border border-[#C62828]/25 px-4 py-2.5 text-sm font-bold text-[#C62828] dark:text-[#EF5350]">
          {panelErr}
        </div>
      )}

      {/* Isolated KPI Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl bg-white dark:bg-[#0F241C] border border-[#E0E7E2] dark:border-[#1D3B2E] p-4">
          <p className="text-xs font-semibold text-[#56695F] dark:text-[#9DB2A6]">{t('আমার মাঠ কর্মী', 'Field Workers')}</p>
          <p className="text-3xl font-extrabold tabular-nums text-[#006A4E] dark:text-[#18C37D] mt-1">
            {n(workers.length)}
          </p>
        </div>
        <div className="rounded-2xl bg-white dark:bg-[#0F241C] border border-[#E0E7E2] dark:border-[#1D3B2E] p-4">
          <p className="text-xs font-semibold text-[#56695F] dark:text-[#9DB2A6]">{t('সংগৃহীত ভোটার', 'Collected Voters')}</p>
          <p className="text-3xl font-extrabold tabular-nums text-[#006A4E] dark:text-[#18C37D] mt-1">
            {n(voterSummary.total)}
          </p>
        </div>
        <div className="rounded-2xl bg-white dark:bg-[#0F241C] border border-[#E0E7E2] dark:border-[#1D3B2E] p-4">
          <p className="text-xs font-semibold text-[#56695F] dark:text-[#9DB2A6]">{t('আমার সমর্থক', 'Supporters')}</p>
          <p className="text-3xl font-extrabold tabular-nums text-[#006A4E] dark:text-[#18C37D] mt-1">
            {n(voterSummary.mine)}
          </p>
        </div>
        <div className="rounded-2xl bg-white dark:bg-[#0F241C] border border-[#E0E7E2] dark:border-[#1D3B2E] p-4">
          <p className="text-xs font-semibold text-[#56695F] dark:text-[#9DB2A6]">{t('মোট প্রচার খরচ', 'Campaign Expense')}</p>
          <p className="text-2xl font-extrabold tabular-nums text-[#8C6200] dark:text-[#F5B82E] mt-1">
            ৳ {n(budgetSummary.totalExpense)}
          </p>
        </div>
      </div>

      {/* Quick tool links */}
      <div className="flex flex-wrap gap-2">
        {[
          { view: 'slip' as AppView, label: t('ভোটার স্লিপ ও Excel আমদানি', 'Voter Slip & CSV Import') },
          { view: 'counter' as AppView, label: t('ভোটার হিসাব', 'Voter Counter') },
          { view: 'khata' as AppView, label: t('প্রচার খাতা', 'Campaign Ledger') },
          { view: 'idcard' as AppView, label: t('কর্মী আইডি কার্ড', 'Worker ID Card') },
          { view: 'map' as AppView, label: t('ম্যাপ ও মুভমেন্ট', 'Map & Movements') },
          {
            view: 'posts' as AppView,
            label: `${t('পোস্ট অনুমোদন', 'Post Approvals')}${pendingPosts.length > 0 ? ` (${n(pendingPosts.length)})` : ''}`,
          },
        ].map((lnk) => (
          <button
            key={lnk.view}
            type="button"
            onClick={() => onNavigate(lnk.view)}
            className="rounded-xl bg-white dark:bg-[#0F241C] border border-[#E0E7E2] dark:border-[#1D3B2E] hover:border-[#006A4E] dark:hover:border-[#18C37D] text-[#006A4E] dark:text-[#18C37D] text-xs font-bold px-3.5 py-2 cursor-pointer transition"
          >
            {lnk.label}
          </button>
        ))}
      </div>

      {/* Sidebar + Content Layout (inner sidebar hidden when using unified App sidebar) */}
      <div className={hideSidebar ? '' : 'lg:grid lg:grid-cols-[232px_minmax(0,1fr)] gap-5 items-start space-y-4 lg:space-y-0'}>
        {!hideSidebar && (
          <aside className="lg:sticky lg:top-20 rounded-2xl lg:bg-white lg:dark:bg-[#0F241C] lg:border lg:border-[#E0E7E2] lg:dark:border-[#1D3B2E] lg:p-2.5">
            <nav
              aria-label={t('প্রার্থী প্যানেল মেনু', 'Candidate panel menu')}
              className="flex lg:flex-col gap-1.5 overflow-x-auto lg:overflow-visible no-scrollbar pb-1 lg:pb-0"
            >
              {[
                { id: 'workers', label: `${t('মাঠ কর্মী', 'Workers')} (${n(workers.length)})`, icon: Users },
                { id: 'videos', label: `${t('ভিডিও ও অর্ডার', 'Videos & Orders')} (${n(deliveredVideos.length)})`, icon: Video },
                { id: 'posters', label: `${t('পোস্টার অর্ডার', 'Poster Orders')} (${n(posterOrders.length)})`, icon: Image },
                { id: 'studio', label: t('পোস্টার স্টুডিও', 'Poster Studio'), icon: Sparkles },
                { id: 'devices', label: t('ডিভাইস অনুমোদন', 'Device Approvals'), icon: Smartphone },
                { id: 'live_camera', label: t('কর্মী লাইভ ক্যামেরা', 'Worker Live Camera'), icon: Camera },
                { id: 'safety', label: t('নিরাপত্তা ও লাইভ', 'Safety & Live'), icon: ShieldAlert },
                { id: 'tasks', label: t('কাজ ও রিপোর্ট', 'Tasks & Reports'), icon: ClipboardList },
                { id: 'centers', label: t('ভোট ও ফলাফল', 'Centers & Results'), icon: BarChart3 },
                { id: 'budget', label: t('বাজেট ও খরচ', 'Budget & Expense'), icon: Wallet },
                { id: 'payments', label: t('পেমেন্ট হিসাব', 'Payments'), icon: CreditCard },
                { id: 'locations', label: t('কর্মী লোকেশন', 'Worker Locations'), icon: MapPin },
                { id: 'backup', label: t('ব্যাকআপ ও এক্সপোর্ট', 'Backup & Export'), icon: Database },
                { id: 'notices', label: `${t('নোটিশ বোর্ড', 'Notice Board')}${globalNotices.length > 0 ? ` (${n(globalNotices.length)})` : ''}`, icon: Megaphone },
              ].map((t) => {
                const active = tab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTab(t.id as Tab)}
                    className={`rounded-xl px-3.5 py-2.5 min-h-[42px] text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition lg:w-full ${
                      active
                        ? 'bg-[#006A4E] text-white dark:bg-[#18C37D] dark:text-[#081711] shadow-xs'
                        : 'bg-white dark:bg-[#0F241C] lg:bg-transparent lg:dark:bg-transparent border border-[#E0E7E2] dark:border-[#1D3B2E] lg:border-transparent lg:dark:border-transparent text-[#132019] dark:text-[#E7F0EA] hover:bg-[#FAF8F4] dark:hover:bg-[#152F25]'
                    }`}
                  >
                    <t.icon className="w-4 h-4 shrink-0" />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>
        )}

        <div className="min-w-0">
          <TabPanel tabKey={tab}>

      {/* WORKERS TAB */}
      {tab === 'workers' && (
        <div className="space-y-5">
          <form
            onSubmit={handleCreateWorker}
            className="rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-5 space-y-4"
          >
            <div className="space-y-1">
              <h3 className="text-lg font-extrabold flex items-center gap-2 text-[#006A4E] dark:text-[#19C37D]">
                <UserPlus className="w-5 h-5" /> নতুন মাঠ কর্মী অ্যাকাউন্ট তৈরি করুন
              </h3>
              <p className="text-xs text-[#555555] dark:text-[#B6C7BE]">
                মাঠ কর্মীরা নিজে নিবন্ধন করতে পারেন না। এখান থেকে তৈরি করা ইমেইল ও অস্থায়ী পাসওয়ার্ড দিয়ে কর্মী লগইন করে ভোটার জরিপ ও দৈনিক রিপোর্ট জমা দেবেন।
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input required value={wName} onChange={(e) => setWName(e.target.value)} placeholder="কর্মীর পূর্ণ নাম *" className={inputCls} />
              <input required type="tel" value={wPhone} onChange={(e) => setWPhone(e.target.value)} placeholder="মোবাইল নম্বর (017XXXXXXXX) *" className={`${inputCls} tabular-nums`} />
              <input value={wEmail} onChange={(e) => setWEmail(e.target.value)} placeholder="ইমেইল (না দিলে মোবাইল থেকে স্বয়ংক্রিয় হবে)" className={inputCls} />
              <input required type="password" autoComplete="new-password" value={wPassword} onChange={(e) => setWPassword(e.target.value)} placeholder="অস্থায়ী পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর) *" className={inputCls} />
              <input value={wWard} onChange={(e) => setWWard(e.target.value)} placeholder="দায়িত্বপ্রাপ্ত ওয়ার্ড (যেমন: ৯)" className={inputCls} />
              <input value={wCenter} onChange={(e) => setWCenter(e.target.value)} placeholder="দায়িত্বপ্রাপ্ত ভোট কেন্দ্র" className={inputCls} />
              <input value={wRoleLabel} onChange={(e) => setWRoleLabel(e.target.value)} placeholder="পদবি (যেমন: পোলিং এজেন্ট / কর্মী)" className={`${inputCls} sm:col-span-2`} />
            </div>

            {formErr && <p className="text-sm font-bold text-[#D32F2F]">{formErr}</p>}

            <button
              type="submit"
              disabled={creating}
              className="rounded-full bg-[#006A4E] text-white font-extrabold px-6 py-3 min-h-[46px] inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <UserPlus className="w-4 h-4" />
              {creating ? 'তৈরি হচ্ছে...' : 'কর্মী অ্যাকাউন্ট তৈরি করুন'}
            </button>

            {createdCreds && (
              <div className="rounded-2xl bg-[#E6F4EA] dark:bg-[#16372A] border border-[#006A4E]/30 p-4 space-y-2.5">
                <p className="text-sm font-extrabold text-[#006A4E] dark:text-[#19C37D]">
                  কর্মী অ্যাকাউন্ট তৈরি সম্পন্ন হয়েছে! নিচের তথ্য কর্মীকে পাঠিয়ে দিন:
                </p>
                <div className="text-xs space-y-1 font-mono bg-white dark:bg-[#0B1F17] p-3 rounded-xl">
                  <p>নাম: {createdCreds.name}</p>
                  <p>লগইন ইমেইল: {createdCreds.email}</p>
                  <p>অস্থায়ী পাসওয়ার্ড: {createdCreds.password}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleCopyCreds}
                    className="rounded-full bg-[#006A4E] text-white text-xs font-bold px-4 py-2 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? 'কপি হয়েছে' : 'লগইন তথ্য কপি করুন'}
                  </button>
                  <a
                    href={`https://wa.me/${createdCreds.phone.replace(/\D/g, '').startsWith('88') ? createdCreds.phone.replace(/\D/g, '') : `88${createdCreds.phone.replace(/\D/g, '')}`}?text=${encodeURIComponent(`আসসালামু আলাইকুম ${createdCreds.name}, ${BRAND_INFO.name} অ্যাপে আপনার মাঠ কর্মী অ্যাকাউন্ট খোলা হয়েছে।\nলগইন ইমেইল: ${createdCreds.email}\nঅস্থায়ী পাসওয়ার্ড: ${createdCreds.password}`)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-full border border-[#006A4E] text-[#006A4E] dark:text-[#19C37D] text-xs font-bold px-4 py-2"
                  >
                    WhatsApp-এ পাঠান
                  </a>
                </div>
              </div>
            )}
          </form>

          <div className="space-y-3">
            {workers.map((w) => (
              <div key={w.uid} className="rounded-2xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-extrabold text-base flex items-center gap-2">
                    <span>{w.name}</span>
                    <span className={`text-[11px] font-bold rounded-full px-2.5 py-0.5 ${w.status === 'approved' ? 'bg-[#E6F4EA] text-[#006A4E]' : 'bg-[#D32F2F]/12 text-[#D32F2F]'}`}>
                      {getStatusLabelBn(w.status)}
                    </span>
                  </p>
                  <p className="text-xs text-[#555555] dark:text-[#B6C7BE] tabular-nums mt-0.5">
                    {w.phone} · {w.email}
                  </p>
                  <p className="text-xs text-[#7A847D] mt-0.5">
                    {w.workerRoleLabel || 'মাঠ কর্মী'} {w.assignedWard ? `· ওয়ার্ড ${w.assignedWard}` : ''} {w.assignedCenter ? `· ${w.assignedCenter}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleToggleWorker(w)}
                  className={`rounded-full px-4 py-2 text-xs font-bold cursor-pointer ${
                    w.status === 'approved'
                      ? 'bg-[#F2A900]/20 text-[#8C6200]'
                      : 'bg-[#006A4E] text-white'
                  }`}
                >
                  {w.status === 'approved' ? 'সাময়িক বন্ধ করুন' : 'পুনরায় চালু করুন'}
                </button>
              </div>
            ))}
            {workers.length === 0 && (
              <p className="text-center py-6 text-sm text-[#555555]">এখনো কোনো মাঠ কর্মী যুক্ত করা হয়নি।</p>
            )}
          </div>
        </div>
      )}

      {/* VIDEOS & ORDERS TAB (Candidate Admin orders video, toggles delivered videos ON/OFF for workers; NO direct upload) */}
      {tab === 'videos' && (
        <div className="space-y-6">
          {/* Delivered Videos Panel */}
          <div className="rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-5 space-y-4">
            <div className="space-y-1">
              <h3 className="text-lg font-extrabold text-[#006A4E] dark:text-[#19C37D] flex items-center gap-2">
                <Video className="w-5 h-5" /> ভিডিও প্যানেল — ডেলিভারি পাওয়া প্রচার ভিডিও
              </h3>
              <p className="text-xs text-[#555555] dark:text-[#B6C7BE]">
                সুপার অ্যাডমিন তৈরি করে এখানে পাঠাবেন। প্রতিটি ভিডিওর পাশে থাকা সুইচ দিয়ে আপনার মাঠ কর্মীদের জন্য <strong>চালু/বন্ধ</strong> করুন।
              </p>
            </div>
            {deliveredVideos.length === 0 ? (
              <p className="text-sm text-[#555555] dark:text-[#B6C7BE] py-4 text-center">
                এখনো কোনো তৈরি ভিডিও ডেলিভারি হয়নি। নিচের ফর্ম থেকে নতুন ভিডিও অর্ডার করুন।
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {deliveredVideos.map((cv) => (
                  <div key={cv.id} className="rounded-2xl bg-[#FFF8EC] dark:bg-[#0B1F17] border border-[#DCE6DE] dark:border-[#214738] p-4 space-y-3">
                    {cv.thumbnailUrl && (
                      <img src={cv.thumbnailUrl} alt={cv.title} className="w-full h-36 object-cover rounded-xl" />
                    )}
                    <div>
                      <p className="font-extrabold text-base">{cv.title}</p>
                      {cv.description && <p className="text-xs text-[#555555] dark:text-[#B6C7BE] mt-1">{cv.description}</p>}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#DCE6DE] dark:border-[#214738]">
                      <button
                        type="button"
                        onClick={() => handleToggleVideoVisibility(cv)}
                        className={`rounded-full px-3.5 py-2 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                          cv.visibleToWorkers
                            ? 'bg-[#006A4E] text-white'
                            : 'bg-black/10 dark:bg-white/10 text-[#333333] dark:text-white'
                        }`}
                      >
                        {cv.visibleToWorkers ? <ToggleRight className="w-4 h-4" /> : <ToggleLeft className="w-4 h-4" />}
                        {cv.visibleToWorkers ? 'কর্মীদের জন্য চালু (ON)' : 'কর্মীদের জন্য বন্ধ (OFF)'}
                      </button>
                      <div className="flex gap-2">
                        <a
                          href={cv.videoUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="rounded-full bg-[#E6F4EA] dark:bg-[#16372A] text-[#006A4E] dark:text-[#19C37D] text-xs font-bold px-3 py-2 inline-flex items-center gap-1"
                        >
                          <ExternalLink className="w-3.5 h-3.5" /> দেখুন
                        </a>
                        <button
                          type="button"
                          onClick={() => handleCopyText(cv.videoUrl, 'ভিডিও লিংক কপি হয়েছে।')}
                          className="rounded-full border border-[#006A4E] text-[#006A4E] dark:text-[#19C37D] text-xs font-bold px-3 py-2 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" /> কপি
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Place New Video Order */}
          <form onSubmit={handleSubmitVideoOrder} className="rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-5 space-y-4">
            <div className="space-y-1">
              <h3 className="text-lg font-extrabold text-[#006A4E] dark:text-[#19C37D]">
                নতুন প্রচার ভিডিও অর্ডার করুন
              </h3>
              <p className="text-xs text-[#555555] dark:text-[#B6C7BE]">
                সরাসরি ভিডিও আপলোডের বদলে এখানে আপনার প্রয়োজন জানিয়ে অর্ডার করুন — সুপার অ্যাডমিন ভিডিও তৈরি করে আপনার ভিডিও প্যানেলে পাঠাবেন।
              </p>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-bold">ভিডিওর সংখ্যা নির্বাচন করুন</p>
              <div className="flex flex-wrap gap-2">
                {(['1', '3', '5', '10', 'custom'] as const).map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => setVoQtyChoice(q)}
                    className={`rounded-full px-4 py-2 text-xs font-bold cursor-pointer border ${
                      voQtyChoice === q
                        ? 'bg-[#006A4E] border-[#006A4E] text-white'
                        : 'bg-[#FFF8EC] dark:bg-[#0B1F17] border-[#DCE6DE] dark:border-[#214738]'
                    }`}
                  >
                    {q === 'custom' ? 'কাস্টম' : `${toBengaliDigits(q)}টি ভিডিও`}
                  </button>
                ))}
              </div>
              {voQtyChoice === 'custom' && (
                <input
                  value={voCustomQty}
                  onChange={(e) => setVoCustomQty(e.target.value)}
                  placeholder="কতটি ভিডিও চান লিখুন (যেমন: ১৫টি)"
                  className={inputCls}
                />
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <select value={voType} onChange={(e) => setVoType(e.target.value)} className={inputCls}>
                <option>পরিচিতি ও প্রতিশ্রুতি ভিডিও</option>
                <option>মার্কা/প্রতীক প্রচার ভিডিও</option>
                <option>উন্নয়নমূলক ও সমস্যা সমাধান ভিডিও</option>
                <option>ভোট চাওয়ার শেষ মুহূর্তের ভিডিও</option>
                <option>ফেসবুক/হোয়াটসঅ্যাপ রিলস (ছোট ভিডিও)</option>
              </select>
              <input
                value={voSymbolInfo}
                onChange={(e) => setVoSymbolInfo(e.target.value)}
                placeholder="প্রার্থীর মার্কা ও ছবির তথ্য"
                className={inputCls}
              />
              <input
                value={voSlogan}
                onChange={(e) => setVoSlogan(e.target.value)}
                placeholder="পছন্দের স্লোগান (ঐচ্ছিক)"
                className={`${inputCls} sm:col-span-2`}
              />
              <textarea
                rows={3}
                value={voScript}
                onChange={(e) => setVoScript(e.target.value)}
                placeholder="স্ক্রিপ্ট, এলাকার সমস্যা, প্রতিশ্রুতি বা বিশেষ নির্দেশনা লিখুন..."
                className={`${inputCls} sm:col-span-2`}
              />
            </div>

            <button
              type="submit"
              disabled={voSubmitting}
              className="rounded-full bg-[#006A4E] text-white font-extrabold px-6 py-3 min-h-[46px] cursor-pointer disabled:opacity-60"
            >
              {voSubmitting ? 'অর্ডার পাঠানো হচ্ছে...' : 'ভিডিও অর্ডার পাঠান'}
            </button>
          </form>

          {/* My Video Orders Status */}
          <div className="space-y-2.5">
            <h3 className="text-lg font-extrabold">আমার ভিডিও অর্ডারের অবস্থা ({toBengaliDigits(orders.length)})</h3>
            {orders.map((o) => (
              <div key={o.id} className="rounded-2xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-4 flex flex-wrap justify-between gap-2">
                <div>
                  <p className="font-extrabold text-base">{o.videoType || o.candidateName} ({o.quantity})</p>
                  <p className="text-xs text-[#555555] dark:text-[#B6C7BE]">{o.union} · মার্কা: {o.symbolName || '—'}</p>
                </div>
                <span className="rounded-full bg-[#E6F4EA] dark:bg-[#16372A] px-3 py-1 text-xs font-bold text-[#006A4E] dark:text-[#19C37D] h-fit">
                  {getOrderStatusLabelBn(o.status)}
                </span>
              </div>
            ))}
            {orders.length === 0 && <p className="text-sm text-[#555555]">এখনো কোনো ভিডিও অর্ডার নেই।</p>}
          </div>
        </div>
      )}

      {/* POSTER ORDERS TAB */}
      {tab === 'posters' && (
        <div className="space-y-6">
          <form onSubmit={handleSubmitPosterOrder} className="rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-5 space-y-4">
            <h3 className="text-lg font-extrabold text-[#006A4E] dark:text-[#19C37D] flex items-center gap-2">
              <Image className="w-5 h-5" /> পোস্টার ডিজাইন অর্ডার করুন
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                required
                value={poQty}
                onChange={(e) => setPoQty(e.target.value)}
                placeholder="পরিমাণ (যেমন: ১০০০ কপি / ২টি ডিজাইন)"
                className={inputCls}
              />
              <select value={poSize} onChange={(e) => setPoSize(e.target.value)} className={inputCls}>
                <option>A3 সাদাকালো পোস্টার</option>
                <option>রঙিন ডিজিটাল পোস্টার (Facebook/WhatsApp)</option>
                <option>লিফলেট / হ্যান্ডবিল (A4 / A5)</option>
                <option>ব্যানার / ফেস্টুন ডিজাইন</option>
                <option>কাস্টম সাইজ</option>
              </select>
              <textarea
                rows={3}
                value={poNotes}
                onChange={(e) => setPoNotes(e.target.value)}
                placeholder="প্রার্থীর নাম, পদ, মার্কা, ওয়ার্ড, স্লোগান ও ছাপাখানার তথ্য লিখুন..."
                className={`${inputCls} sm:col-span-2`}
              />
            </div>
            <button
              type="submit"
              disabled={poSubmitting}
              className="rounded-full bg-[#006A4E] text-white font-extrabold px-6 py-3 min-h-[46px] cursor-pointer disabled:opacity-60"
            >
              {poSubmitting ? 'পাঠানো হচ্ছে...' : 'পোস্টার অর্ডার পাঠান'}
            </button>
          </form>

          <div className="space-y-3">
            <h3 className="text-lg font-extrabold">আমার পোস্টার অর্ডার ও ডেলিভারি ({toBengaliDigits(posterOrders.length)})</h3>
            {posterOrders.map((po) => (
              <div key={po.id} className="rounded-2xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-4 space-y-3">
                <div className="flex flex-wrap justify-between gap-2">
                  <div>
                    <p className="font-extrabold text-base">{po.designTitle || po.sizeType} ({po.quantity})</p>
                    {po.notes && <p className="text-xs text-[#555555] dark:text-[#B6C7BE] mt-0.5">{po.notes}</p>}
                  </div>
                  <span className="rounded-full bg-[#E6F4EA] dark:bg-[#16372A] px-3 py-1 text-xs font-bold text-[#006A4E] dark:text-[#19C37D] h-fit">
                    {getOrderStatusLabelBn(po.status)}
                  </span>
                </div>
                {po.finalDesignUrl && (
                  <div className="space-y-3 pt-2 border-t border-[#DCE6DE] dark:border-[#214738]">
                    <img
                      src={po.finalDesignUrl}
                      alt={po.designTitle || 'পোস্টার ডিজাইন'}
                      className="max-h-64 rounded-xl border border-[#DCE6DE] dark:border-[#214738] object-contain"
                    />
                    <div className="flex flex-wrap gap-2">
                      <a
                        href={po.finalDesignUrl}
                        download
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-full bg-[#006A4E] text-white text-xs font-bold px-4 py-2 inline-flex items-center gap-1.5"
                      >
                        <Download className="w-3.5 h-3.5" /> ডাউনলোড
                      </a>
                      <button
                        type="button"
                        onClick={() => window.print()}
                        className="rounded-full bg-[#E6F4EA] dark:bg-[#16372A] text-[#006A4E] dark:text-[#19C37D] text-xs font-bold px-4 py-2 inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" /> প্রিন্ট
                      </button>
                      <a
                        href={`https://wa.me/?text=${encodeURIComponent(`${po.designTitle || 'নির্বাচনী পোস্টার'}: ${po.finalDesignUrl}`)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-full border border-[#006A4E] text-[#006A4E] dark:text-[#19C37D] text-xs font-bold px-4 py-2 inline-flex items-center gap-1.5"
                      >
                        <Share2 className="w-3.5 h-3.5" /> WhatsApp শেয়ার
                      </a>
                      <button
                        type="button"
                        onClick={() => handleCopyText(po.finalDesignUrl || '', 'পোস্টার লিংক কপি হয়েছে।')}
                        className="rounded-full border border-[#DCE6DE] dark:border-[#214738] text-xs font-bold px-4 py-2 inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" /> লিংক কপি
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}
            {posterOrders.length === 0 && <p className="text-sm text-[#555555]">এখনো কোনো পোস্টার অর্ডার করা হয়নি।</p>}
          </div>
        </div>
      )}

      {/* TASKS & WORKER DAILY REPORTS TAB */}
      {tab === 'tasks' && (
        <div className="space-y-6">
          <form onSubmit={handleAddTask} className="rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-5 space-y-3">
            <h3 className="text-lg font-extrabold text-[#006A4E] dark:text-[#19C37D] flex items-center gap-2">
              <ClipboardList className="w-5 h-5" /> মাঠ কর্মীদের দৈনিক কাজ নির্ধারণ করুন
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <select value={tkWorkerUid} onChange={(e) => setTkWorkerUid(e.target.value)} className={inputCls}>
                <option value="">সকল মাঠ কর্মী</option>
                {workers.map((w) => (
                  <option key={w.uid} value={w.uid}>{w.name} ({w.assignedWard ? `ওয়ার্ড ${w.assignedWard}` : w.phone})</option>
                ))}
              </select>
              <input type="date" value={tkDueDate} onChange={(e) => setTkDueDate(e.target.value)} className={inputCls} />
              <input required value={tkTitle} onChange={(e) => setTkTitle(e.target.value)} placeholder="কাজের শিরোনাম (যেমন: ২০টি বাড়িতে ভোটার স্লিপ বিতরণ) *" className={inputCls} />
              <input value={tkArea} onChange={(e) => setTkArea(e.target.value)} placeholder="পাড়া / এলাকা / কেন্দ্র" className={inputCls} />
              <textarea rows={2} value={tkInstructions} onChange={(e) => setTkInstructions(e.target.value)} placeholder="বিস্তারিত নির্দেশনা (ঐচ্ছিক)" className={`${inputCls} sm:col-span-2`} />
            </div>
            <button
              type="submit"
              disabled={tkSaving}
              className="rounded-full bg-[#006A4E] text-white font-bold px-6 py-2.5 min-h-[44px] cursor-pointer disabled:opacity-60"
            >
              {tkSaving ? 'সংরক্ষণ হচ্ছে...' : 'কাজ দিন'}
            </button>
          </form>

          {/* Task list */}
          <div className="space-y-2.5">
            <h3 className="text-lg font-extrabold">নির্ধারিত কাজসমূহ ({toBengaliDigits(tasks.length)})</h3>
            {tasks.map((tk) => (
              <div key={tk.id} className="rounded-2xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-4 flex flex-wrap justify-between gap-2">
                <div>
                  <p className="font-extrabold text-sm">{tk.title}</p>
                  <p className="text-xs text-[#555555] dark:text-[#B6C7BE]">
                    দায়িত্ব: {tk.assignedWorkerName || 'সকল কর্মী'} {tk.area ? `· ${tk.area}` : ''} · তারিখ: {tk.dueDate}
                  </p>
                  {tk.instructions && <p className="text-xs text-[#7A847D] mt-0.5">{tk.instructions}</p>}
                </div>
                <span className={`rounded-full px-3 py-1 text-xs font-bold h-fit inline-flex items-center gap-1 ${tk.status === 'completed' ? 'bg-[#E6F4EA] text-[#006A4E]' : 'bg-[#F2A900]/20 text-[#8C6200]'}`}>
                  {tk.status === 'completed' && <CheckCircle2 className="w-3.5 h-3.5" />}
                  {tk.status === 'completed' ? 'সম্পন্ন' : 'চলমান'}
                </span>
              </div>
            ))}
            {tasks.length === 0 && <p className="text-sm text-[#555555]">এখনো কোনো দৈনিক কাজ দেওয়া হয়নি।</p>}
          </div>

          {/* Field workers' daily reports */}
          <div className="space-y-2.5">
            <h3 className="text-lg font-extrabold">কর্মীদের দৈনিক মাঠ রিপোর্ট ({toBengaliDigits(movements.length)})</h3>
            {movements.map((m) => (
              <div key={m.id} className="rounded-2xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-4 space-y-1.5">
                <div className="flex flex-wrap justify-between gap-2">
                  <p className="font-extrabold text-sm">{m.place} · {m.para}</p>
                  <span className="text-xs text-[#555555] tabular-nums">{m.date}</span>
                </div>
                <p className="text-xs text-[#006A4E] dark:text-[#19C37D] font-bold">
                  {m.workerName ? `কর্মী: ${m.workerName} · ` : ''}
                  বাড়ি পরিদর্শন: {toBengaliDigits(m.housesVisited || 0)} · নতুন সমর্থক: {toBengaliDigits(m.supportersFound || 0)}
                </p>
                {m.metWith && <p className="text-xs text-[#555555] dark:text-[#B6C7BE]">দেখা হয়েছে: {m.metWith}</p>}
                {m.result && <p className="text-xs">মতামত/ফলাফল: {m.result}</p>}
                {m.problems && <p className="text-xs text-[#B71C1C] dark:text-[#FF8A80]">সমস্যা: {m.problems}</p>}
              </div>
            ))}
            {movements.length === 0 && <p className="text-sm text-[#555555]">এখনো কোনো মাঠ রিপোর্ট জমা পড়েনি।</p>}
          </div>
        </div>
      )}

      {/* ELECTION-DAY TURNOUT & LIVE RESULTS TAB */}
      {tab === 'centers' && (
        <div className="space-y-6">
          {/* Live aggregate results bar */}
          <div className="rounded-3xl bg-[#E6F4EA] dark:bg-[#16372A] border border-[#006A4E]/30 p-5 space-y-4">
            <h3 className="text-lg font-extrabold text-[#006A4E] dark:text-[#19C37D]">
              সর্বমোট ভোটকেন্দ্র উপস্থিতি ও লাইভ ফলাফল
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 text-center">
              <div className="rounded-2xl bg-white dark:bg-[#122B21] p-3">
                <p className="text-[11px] text-[#555555] dark:text-[#B6C7BE]">প্রার্থীর মোট ভোট</p>
                <p className="text-2xl font-extrabold text-[#006A4E] dark:text-[#19C37D] tabular-nums">{toBengaliDigits(centerTotals.myVotes)}</p>
              </div>
              <div className="rounded-2xl bg-white dark:bg-[#122B21] p-3">
                <p className="text-[11px] text-[#555555] dark:text-[#B6C7BE]">প্রতিদ্বন্দ্বী</p>
                <p className="text-2xl font-extrabold text-[#D32F2F] dark:text-[#EF5350] tabular-nums">{toBengaliDigits(centerTotals.opponentVotes)}</p>
              </div>
              <div className="rounded-2xl bg-white dark:bg-[#122B21] p-3">
                <p className="text-[11px] text-[#555555] dark:text-[#B6C7BE]">ব্যবধান (Margin)</p>
                <p className={`text-2xl font-extrabold tabular-nums ${centerTotals.margin >= 0 ? 'text-[#006A4E] dark:text-[#19C37D]' : 'text-[#D32F2F] dark:text-[#EF5350]'}`}>
                  {centerTotals.margin >= 0 ? '+' : ''}{toBengaliDigits(centerTotals.margin)}
                </p>
              </div>
              <div className="rounded-2xl bg-white dark:bg-[#122B21] p-3">
                <p className="text-[11px] text-[#555555] dark:text-[#B6C7BE]">মোট উপস্থিতি</p>
                <p className="text-2xl font-extrabold tabular-nums">{toBengaliDigits(centerTotals.turnoutPercent)}%</p>
              </div>
              <div className="rounded-2xl bg-white dark:bg-[#122B21] p-3">
                <p className="text-[11px] text-[#555555] dark:text-[#B6C7BE]">বাকি ভোটার</p>
                <p className="text-2xl font-extrabold tabular-nums">{toBengaliDigits(centerTotals.remainingVoters)}</p>
              </div>
            </div>
          </div>

          {/* Add / Update center report */}
          <form onSubmit={handleSaveCenterReport} className="rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-5 space-y-3">
            <h3 className="text-lg font-extrabold">
              {crEditingId ? 'কেন্দ্রের হিসাব আপডেট করুন' : 'নতুন ভোটকেন্দ্রের উপস্থিতি ও ফলাফল যোগ করুন'}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input required value={crName} onChange={(e) => setCrName(e.target.value)} placeholder="ভোটকেন্দ্রের নাম *" className={inputCls} />
              <input value={crWard} onChange={(e) => setCrWard(e.target.value)} placeholder="ওয়ার্ড" className={inputCls} />
              <input type="number" min={0} value={crTotalVoters} onChange={(e) => setCrTotalVoters(e.target.value)} placeholder="মোট ভোটার" className={`${inputCls} tabular-nums`} />
              <input type="number" min={0} value={crVotesCast} onChange={(e) => setCrVotesCast(e.target.value)} placeholder="মোট প্রদত্ত ভোট" className={`${inputCls} tabular-nums`} />
              <input type="number" min={0} value={crMyVotes} onChange={(e) => setCrMyVotes(e.target.value)} placeholder="আমাদের ভোট" className={`${inputCls} tabular-nums`} />
              <input type="number" min={0} value={crOppVotes} onChange={(e) => setCrOppVotes(e.target.value)} placeholder="প্রতিদ্বন্দ্বীর ভোট" className={`${inputCls} tabular-nums`} />
              <input type="number" min={0} value={crOtherVotes} onChange={(e) => setCrOtherVotes(e.target.value)} placeholder="অন্যান্য ভোট" className={`${inputCls} tabular-nums`} />
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="submit" disabled={crSaving} className="rounded-full bg-[#006A4E] text-white font-bold px-6 py-2.5 min-h-[44px] cursor-pointer disabled:opacity-60">
                {crSaving ? 'সংরক্ষণ হচ্ছে...' : crEditingId ? 'আপডেট সংরক্ষণ' : 'কেন্দ্রের হিসাব সেভ করুন'}
              </button>
              {crEditingId && (
                <button
                  type="button"
                  onClick={() => {
                    setCrEditingId('');
                    setCrName('');
                    setCrTotalVoters('');
                    setCrVotesCast('');
                    setCrMyVotes('');
                    setCrOppVotes('');
                    setCrOtherVotes('');
                  }}
                  className="rounded-full border border-[#DCE6DE] px-5 py-2 text-xs font-bold cursor-pointer"
                >
                  বাতিল
                </button>
              )}
            </div>
          </form>

          {/* Center-wise turnout cards */}
          <div className="space-y-3">
            {centerReports.map((c) => {
              const t = computeCenterTotals([c]);
              return (
                <div key={c.id} className="rounded-2xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="font-extrabold text-base">{c.centerName} {c.ward ? `(ওয়ার্ড ${c.ward})` : ''}</h4>
                      <p className="text-xs text-[#555555] dark:text-[#B6C7BE] tabular-nums">
                        মোট ভোটার: {toBengaliDigits(c.totalVoters)} · প্রদত্ত: {toBengaliDigits(c.votesCast)} ({toBengaliDigits(t.turnoutPercent)}%) · বাকি: {toBengaliDigits(t.remainingVoters)}
                      </p>
                    </div>
                    <button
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
                      className="rounded-full bg-[#E6F4EA] dark:bg-[#16372A] text-[#006A4E] dark:text-[#19C37D] text-xs font-bold px-3.5 py-2 cursor-pointer"
                    >
                      আপডেট করুন
                    </button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center text-xs font-bold">
                    <div className="rounded-xl bg-[#E6F4EA] dark:bg-[#16372A] p-2 text-[#006A4E] dark:text-[#19C37D]">আমার ভোট: {toBengaliDigits(c.myVotes)}</div>
                    <div className="rounded-xl bg-[#D32F2F]/12 p-2 text-[#D32F2F] dark:text-[#EF5350]">প্রতিদ্বন্দ্বী: {toBengaliDigits(c.opponentVotes)}</div>
                    <div className="rounded-xl bg-black/5 dark:bg-white/5 p-2">অন্যান্য: {toBengaliDigits(c.otherVotes || 0)}</div>
                    <div className="rounded-xl bg-[#FFF8EC] dark:bg-[#0B1F17] p-2">ব্যবধান: {t.margin >= 0 ? '+' : ''}{toBengaliDigits(t.margin)}</div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Voter survey center breakdown */}
          {centerSurveyStats.length > 0 && (
            <div className="space-y-2.5 pt-2">
              <h3 className="text-lg font-extrabold">মাঠ জরিপ অনুযায়ী কেন্দ্রভিত্তিক সমর্থন</h3>
              {centerSurveyStats.map((c) => (
                <div key={c.center} className="rounded-2xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <h4 className="font-extrabold text-sm">{c.center}</h4>
                    <span className="text-xs font-bold text-[#006A4E] dark:text-[#19C37D]">
                      মোট: {toBengaliDigits(c.total)} · আমার: {toBengaliDigits(c.minePercent)}%
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center text-xs font-bold">
                    <div className="rounded-xl bg-[#E6F4EA] dark:bg-[#16372A] p-2 text-[#006A4E] dark:text-[#19C37D]">আমার: {toBengaliDigits(c.mine)}</div>
                    <div className="rounded-xl bg-[#F2A900]/15 p-2 text-[#8C6200] dark:text-[#F5B82E]">ভাবছে: {toBengaliDigits(c.thinking)}</div>
                    <div className="rounded-xl bg-[#D32F2F]/12 p-2 text-[#B71C1C] dark:text-[#FF8A80]">প্রতিপক্ষ: {toBengaliDigits(c.opponent)}</div>
                    <div className="rounded-xl bg-black/5 dark:bg-white/5 p-2">কঠিন: {toBengaliDigits(c.hard)}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* BUDGET & EXPENSE TRACKER TAB */}
      {tab === 'budget' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-2xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-4">
              <p className="text-xs text-[#555555] dark:text-[#B6C7BE]">নির্ধারিত মোট বাজেট</p>
              <p className="text-2xl font-extrabold tabular-nums mt-1">৳ {toBengaliDigits(budgetSummary.budgetLimit)}</p>
            </div>
            <div className="rounded-2xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-4">
              <p className="text-xs text-[#555555] dark:text-[#B6C7BE]">মোট ব্যয়</p>
              <p className="text-2xl font-extrabold tabular-nums text-[#D32F2F] dark:text-[#EF5350] mt-1">৳ {toBengaliDigits(budgetSummary.totalExpense)}</p>
            </div>
            <div className="rounded-2xl bg-[#E6F4EA] dark:bg-[#16372A] border border-[#006A4E]/30 p-4">
              <p className="text-xs text-[#006A4E] dark:text-[#19C37D] font-bold">অবশিষ্ট ব্যালেন্স</p>
              <p className={`text-2xl font-extrabold tabular-nums mt-1 ${budgetSummary.balance < 0 ? 'text-[#D32F2F]' : 'text-[#006A4E] dark:text-[#19C37D]'}`}>
                ৳ {toBengaliDigits(budgetSummary.balance)}
              </p>
            </div>
          </div>

          <div className="rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-5 space-y-3">
            <h3 className="font-extrabold text-base">মোট বাজেট সীমা নির্ধারণ</h3>
            <div className="flex flex-wrap gap-2">
              <input
                type="number"
                min={0}
                value={budgetLimitInput}
                onChange={(e) => setBudgetLimitInput(e.target.value)}
                placeholder="মোট বাজেট (টাকায়)"
                className={`${inputCls} max-w-xs tabular-nums`}
              />
              <button
                type="button"
                onClick={handleSaveBudgetLimit}
                className="rounded-full bg-[#006A4E] text-white font-bold px-5 py-2.5 min-h-[44px] cursor-pointer"
              >
                বাজেট সেভ করুন
              </button>
            </div>
          </div>

          <form onSubmit={handleAddExpense} className="rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-5 space-y-3">
            <h3 className="text-lg font-extrabold text-[#006A4E] dark:text-[#19C37D] flex items-center gap-2">
              <Wallet className="w-5 h-5" /> নতুন খরচ যোগ করুন
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <select value={expCategory} onChange={(e) => setExpCategory(e.target.value)} className={inputCls}>
                <option>পোস্টার ও লিফলেট</option>
                <option>ভিডিও ও প্রচার গান</option>
                <option>মাইকিং ও প্রচারণা</option>
                <option>বৈঠক ও আপ্যায়ন</option>
                <option>কর্মী ও যাতায়াত</option>
                <option>অন্যান্য</option>
              </select>
              <input required type="number" min={1} value={expAmount} onChange={(e) => setExpAmount(e.target.value)} placeholder="টাকার পরিমাণ *" className={`${inputCls} tabular-nums`} />
              <input required value={expTitle} onChange={(e) => setExpTitle(e.target.value)} placeholder="খরচের বিবরণ *" className={inputCls} />
              <input type="date" value={expDate} onChange={(e) => setExpDate(e.target.value)} className={inputCls} />
              <input value={expPaidBy} onChange={(e) => setExpPaidBy(e.target.value)} placeholder="কে পরিশোধ করেছেন" className={inputCls} />
              <input value={expNote} onChange={(e) => setExpNote(e.target.value)} placeholder="অতিরিক্ত নোট (ঐচ্ছিক)" className={inputCls} />
            </div>
            <button type="submit" disabled={expSaving} className="rounded-full bg-[#006A4E] text-white font-bold px-6 py-2.5 min-h-[44px] cursor-pointer disabled:opacity-60">
              {expSaving ? 'সংরক্ষণ হচ্ছে...' : 'খরচ যোগ করুন'}
            </button>
          </form>

          {budgetSummary.byCategory.length > 0 && (
            <div className="rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-5 space-y-2.5">
              <h3 className="font-extrabold text-base">খাতভিত্তিক খরচের সারসংক্ষেপ</h3>
              <div className="space-y-2">
                {budgetSummary.byCategory.map((b) => (
                  <div key={b.category} className="flex items-center justify-between text-sm bg-[#FFF8EC] dark:bg-[#0B1F17] px-3.5 py-2.5 rounded-xl">
                    <span className="font-bold">{b.category}</span>
                    <span className="font-extrabold tabular-nums text-[#006A4E] dark:text-[#19C37D]">৳ {toBengaliDigits(b.amount)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-2">
            <h3 className="font-extrabold text-base">সাম্প্রতিক খরচ ({toBengaliDigits(expenses.length)})</h3>
            {expenses.map((ex) => (
              <div key={ex.id} className="rounded-2xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-3.5 flex flex-wrap justify-between gap-2 text-sm">
                <div>
                  <p className="font-bold">{ex.title}</p>
                  <p className="text-xs text-[#555555] dark:text-[#B6C7BE]">
                    {ex.subtitle || 'অন্যান্য'} {ex.date ? `· ${ex.date}` : ''} {ex.para ? `· পরিশোধ: ${ex.para}` : ''}
                  </p>
                </div>
                <span className="font-extrabold tabular-nums text-[#D32F2F] dark:text-[#EF5350]">
                  ৳ {toBengaliDigits(Number(ex.amount) || 0)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* PAYMENTS TAB (Read-only for Candidate Admin) */}
      {tab === 'payments' && (
        <div className="space-y-5">
          <div className="rounded-2xl bg-[#E6F4EA] dark:bg-[#16372A] px-4 py-3 text-xs text-[#1A1A1A] dark:text-[#E7F0EA]">
            <strong>পেমেন্ট হিসাব (শুধু দেখার জন্য):</strong> আপনার ভিডিও/পোস্টার অর্ডারের বিল, পরিশোধ ও বকেয়া হিসাব সুপার অ্যাডমিন আপডেট করেন। কোনো তথ্য সংশোধন বা পেমেন্টের জন্য কল/WhatsApp করুন: {BRAND_INFO.phonePrimary}।
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-2xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-4">
              <p className="text-xs text-[#555555] dark:text-[#B6C7BE]">মোট বিল</p>
              <p className="text-2xl font-extrabold tabular-nums mt-1">৳ {toBengaliDigits(paymentSummary.totalAmount)}</p>
            </div>
            <div className="rounded-2xl bg-[#E6F4EA] dark:bg-[#16372A] border border-[#006A4E]/30 p-4">
              <p className="text-xs text-[#006A4E] dark:text-[#19C37D] font-bold">মোট পরিশোধিত</p>
              <p className="text-2xl font-extrabold tabular-nums text-[#006A4E] dark:text-[#19C37D] mt-1">৳ {toBengaliDigits(paymentSummary.totalPaid)}</p>
            </div>
            <div className="rounded-2xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-4">
              <p className="text-xs text-[#555555] dark:text-[#B6C7BE]">মোট বাকি</p>
              <p className={`text-2xl font-extrabold tabular-nums mt-1 ${paymentSummary.totalDue > 0 ? 'text-[#D32F2F] dark:text-[#EF5350]' : 'text-[#006A4E] dark:text-[#19C37D]'}`}>
                ৳ {toBengaliDigits(paymentSummary.totalDue)}
              </p>
            </div>
          </div>

          <div className="space-y-3">
            {payments.map((pay) => (
              <div key={pay.id} className="rounded-2xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-4 space-y-2">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-extrabold text-base">{pay.title}</p>
                    <p className="text-xs text-[#555555] dark:text-[#B6C7BE] tabular-nums">
                      {getPaymentOrderTypeLabelBn(pay.orderType)} · তারিখ: {pay.paymentDate} · মাধ্যম: {pay.paymentMethod}
                    </p>
                    {pay.note && <p className="text-xs text-[#7A847D] mt-1">{pay.note}</p>}
                  </div>
                  <div className="text-right text-xs font-bold tabular-nums space-y-0.5">
                    <p>মোট: ৳ {toBengaliDigits(pay.totalAmount)}</p>
                    <p className="text-[#006A4E] dark:text-[#19C37D]">পরিশোধ: ৳ {toBengaliDigits(pay.paidAmount)}</p>
                    <p className={pay.dueAmount > 0 ? 'text-[#D32F2F] dark:text-[#EF5350]' : 'text-[#555555]'}>
                      বাকি: ৳ {toBengaliDigits(pay.dueAmount)}
                    </p>
                  </div>
                </div>
              </div>
            ))}
            {payments.length === 0 && (
              <p className="text-center py-6 text-sm text-[#555555]">এখনো কোনো পেমেন্ট এন্ট্রি যুক্ত হয়নি।</p>
            )}
          </div>
        </div>
      )}

      {/* OWN WORKERS LIVE LOCATIONS TAB (Duty-hours only, strictly isolated) */}
      {tab === 'locations' && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-[#E6F4EA] dark:bg-[#16372A] px-4 py-3 text-xs text-[#1A1A1A] dark:text-[#E7F0EA]">
            <strong>গোপনীয়তা ও নিরাপত্তা:</strong> প্রার্থী (অ্যাডমিন)-এর লোকেশন কখনো সংগ্রহ করা হয় না। এখানে কেবল <strong>আপনার নিজস্ব মাঠ কর্মী</strong> যারা স্পষ্ট সম্মতি দিয়ে <strong>ডিউটি চালু</strong> করেছেন তাদের অবস্থান দেখা যায়। অন্য কোনো প্রার্থীর কর্মী এখানে দেখা যায় না।
          </div>
          <div className="rounded-3xl overflow-hidden border border-[#DCE6DE] dark:border-[#214738] bg-white">
            <div ref={mapElRef} className="w-full h-[340px]" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {workerLocations.map((loc) => {
              const isLive = Boolean(loc.onDuty && loc.sharing);
              return (
                <button
                  key={loc.uid}
                  type="button"
                  onClick={() => setSelectedLoc(loc)}
                  className={`rounded-2xl bg-white dark:bg-[#122B21] border p-4 text-left cursor-pointer transition ${
                    selectedLoc?.uid === loc.uid
                      ? 'border-[#006A4E] ring-2 ring-[#006A4E]/30'
                      : 'border-[#DCE6DE] dark:border-[#214738] hover:border-[#006A4E]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-extrabold text-base">{loc.name}</p>
                    <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${isLive ? 'bg-[#E6F4EA] text-[#006A4E]' : 'bg-black/8 dark:bg-white/10 text-[#555555] dark:text-[#B6C7BE]'}`}>
                      {isLive ? 'ডিউটি চালু (লাইভ)' : 'ডিউটি বন্ধ'}
                    </span>
                  </div>
                  <p className="text-xs text-[#555555] dark:text-[#B6C7BE] mt-1">
                    শেষ আপডেট: {formatMinutesAgoBn(loc.updatedAt)} · {loc.area || loc.placeLabel || 'এলাকা উল্লেখ নেই'}
                  </p>
                </button>
              );
            })}
            {workerLocations.length === 0 && (
              <p className="sm:col-span-2 text-center py-6 text-sm text-[#555555]">
                এখনো আপনার কোনো মাঠ কর্মী ডিউটি চালু করে লোকেশন শেয়ার করেননি।
              </p>
            )}
          </div>
        </div>
      )}

      {/* BACKUP & EXPORT TAB (Tenant-isolated JSON/CSV + safe append-only restore) */}
      {tab === 'backup' && (
        <div className="space-y-5">
          <div className="rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-5 space-y-4">
            <div className="space-y-1">
              <h3 className="text-lg font-extrabold text-[#006A4E] dark:text-[#19C37D] flex items-center gap-2">
                <Database className="w-5 h-5" /> আমার সব তথ্যের ব্যাকআপ ডাউনলোড করুন
              </h3>
              <p className="text-xs text-[#555555] dark:text-[#B6C7BE]">
                শুধু আপনার নিজস্ব ভোটার, খরচ, প্রতিশ্রুতি, মাঠ রিপোর্ট, কেন্দ্র ফলাফল ও পেমেন্ট হিসাব ডাউনলোড হবে। Excel-এ বাংলা সঠিকভাবে দেখার জন্য UTF-8 BOM যুক্ত CSV তৈরি হয়।
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleExportFullJson}
                className="rounded-full bg-[#006A4E] text-white font-bold px-5 py-2.5 min-h-[44px] text-sm inline-flex items-center gap-2 cursor-pointer"
              >
                <Download className="w-4 h-4" /> সম্পূর্ণ ব্যাকআপ (JSON)
              </button>
              {[
                { key: 'voters' as const, label: `ভোটার CSV (${toBengaliDigits(voters.length)})` },
                { key: 'expenses' as const, label: `খরচ CSV (${toBengaliDigits(expenses.length)})` },
                { key: 'promises' as const, label: `প্রতিশ্রুতি CSV (${toBengaliDigits(promises.length)})` },
                { key: 'centers' as const, label: `কেন্দ্র ফলাফল CSV (${toBengaliDigits(centerReports.length)})` },
                { key: 'movements' as const, label: `মাঠ রিপোর্ট CSV (${toBengaliDigits(movements.length)})` },
                { key: 'payments' as const, label: `পেমেন্ট CSV (${toBengaliDigits(payments.length)})` },
              ].map((b) => (
                <button
                  key={b.key}
                  type="button"
                  onClick={() => handleExportCsv(b.key)}
                  className="rounded-full bg-[#E6F4EA] dark:bg-[#16372A] text-[#006A4E] dark:text-[#19C37D] font-bold px-4 py-2.5 min-h-[44px] text-xs inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" /> {b.label}
                </button>
              ))}
            </div>
          </div>

          {/* Safe Append-Only JSON Import / Restore */}
          <div className="rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-5 space-y-4">
            <div className="space-y-1">
              <h3 className="text-lg font-extrabold flex items-center gap-2">
                <Upload className="w-5 h-5 text-[#006A4E] dark:text-[#19C37D]" /> ব্যাকআপ রিস্টোর (JSON আমদানি)
              </h3>
              <p className="text-xs text-[#555555] dark:text-[#B6C7BE]">
                আগে ডাউনলোড করা আপনার নিজস্ব JSON ব্যাকআপ ফাইল নির্বাচন করুন। রিস্টোর করলে কোনো পুরোনো তথ্য মুছে যাবে না — কেবল আপনার অ্যাকাউন্টে নতুন করে যুক্ত হবে। অন্য প্রার্থীর ফাইল নিরাপত্তা কারণে ব্লক করা হবে।
              </p>
            </div>
            <label className="inline-flex items-center gap-2 rounded-full border border-[#006A4E] text-[#006A4E] dark:text-[#19C37D] font-bold px-5 py-2.5 min-h-[44px] text-sm cursor-pointer">
              <Upload className="w-4 h-4" /> JSON ব্যাকআপ ফাইল নির্বাচন করুন
              <input type="file" accept=".json,application/json" onChange={handleSelectRestoreFile} className="hidden" />
            </label>
            {restoreErr && (
              <p className="rounded-xl bg-[#D32F2F]/10 px-3.5 py-2.5 text-sm font-bold text-[#B71C1C] dark:text-[#FF8A80]">
                {restoreErr}
              </p>
            )}
            {restorePreview && restorePreview.ok && (
              <div className="rounded-2xl bg-[#FFF8EC] dark:bg-[#0B1F17] border border-[#DCE6DE] dark:border-[#214738] p-4 space-y-3">
                <p className="text-sm font-extrabold">রিস্টোর প্রিভিউ (আপনার অ্যাকাউন্টে যুক্ত হবে):</p>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center text-xs font-bold">
                  <div className="rounded-xl bg-white dark:bg-[#122B21] p-2">ভোটার: {toBengaliDigits(restorePreview.counts.voters)}</div>
                  <div className="rounded-xl bg-white dark:bg-[#122B21] p-2">প্রতিশ্রুতি: {toBengaliDigits(restorePreview.counts.promises)}</div>
                  <div className="rounded-xl bg-white dark:bg-[#122B21] p-2">খাতা/খরচ: {toBengaliDigits(restorePreview.counts.ledgers)}</div>
                  <div className="rounded-xl bg-white dark:bg-[#122B21] p-2">মাঠ রিপোর্ট: {toBengaliDigits(restorePreview.counts.movements)}</div>
                  <div className="rounded-xl bg-white dark:bg-[#122B21] p-2">কেন্দ্র: {toBengaliDigits(restorePreview.counts.centerReports)}</div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={restoreBusy}
                    onClick={handleConfirmRestore}
                    className="rounded-full bg-[#006A4E] text-white font-bold px-5 py-2.5 min-h-[42px] text-xs cursor-pointer disabled:opacity-60"
                  >
                    {restoreBusy ? 'রিস্টোর হচ্ছে...' : 'নিশ্চিত করে রিস্টোর করুন'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setRestorePreview(null)}
                    className="rounded-full border border-[#DCE6DE] px-4 py-2 text-xs font-bold cursor-pointer"
                  >
                    বাতিল
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* NOTICE BOARD TAB (Global from Super Admin + Pending Post Approvals + Publish to own Workers) */}
      {tab === 'notices' && (
        <div className="space-y-6">
          {/* Quick Post Approval section for own candidate posts */}
          {pendingPosts.length > 0 && (
            <div className="rounded-3xl bg-white dark:bg-[#122B21] border border-[#006A4E]/40 p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-lg font-extrabold flex items-center gap-2 text-[#006A4E] dark:text-[#19C37D]">
                  <CalendarClock className="w-5 h-5" /> অনুমোদনের অপেক্ষায় থাকা পোস্ট ({toBengaliDigits(pendingPosts.length)})
                </h3>
                <button
                  type="button"
                  onClick={() => onNavigate('posts')}
                  className="text-xs font-bold underline text-[#006A4E] dark:text-[#19C37D] cursor-pointer"
                >
                  সব পোস্ট শিডিউল খুলুন
                </button>
              </div>
              {pendingPosts.map((ps) => (
                <div key={ps.id} className="rounded-2xl bg-[#FFF8EC] dark:bg-[#0B1F17] p-3.5 space-y-2">
                  <div className="flex flex-wrap justify-between gap-1 text-xs font-bold">
                    <span>{ps.platform} · {ps.scheduledFor.replace('T', ' ')}</span>
                    <span className="text-[#9A6B00]">{ps.status === 'draft' ? 'খসড়া' : 'অনুমোদনের অপেক্ষায়'}</span>
                  </div>
                  <p className="text-sm whitespace-pre-wrap">{ps.content}</p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleCandidatePostStatus(ps.id, 'approved')}
                      className="rounded-full bg-[#006A4E] text-white text-xs font-bold px-3.5 py-1.5 cursor-pointer"
                    >
                      অনুমোদন দিন
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCandidatePostStatus(ps.id, 'cancelled')}
                      className="rounded-full bg-[#D32F2F]/15 text-[#D32F2F] text-xs font-bold px-3.5 py-1.5 cursor-pointer"
                    >
                      বাতিল
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Global notices from Super Admin */}
          <div className="space-y-2.5">
            <h3 className="text-lg font-extrabold flex items-center gap-2">
              <Megaphone className="w-5 h-5 text-[#D32F2F]" /> সুপার অ্যাডমিনের গ্লোবাল নোটিশ
            </h3>
            {globalNotices.map((nt) => (
              <div key={nt.id} className="rounded-2xl bg-[#FFF8EC] dark:bg-[#0B1F17] border border-[#F2A900]/40 p-4 space-y-1">
                <p className="font-extrabold text-base">{nt.title}</p>
                <p className="text-sm whitespace-pre-wrap">{nt.body}</p>
                <p className="text-[11px] text-[#7A847D]">{nt.authorName}</p>
              </div>
            ))}
            {globalNotices.length === 0 && (
              <p className="text-sm text-[#555555]">বর্তমানে কোনো গ্লোবাল নোটিশ নেই।</p>
            )}
          </div>

          {/* Post notice strictly to own field workers */}
          <form onSubmit={handlePostCandidateNotice} className="rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-5 space-y-3">
            <h3 className="text-lg font-extrabold text-[#006A4E] dark:text-[#19C37D]">
              আপনার মাঠ কর্মীদের জন্য নোটিশ প্রকাশ করুন
            </h3>
            <input required value={ntTitle} onChange={(e) => setNtTitle(e.target.value)} placeholder="নোটিশের শিরোনাম *" className={inputCls} />
            <textarea required rows={3} value={ntBody} onChange={(e) => setNtBody(e.target.value)} placeholder="সকল কর্মীর জন্য বার্তা লিখুন..." className={inputCls} />
            <button type="submit" disabled={ntSaving} className="rounded-full bg-[#006A4E] text-white font-bold px-6 py-2.5 min-h-[44px] cursor-pointer disabled:opacity-60">
              {ntSaving ? 'প্রকাশ হচ্ছে...' : 'কর্মীদের নোটিশ প্রকাশ করুন'}
            </button>
          </form>

          <div className="space-y-2.5">
            <h3 className="font-extrabold text-base">আমার প্রকাশিত নোটিশ ({toBengaliDigits(candidateNotices.length)})</h3>
            {candidateNotices.map((nt) => (
              <div key={nt.id} className="rounded-2xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-4 space-y-1">
                <p className="font-extrabold text-sm">{nt.title}</p>
                <p className="text-xs text-[#333333] dark:text-[#D3DFD8] whitespace-pre-wrap">{nt.body}</p>
              </div>
            ))}
          </div>
        </div>
      )}
      {/* DEVICE APPROVALS TAB */}
      {tab === 'devices' && <DeviceApprovalsPanel profile={profile} />}

      {/* POSTER STUDIO TAB */}
      {tab === 'studio' && <PosterStudio profile={profile} />}

      {/* WORKER LIVE CAMERA TAB */}
      {tab === 'live_camera' && (
        <WorkerLiveMonitor
          profile={profile}
          workers={workers}
          fallbackLocations={workerLocations}
          title="কর্মী লাইভ ক্যামেরা"
          titleEn="Worker Live Camera"
        />
      )}

      {/* LIVE SAFETY TAB */}
      {tab === 'safety' && (
        <WorkerLiveMonitor
          profile={profile}
          workers={workers}
          fallbackLocations={workerLocations}
          title="নিরাপত্তা ও লাইভ"
          titleEn="Safety & Live"
        />
      )}
          </TabPanel>
        </div>
      </div>
    </div>
  );
}
