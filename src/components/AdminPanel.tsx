import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Crown,
  Users,
  Video,
  CheckCircle2,
  MapPin,
  Search,
  Trash2,
  RefreshCw,
  Bell,
  LayoutDashboard,
  XCircle,
  UserCheck,
  ShieldCheck,
  Image,
  Megaphone,
  Upload,
  CreditCard,
  Database,
  Download,
} from 'lucide-react';
import {
  FEATURE_LIST,
  type ActivityLogRecord,
  type AppUserProfile,
  type CandidateVideoRecord,
  type FeatureKey,
  type NoticeRecord,
  type OrderStatus,
  type PaymentMethod,
  type PaymentOrderType,
  type PaymentRecord,
  type PosterOrderRecord,
  type PosterOrderStatus,
  type RegistrationRequestRecord,
  type SampleVideoItem,
  type ScheduledPostRecord,
  type VideoOrder,
  type WorkerLocationRecord,
} from '../types/app';
import {
  addLedgerEntry,
  addMovement,
  addPromise,
  addVoter,
  adminDeleteDoc,
  adminFetchActivityLogs,
  adminFetchAllOrders,
  adminFetchAllPosts,
  adminFetchAllUsers,
  adminFetchWorkerLocations,
  adminUpdateOrderStatus,
  adminUpdateUser,
  fetchGlobalNotices,
  postNotice,
  saveSampleVideoAdmin,
  superAdminApproveCandidateRequest,
  superAdminFetchAllCandidateVideos,
  superAdminFetchAllPayments,
  superAdminFetchAllPosterOrders,
  superAdminFetchBackupSnapshot,
  superAdminFetchRegistrationRequests,
  superAdminRejectCandidateRequest,
  superAdminUpdatePosterOrder,
  superAdminUploadCandidateVideo,
  superAdminUpsertPayment,
  updateScheduledPostStatus,
  upsertCenterReport,
} from '../lib/db';
import {
  ALL_PERMISSIONS,
  EMPTY_PERMISSIONS,
  computePaymentSummary,
  getEffectiveRole,
  getRoleLabelBn,
  getStatusLabelBn,
  isMasterAdminEmail,
  toBengaliDigits,
} from '../utils/electionMath';
import {
  buildBackupPayload,
  downloadTextFile,
  toCsvString,
  validateBackupRestorePayload,
  type ValidatedRestoreResult,
} from '../utils/backupHelpers';

type AdminTab =
  | 'overview'
  | 'requests'
  | 'users'
  | 'orders'
  | 'posters'
  | 'payments'
  | 'backup'
  | 'notices'
  | 'posts'
  | 'locations'
  | 'samples'
  | 'logs';

const inputCls =
  'w-full min-h-[42px] rounded-xl border border-[#DCE6DE] dark:border-[#214738] bg-[#FFFDF8] dark:bg-[#0B1F17] px-3 py-1.5 text-sm text-[#1A1A1A] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#006A4E]';

function formatMinutesAgo(ts: unknown): string {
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

export function AdminPanel({
  currentUser,
  samples,
  onSamplesChanged,
}: {
  currentUser: AppUserProfile;
  samples: SampleVideoItem[];
  onSamplesChanged: () => void;
}) {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [users, setUsers] = useState<AppUserProfile[]>([]);
  const [requests, setRequests] = useState<RegistrationRequestRecord[]>([]);
  const [orders, setOrders] = useState<VideoOrder[]>([]);
  const [candidateVideos, setCandidateVideos] = useState<CandidateVideoRecord[]>([]);
  const [posterOrders, setPosterOrders] = useState<PosterOrderRecord[]>([]);
  const [globalNotices, setGlobalNotices] = useState<NoticeRecord[]>([]);
  const [posts, setPosts] = useState<ScheduledPostRecord[]>([]);
  const [locations, setLocations] = useState<WorkerLocationRecord[]>([]);
  const [logs, setLogs] = useState<ActivityLogRecord[]>([]);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | 'admin' | 'worker' | 'pending'>('all');
  const [requestFilter, setRequestFilter] = useState<'pending' | 'all'>('pending');
  const [rejectNotes, setRejectNotes] = useState<Record<string, string>>({});
  const [selectedWorker, setSelectedWorker] = useState<WorkerLocationRecord | null>(null);
  const [editingSample, setEditingSample] = useState<SampleVideoItem | null>(null);
  const [busyMsg, setBusyMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);

  // Delivered candidate video form
  const [cvEditingId, setCvEditingId] = useState<string>('');
  const [cvCandidateId, setCvCandidateId] = useState<string>('');
  const [cvOrderId, setCvOrderId] = useState<string>('');
  const [cvTitle, setCvTitle] = useState<string>('');
  const [cvUrl, setCvUrl] = useState<string>('');
  const [cvThumb, setCvThumb] = useState<string>('');
  const [cvDesc, setCvDesc] = useState<string>('');
  const [cvSaving, setCvSaving] = useState(false);

  // Poster order delivery inline drafts
  const [posterDrafts, setPosterDrafts] = useState<Record<string, { title: string; url: string }>>({});

  // Global notice form
  const [ntTitle, setNtTitle] = useState('');
  const [ntBody, setNtBody] = useState('');
  const [ntSaving, setNtSaving] = useState(false);

  // Payment records state
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [payEditingId, setPayEditingId] = useState('');
  const [payCandidateId, setPayCandidateId] = useState('');
  const [payOrderType, setPayOrderType] = useState<PaymentOrderType>('video');
  const [payOrderId, setPayOrderId] = useState('');
  const [payTitle, setPayTitle] = useState('');
  const [payTotal, setPayTotal] = useState('');
  const [payPaid, setPayPaid] = useState('');
  const [payDate, setPayDate] = useState(() => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' }));
  const [payMethod, setPayMethod] = useState<PaymentMethod>('বিকাশ');
  const [payNote, setPayNote] = useState('');
  const [paySaving, setPaySaving] = useState(false);

  // Backup / Restore state
  const [backupBusy, setBackupBusy] = useState(false);
  const [restorePreview, setRestorePreview] = useState<ValidatedRestoreResult | null>(null);
  const [restoreTargetCandidateId, setRestoreTargetCandidateId] = useState('');
  const [restoreBusy, setRestoreBusy] = useState(false);
  const [restoreErr, setRestoreErr] = useState<string | null>(null);

  const mapElRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);

  const loadAll = async () => {
    setErrorMsg(null);
    const [u, rq, o, cv, po, gn, p, l, lg, pays] = await Promise.all([
      adminFetchAllUsers().catch(() => []),
      superAdminFetchRegistrationRequests().catch(() => []),
      adminFetchAllOrders().catch(() => []),
      superAdminFetchAllCandidateVideos().catch(() => []),
      superAdminFetchAllPosterOrders().catch(() => []),
      fetchGlobalNotices().catch(() => []),
      adminFetchAllPosts().catch(() => []),
      adminFetchWorkerLocations().catch(() => []),
      adminFetchActivityLogs().catch(() => []),
      superAdminFetchAllPayments().catch(() => []),
    ]);
    setUsers(u);
    setRequests(rq);
    setOrders(o);
    setCandidateVideos(cv);
    setPosterOrders(po);
    setGlobalNotices(gn);
    setPosts(p);
    setLocations(l);
    setLogs(lg);
    setPayments(pays);
  };

  useEffect(() => {
    loadAll();
  }, []);

  // Auto-refresh live worker locations only while on locations tab
  useEffect(() => {
    if (tab !== 'locations') return;
    const t = window.setInterval(() => {
      adminFetchWorkerLocations().then(setLocations).catch(() => {});
    }, 15000);
    return () => window.clearInterval(t);
  }, [tab]);

  // Mount Leaflet map for worker live locations
  useEffect(() => {
    if (tab !== 'locations' || !mapElRef.current) return;
    if (!mapRef.current) {
      mapRef.current = L.map(mapElRef.current).setView([25.7985, 88.4585], 13);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap',
      }).addTo(mapRef.current);
      layerRef.current = L.layerGroup().addTo(mapRef.current);
    }
    const group = layerRef.current!;
    group.clearLayers();
    locations.forEach((loc) => {
      const isLive = Boolean(loc.onDuty && loc.sharing);
      const color = isLive ? '#006A4E' : '#94A3B8';
      L.circleMarker([loc.lat, loc.lng], {
        radius: 10,
        color: '#FFFFFF',
        weight: 2,
        fillColor: color,
        fillOpacity: 0.95,
      })
        .bindPopup(`<strong>${loc.name}</strong><br/>${loc.area || ''} · ${isLive ? 'ডিউটি চালু (লাইভ)' : 'ডিউটি বন্ধ'}`)
        .addTo(group);
    });
    if (selectedWorker?.trail && selectedWorker.trail.length > 1) {
      L.polyline(
        selectedWorker.trail.map((pt) => [pt.lat, pt.lng] as [number, number]),
        { color: '#D32F2F', weight: 3 },
      ).addTo(group);
      mapRef.current.setView([selectedWorker.lat, selectedWorker.lng], 15);
    }
    return () => {
      if (tab !== 'locations' && mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, [tab, locations, selectedWorker]);

  const pendingRequests = requests.filter((r) => r.status === 'pending');
  const visibleRequests = requestFilter === 'pending' ? pendingRequests : requests;

  const approvedCandidateAdmins = users.filter((u) => getEffectiveRole(u) === 'admin' && u.status === 'approved');
  const candidateAdminsCount = approvedCandidateAdmins.length;
  const workersCount = users.filter((u) => getEffectiveRole(u) === 'worker').length;
  const pendingUsersCount = pendingRequests.length || users.filter((u) => u.status === 'pending').length;
  const pendingVideoOrdersCount = orders.filter((o) => o.status === 'new').length;
  const pendingPosterOrdersCount = posterOrders.filter((p) => p.status === 'pending').length;

  const filteredUsers = users.filter((u) => {
    const role = getEffectiveRole(u);
    if (roleFilter === 'admin' && role !== 'admin') return false;
    if (roleFilter === 'worker' && role !== 'worker') return false;
    if (roleFilter === 'pending' && u.status !== 'pending') return false;
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      u.name.toLowerCase().includes(q) ||
      (u.email || '').toLowerCase().includes(q) ||
      (u.phone || '').includes(q) ||
      (u.union || '').toLowerCase().includes(q)
    );
  });

  const handleApproveRequest = async (req: RegistrationRequestRecord) => {
    setActionBusyId(req.id);
    setErrorMsg(null);
    try {
      await superAdminApproveCandidateRequest({
        request: req,
        approverUid: currentUser.uid,
        approverName: currentUser.name || 'সুপার অ্যাডমিন',
        assignedUnion: req.union,
        assignedWard: req.ward,
      });
      setBusyMsg(`${req.name} প্রার্থী (অ্যাডমিন) হিসেবে অনুমোদিত হয়েছেন।`);
      await loadAll();
    } catch {
      setErrorMsg('অনুমোদন সম্পন্ন করা যায়নি। আবার চেষ্টা করুন।');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleRejectRequest = async (req: RegistrationRequestRecord) => {
    setActionBusyId(req.id);
    setErrorMsg(null);
    try {
      await superAdminRejectCandidateRequest({
        request: req,
        approverUid: currentUser.uid,
        approverName: currentUser.name || 'সুপার অ্যাডমিন',
        reviewNote: rejectNotes[req.id] || '',
      });
      setBusyMsg(`${req.name}-এর আবেদন বাতিল করা হয়েছে।`);
      await loadAll();
    } catch {
      setErrorMsg('বাতিল করা যায়নি। আবার চেষ্টা করুন।');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleUserStatus = async (u: AppUserProfile, status: AppUserProfile['status']) => {
    if (isMasterAdminEmail(u.email)) return;
    await adminUpdateUser(u.uid, {
      status,
      ...(status === 'approved' && u.role === 'user'
        ? {
            role: 'admin',
            candidateId: u.uid,
            ownerAdminId: u.uid,
            approvedBy: currentUser.uid,
            permissions: { ...ALL_PERMISSIONS },
          }
        : {}),
    });
    setBusyMsg(`${u.name}-এর অ্যাকাউন্ট অবস্থা আপডেট হয়েছে।`);
    loadAll();
  };

  const handleTogglePermission = async (u: AppUserProfile, key: FeatureKey) => {
    if (isMasterAdminEmail(u.email)) return;
    const next = { ...u.permissions, [key]: !u.permissions?.[key] };
    await adminUpdateUser(u.uid, { permissions: next });
    setUsers((prev) => prev.map((x) => (x.uid === u.uid ? { ...x, permissions: next } : x)));
  };

  const handleBulkPerms = async (u: AppUserProfile, enableAll: boolean) => {
    if (isMasterAdminEmail(u.email)) return;
    const next = enableAll ? { ...ALL_PERMISSIONS } : { ...EMPTY_PERMISSIONS };
    await adminUpdateUser(u.uid, { permissions: next });
    setUsers((prev) => prev.map((x) => (x.uid === u.uid ? { ...x, permissions: next } : x)));
  };

  const handleDeleteUser = async (u: AppUserProfile) => {
    if (isMasterAdminEmail(u.email)) return;
    await adminDeleteDoc('users', u.uid);
    setBusyMsg(`${u.name} মুছে ফেলা হয়েছে।`);
    loadAll();
  };

  const handleOrderStatus = async (orderId: string, status: OrderStatus) => {
    await adminUpdateOrderStatus(orderId, status);
    loadAll();
  };

  const handleDeleteOrder = async (orderId: string) => {
    await adminDeleteDoc('orders', orderId);
    loadAll();
  };

  const handlePostStatus = async (postId: string, status: ScheduledPostRecord['status']) => {
    await updateScheduledPostStatus(postId, status);
    loadAll();
  };

  const handleSaveSample = async () => {
    if (!editingSample) return;
    await saveSampleVideoAdmin(editingSample);
    setEditingSample(null);
    setBusyMsg('নমুনা ভিডিও আপডেট হয়েছে।');
    onSamplesChanged();
  };

  const handleSaveCandidateVideo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cvCandidateId || !cvTitle.trim() || !cvUrl.trim()) {
      setErrorMsg('প্রার্থী, ভিডিও শিরোনাম এবং ভিডিও লিংক আবশ্যক।');
      return;
    }
    setCvSaving(true);
    setErrorMsg(null);
    try {
      await superAdminUploadCandidateVideo({
        existingId: cvEditingId || undefined,
        candidateId: cvCandidateId,
        orderId: cvOrderId || undefined,
        title: cvTitle,
        videoUrl: cvUrl,
        thumbnailUrl: cvThumb,
        description: cvDesc,
        uploadedByUid: currentUser.uid,
      });
      if (cvOrderId && !cvEditingId) {
        await adminUpdateOrderStatus(cvOrderId, 'delivered');
      }
      setBusyMsg(cvEditingId ? 'প্রার্থীর ভিডিও আপডেট/পরিবর্তন হয়েছে।' : 'নতুন প্রচার ভিডিও প্রার্থীর প্যানেলে ডেলিভারি করা হয়েছে।');
      setCvEditingId('');
      setCvOrderId('');
      setCvTitle('');
      setCvUrl('');
      setCvThumb('');
      setCvDesc('');
      await loadAll();
    } catch {
      setErrorMsg('ভিডিও ডেলিভারি করা যায়নি। আবার চেষ্টা করুন।');
    } finally {
      setCvSaving(false);
    }
  };

  const handleDeleteCandidateVideo = async (videoId: string) => {
    await adminDeleteDoc('candidateVideos', videoId);
    setBusyMsg('ডেলিভারি করা ভিডিও মুছে ফেলা হয়েছে।');
    loadAll();
  };

  const handlePosterOrderStatus = async (orderId: string, status: PosterOrderStatus) => {
    await superAdminUpdatePosterOrder(orderId, { status });
    setBusyMsg('পোস্টার অর্ডারের অবস্থা আপডেট হয়েছে।');
    loadAll();
  };

  const handleDeliverPoster = async (po: PosterOrderRecord) => {
    const draft = posterDrafts[po.id] ?? { title: po.designTitle || '', url: po.finalDesignUrl || '' };
    if (!draft.url.trim()) {
      setErrorMsg('ডেলিভারির জন্য পোস্টার ডিজাইনের লিংক দিন।');
      return;
    }
    setErrorMsg(null);
    await superAdminUpdatePosterOrder(po.id, {
      status: 'delivered',
      designTitle: (draft.title || `${po.candidateName} পোস্টার`).slice(0, 140),
      finalDesignUrl: draft.url.trim().slice(0, 500),
    });
    setBusyMsg(`${po.candidateName}-এর পোস্টার ডিজাইন ডেলিভারি করা হয়েছে।`);
    loadAll();
  };

  const handleDeletePosterOrder = async (orderId: string) => {
    await adminDeleteDoc('posterOrders', orderId);
    setBusyMsg('পোস্টার অর্ডার মুছে ফেলা হয়েছে।');
    loadAll();
  };

  const handlePostGlobalNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ntTitle.trim() || !ntBody.trim()) return;
    setNtSaving(true);
    setErrorMsg(null);
    try {
      await postNotice({
        scope: 'global',
        authorUid: currentUser.uid,
        authorName: currentUser.name || 'সুপার অ্যাডমিন',
        title: ntTitle,
        body: ntBody,
      });
      setNtTitle('');
      setNtBody('');
      setBusyMsg('সকল প্রার্থী অ্যাডমিনের জন্য গ্লোবাল নোটিশ প্রকাশিত হয়েছে।');
      await loadAll();
    } catch {
      setErrorMsg('নোটিশ প্রকাশ করা যায়নি।');
    } finally {
      setNtSaving(false);
    }
  };

  const handleDeleteNotice = async (id: string) => {
    await adminDeleteDoc('notices', id);
    setBusyMsg('নোটিশ মুছে ফেলা হয়েছে।');
    loadAll();
  };

  const handleSavePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payCandidateId || !payTitle.trim()) {
      setErrorMsg('প্রার্থী এবং বিলের বিবরণ নির্বাচন করুন।');
      return;
    }
    const totalAmount = Math.max(0, Number(payTotal) || 0);
    const paidAmount = Math.max(0, Number(payPaid) || 0);
    setPaySaving(true);
    setErrorMsg(null);
    try {
      await superAdminUpsertPayment({
        existingId: payEditingId || undefined,
        candidateId: payCandidateId,
        orderType: payOrderType,
        orderId: payOrderId.trim() || undefined,
        title: payTitle.trim(),
        totalAmount,
        paidAmount,
        paymentDate: payDate,
        paymentMethod: payMethod,
        note: payNote.trim(),
      });
      setBusyMsg(payEditingId ? 'পেমেন্ট তথ্য আপডেট হয়েছে।' : 'নতুন পেমেন্ট এন্ট্রি সংরক্ষিত হয়েছে।');
      setPayEditingId('');
      setPayOrderId('');
      setPayTitle('');
      setPayTotal('');
      setPayPaid('');
      setPayNote('');
      await loadAll();
    } catch {
      setErrorMsg('পেমেন্ট সংরক্ষণ করা যায়নি।');
    } finally {
      setPaySaving(false);
    }
  };

  const handleDeletePayment = async (id: string) => {
    await adminDeleteDoc('payments', id);
    setBusyMsg('পেমেন্ট এন্ট্রি মুছে ফেলা হয়েছে।');
    loadAll();
  };

  const todayStamp = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' });

  const handleExportSystemJson = async () => {
    setBackupBusy(true);
    setErrorMsg(null);
    try {
      const snap = await superAdminFetchBackupSnapshot();
      const payload = buildBackupPayload({ scope: 'all', data: snap });
      downloadTextFile(
        `voter-math-system-backup-${todayStamp()}.json`,
        JSON.stringify(payload, null, 2),
        'application/json;charset=utf-8',
      );
      setBusyMsg('সম্পূর্ণ সিস্টেম JSON ব্যাকআপ ডাউনলোড হয়েছে।');
    } catch {
      setErrorMsg('ব্যাকআপ তৈরি করা যায়নি।');
    } finally {
      setBackupBusy(false);
    }
  };

  const handleExportSystemCsv = async (kind: 'orders' | 'posters' | 'payments' | 'users' | 'voters') => {
    setBackupBusy(true);
    setErrorMsg(null);
    const date = todayStamp();
    try {
      if (kind === 'orders') {
        const csv = toCsvString(orders as unknown as Array<Record<string, unknown>>, [
          { key: 'candidateName', label: 'প্রার্থী' },
          { key: 'post', label: 'পদ' },
          { key: 'union', label: 'ইউনিয়ন' },
          { key: 'videoType', label: 'ভিডিও ধরন' },
          { key: 'quantity', label: 'পরিমাণ' },
          { key: 'contactPhone', label: 'মোবাইল' },
          { key: 'status', label: 'অবস্থা' },
        ]);
        downloadTextFile(`video-orders-${date}.csv`, csv, 'text/csv;charset=utf-8');
      } else if (kind === 'posters') {
        const csv = toCsvString(posterOrders as unknown as Array<Record<string, unknown>>, [
          { key: 'candidateName', label: 'প্রার্থী' },
          { key: 'quantity', label: 'পরিমাণ' },
          { key: 'sizeType', label: 'সাইজ/ধরন' },
          { key: 'contactPhone', label: 'মোবাইল' },
          { key: 'status', label: 'অবস্থা' },
          { key: 'finalDesignUrl', label: 'ডিজাইন লিংক' },
        ]);
        downloadTextFile(`poster-orders-${date}.csv`, csv, 'text/csv;charset=utf-8');
      } else if (kind === 'payments') {
        const csv = toCsvString(
          payments.map((p) => ({ ...p, candidateName: candidateNameById(p.candidateId) })) as unknown as Array<Record<string, unknown>>,
          [
            { key: 'paymentDate', label: 'তারিখ' },
            { key: 'candidateName', label: 'প্রার্থী' },
            { key: 'title', label: 'বিবরণ' },
            { key: 'orderType', label: 'ধরন' },
            { key: 'paymentMethod', label: 'মাধ্যম' },
            { key: 'totalAmount', label: 'মোট বিল' },
            { key: 'paidAmount', label: 'পরিশোধ' },
            { key: 'dueAmount', label: 'বাকি' },
            { key: 'note', label: 'নোট' },
          ],
        );
        downloadTextFile(`all-payments-${date}.csv`, csv, 'text/csv;charset=utf-8');
      } else if (kind === 'users') {
        const csv = toCsvString(users as unknown as Array<Record<string, unknown>>, [
          { key: 'name', label: 'নাম' },
          { key: 'role', label: 'ভূমিকা' },
          { key: 'status', label: 'অবস্থা' },
          { key: 'phone', label: 'মোবাইল' },
          { key: 'email', label: 'ইমেইল' },
          { key: 'union', label: 'ইউনিয়ন' },
          { key: 'ward', label: 'ওয়ার্ড' },
        ]);
        downloadTextFile(`users-${date}.csv`, csv, 'text/csv;charset=utf-8');
      } else {
        const snap = await superAdminFetchBackupSnapshot();
        const csv = toCsvString(snap.voters, [
          { key: 'candidateId', label: 'প্রার্থী আইডি' },
          { key: 'name', label: 'নাম' },
          { key: 'para', label: 'পাড়া' },
          { key: 'ward', label: 'ওয়ার্ড' },
          { key: 'center', label: 'কেন্দ্র' },
          { key: 'phone', label: 'মোবাইল' },
          { key: 'stance', label: 'সমর্থন' },
        ]);
        downloadTextFile(`all-voters-${date}.csv`, csv, 'text/csv;charset=utf-8');
      }
      setBusyMsg('CSV এক্সপোর্ট সম্পন্ন হয়েছে।');
    } catch {
      setErrorMsg('CSV তৈরি করা যায়নি।');
    } finally {
      setBackupBusy(false);
    }
  };

  const handleSelectRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setRestoreErr(null);
    setRestorePreview(null);
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const validated = validateBackupRestorePayload(text, restoreTargetCandidateId || undefined, true);
      if (!validated.ok) {
        setRestoreErr(validated.error || 'ব্যাকআপ ফাইলটি যাচাই করা যায়নি।');
        return;
      }
      setRestorePreview(validated);
    } catch {
      setRestoreErr('ফাইল পড়া যায়নি।');
    } finally {
      e.target.value = '';
    }
  };

  const handleConfirmSuperRestore = async () => {
    if (!restorePreview || !restorePreview.ok || !restoreTargetCandidateId) {
      setRestoreErr('রিস্টোরের আগে লক্ষ্য প্রার্থী (অ্যাডমিন) নির্বাচন করুন।');
      return;
    }
    setRestoreBusy(true);
    setRestoreErr(null);
    try {
      let imported = 0;
      for (const v of restorePreview.voters) {
        await addVoter(restoreTargetCandidateId, v, currentUser.uid);
        imported += 1;
      }
      for (const p of restorePreview.promises) {
        await addPromise(restoreTargetCandidateId, p);
        imported += 1;
      }
      for (const l of restorePreview.ledgers) {
        await addLedgerEntry(restoreTargetCandidateId, l);
        imported += 1;
      }
      for (const m of restorePreview.movements) {
        await addMovement(restoreTargetCandidateId, m, currentUser.uid);
        imported += 1;
      }
      for (const c of restorePreview.centerReports) {
        await upsertCenterReport(restoreTargetCandidateId, {
          ...c,
          updatedByUid: currentUser.uid,
          updatedByName: currentUser.name,
        });
        imported += 1;
      }
      setRestorePreview(null);
      setBusyMsg(`মোট ${toBengaliDigits(imported)}টি এন্ট্রি নির্বাচিত প্রার্থীর অ্যাকাউন্টে রিস্টোর হয়েছে।`);
    } catch {
      setRestoreErr('রিস্টোর সম্পন্ন করা যায়নি।');
    } finally {
      setRestoreBusy(false);
    }
  };

  const paymentSummary = computePaymentSummary(payments);

  const candidateNameById = (cid: string) =>
    users.find((u) => u.uid === cid || u.candidateId === cid)?.name || 'অজানা প্রার্থী';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#D32F2F] text-white px-3.5 py-1 text-xs font-extrabold">
            <Crown className="w-4 h-4" /> সুপার অ্যাডমিন প্যানেল
          </span>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-[#1A1A1A] dark:text-white">
            সকল প্রার্থী ও সিস্টেম পরিচালনা
          </h2>
          <p className="text-xs text-[#555555] dark:text-[#B6C7BE]">
            প্রার্থী (অ্যাডমিন) নিবন্ধনের অনুমোদন, বাতিল, অ্যাকাউন্ট অবস্থা ও অর্ডার ব্যবস্থাপনা।
          </p>
        </div>
        <button
          type="button"
          onClick={loadAll}
          className="rounded-full bg-[#E6F4EA] dark:bg-[#16372A] text-[#006A4E] dark:text-[#19C37D] font-bold px-4 py-2.5 min-h-[44px] inline-flex items-center gap-2 cursor-pointer"
        >
          <RefreshCw className="w-4 h-4" /> রিফ্রেশ
        </button>
      </div>

      {busyMsg && (
        <div className="rounded-2xl bg-[#E6F4EA] dark:bg-[#16372A] px-4 py-2.5 text-sm font-bold text-[#006A4E] dark:text-[#19C37D]">
          {busyMsg}
        </div>
      )}
      {errorMsg && (
        <div className="rounded-2xl bg-[#D32F2F]/10 px-4 py-2.5 text-sm font-bold text-[#B71C1C] dark:text-[#FF8A80]">
          {errorMsg}
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
        {[
          { id: 'overview', label: 'ওভারভিউ', icon: LayoutDashboard },
          { id: 'requests', label: `নিবন্ধনের অনুরোধ${pendingRequests.length > 0 ? ` (${toBengaliDigits(pendingRequests.length)})` : ''}`, icon: Bell },
          { id: 'users', label: 'প্রার্থী ও কর্মী', icon: Users },
          { id: 'orders', label: `ভিডিও অর্ডার ও ডেলিভারি${pendingVideoOrdersCount > 0 ? ` (${toBengaliDigits(pendingVideoOrdersCount)})` : ''}`, icon: Video },
          { id: 'posters', label: `পোস্টার অর্ডার${pendingPosterOrdersCount > 0 ? ` (${toBengaliDigits(pendingPosterOrdersCount)})` : ''}`, icon: Image },
          { id: 'payments', label: 'পেমেন্ট হিসাব', icon: CreditCard },
          { id: 'backup', label: 'ব্যাকআপ / এক্সপোর্ট', icon: Database },
          { id: 'notices', label: 'গ্লোবাল নোটিশ', icon: Megaphone },
          { id: 'posts', label: 'পোস্ট অনুমোদন', icon: CheckCircle2 },
          { id: 'locations', label: 'কর্মী লোকেশন', icon: MapPin },
          { id: 'samples', label: 'নমুনা ভিডিও', icon: Video },
          { id: 'logs', label: 'কার্যকলাপ লগ', icon: RefreshCw },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as AdminTab)}
            className={`rounded-full px-4 py-2.5 min-h-[42px] text-sm font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              tab === t.id ? 'bg-[#006A4E] text-white' : 'bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738]'
            }`}
          >
            <t.icon className="w-4 h-4" />
            {t.label}
          </button>
        ))}
      </div>

      {/* OVERVIEW TAB */}
      {tab === 'overview' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-2xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-4">
              <p className="text-xs font-semibold text-[#555555] dark:text-[#B6C7BE]">অনুমোদিত প্রার্থী (অ্যাডমিন)</p>
              <p className="text-3xl font-extrabold tabular-nums text-[#006A4E] dark:text-[#19C37D] mt-1">
                {toBengaliDigits(candidateAdminsCount)}
              </p>
            </div>
            <div className="rounded-2xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-4">
              <p className="text-xs font-semibold text-[#555555] dark:text-[#B6C7BE]">অপেক্ষমাণ নিবন্ধন অনুরোধ</p>
              <p className="text-3xl font-extrabold tabular-nums text-[#D32F2F] dark:text-[#EF5350] mt-1">
                {toBengaliDigits(pendingUsersCount)}
              </p>
            </div>
            <div className="rounded-2xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-4">
              <p className="text-xs font-semibold text-[#555555] dark:text-[#B6C7BE]">মাঠ পর্যায়ের কর্মী</p>
              <p className="text-3xl font-extrabold tabular-nums text-[#006A4E] dark:text-[#19C37D] mt-1">
                {toBengaliDigits(workersCount)}
              </p>
            </div>
            <div className="rounded-2xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-4">
              <p className="text-xs font-semibold text-[#555555] dark:text-[#B6C7BE]">ভিডিও / পোস্টার অর্ডার</p>
              <p className="text-3xl font-extrabold tabular-nums text-[#9A6B00] dark:text-[#F5B82E] mt-1">
                {toBengaliDigits(orders.length)} / {toBengaliDigits(posterOrders.length)}
              </p>
              <p className="text-[11px] text-[#7A847D] mt-0.5">
                অপেক্ষমাণ: {toBengaliDigits(pendingVideoOrdersCount)} ভিডিও · {toBengaliDigits(pendingPosterOrdersCount)} পোস্টার
              </p>
            </div>
          </div>

          <div className="rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-lg font-extrabold flex items-center gap-2">
                <Bell className="w-5 h-5 text-[#D32F2F]" />
                নতুন প্রার্থী নিবন্ধনের অনুরোধ
              </h3>
              <button
                type="button"
                onClick={() => setTab('requests')}
                className="text-xs font-bold text-[#006A4E] dark:text-[#19C37D] underline cursor-pointer"
              >
                সব অনুরোধ দেখুন
              </button>
            </div>

            {pendingRequests.length === 0 ? (
              <p className="text-sm text-[#555555] dark:text-[#B6C7BE] py-4 text-center">
                বর্তমানে অনুমোদনের অপেক্ষায় কোনো প্রার্থী আবেদন নেই।
              </p>
            ) : (
              <div className="space-y-3">
                {pendingRequests.slice(0, 5).map((req) => (
                  <div
                    key={req.id}
                    className="rounded-2xl bg-[#FFF8EC] dark:bg-[#0B1F17] border border-[#DCE6DE] dark:border-[#214738] p-4 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div>
                      <p className="font-extrabold text-base">{req.name}</p>
                      <p className="text-xs text-[#555555] dark:text-[#B6C7BE] tabular-nums">
                        {req.post || 'প্রার্থী'} · {req.union || 'ইউনিয়ন উল্লেখ নেই'} {req.ward ? `· ওয়ার্ড ${req.ward}` : ''} · {req.phone}
                      </p>
                      <p className="text-xs text-[#7A847D] mt-0.5">{req.email} · {formatMinutesAgo(req.createdAt)}</p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={actionBusyId === req.id}
                        onClick={() => handleApproveRequest(req)}
                        className="rounded-full bg-[#006A4E] text-white text-xs font-bold px-4 py-2 min-h-[38px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
                      >
                        <UserCheck className="w-3.5 h-3.5" /> অনুমোদন
                      </button>
                      <button
                        type="button"
                        disabled={actionBusyId === req.id}
                        onClick={() => handleRejectRequest(req)}
                        className="rounded-full bg-[#D32F2F]/12 text-[#D32F2F] text-xs font-bold px-4 py-2 min-h-[38px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
                      >
                        <XCircle className="w-3.5 h-3.5" /> বাতিল
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl bg-[#E6F4EA] dark:bg-[#16372A] px-4 py-3 text-xs text-[#1A1A1A] dark:text-[#E7F0EA]">
            <strong>ডাটা বিচ্ছিন্নতা নীতি:</strong> প্রতিটি অনুমোদিত প্রার্থী (অ্যাডমিন)-এর ভোটার, কর্মী, বাজেট ও রিপোর্ট নিজ নিজ <span className="font-mono">candidateId</span> দিয়ে সম্পূর্ণ আলাদা থাকে। এক প্রার্থী অন্য প্রার্থীর কোনো তথ্য দেখতে পারেন না।
          </div>
        </div>
      )}

      {/* REGISTRATION REQUESTS TAB */}
      {tab === 'requests' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setRequestFilter('pending')}
              className={`rounded-full px-4 py-2 text-xs font-bold cursor-pointer ${
                requestFilter === 'pending' ? 'bg-[#006A4E] text-white' : 'bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738]'
              }`}
            >
              অপেক্ষমাণ ({toBengaliDigits(pendingRequests.length)})
            </button>
            <button
              type="button"
              onClick={() => setRequestFilter('all')}
              className={`rounded-full px-4 py-2 text-xs font-bold cursor-pointer ${
                requestFilter === 'all' ? 'bg-[#006A4E] text-white' : 'bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738]'
              }`}
            >
              সব আবেদন ({toBengaliDigits(requests.length)})
            </button>
          </div>

          {visibleRequests.map((req) => (
            <div key={req.id} className="rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-5 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-lg font-extrabold">{req.name}</h3>
                    <span className="rounded-full bg-[#E6F4EA] dark:bg-[#16372A] px-2.5 py-0.5 text-[11px] font-bold text-[#006A4E] dark:text-[#19C37D]">
                      {getRoleLabelBn(req.requestedRole)}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        req.status === 'approved'
                          ? 'bg-[#E6F4EA] text-[#006A4E]'
                          : req.status === 'rejected'
                            ? 'bg-[#D32F2F]/12 text-[#D32F2F]'
                            : 'bg-[#F2A900]/20 text-[#8C6200]'
                      }`}
                    >
                      {getStatusLabelBn(req.status)}
                    </span>
                  </div>
                  <p className="text-xs text-[#555555] dark:text-[#B6C7BE] tabular-nums">
                    মোবাইল: {req.phone} · ইমেইল: {req.email}
                  </p>
                  <p className="text-xs text-[#555555] dark:text-[#B6C7BE]">
                    পদ: {req.post || '—'} · ইউনিয়ন/পৌরসভা: {req.union || '—'} · ওয়ার্ড: {req.ward || '—'} · আবেদন: {formatMinutesAgo(req.createdAt)}
                  </p>
                </div>

                {req.status === 'pending' && (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={actionBusyId === req.id}
                      onClick={() => handleApproveRequest(req)}
                      className="rounded-full bg-[#006A4E] text-white text-xs font-bold px-4 py-2.5 min-h-[40px] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                    >
                      <UserCheck className="w-4 h-4" /> অনুমোদন দিন
                    </button>
                    <button
                      type="button"
                      disabled={actionBusyId === req.id}
                      onClick={() => handleRejectRequest(req)}
                      className="rounded-full bg-[#D32F2F]/12 text-[#D32F2F] text-xs font-bold px-4 py-2.5 min-h-[40px] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                    >
                      <XCircle className="w-4 h-4" /> বাতিল করুন
                    </button>
                  </div>
                )}
              </div>

              {req.status === 'pending' && (
                <input
                  value={rejectNotes[req.id] || ''}
                  onChange={(e) => setRejectNotes((prev) => ({ ...prev, [req.id]: e.target.value }))}
                  placeholder="বাতিল করলে কারণ লিখুন (ঐচ্ছিক)"
                  className={inputCls}
                />
              )}
              {req.reviewNote && (
                <p className="text-xs text-[#B71C1C] bg-[#D32F2F]/8 rounded-xl px-3 py-2">
                  মন্তব্য: {req.reviewNote}
                </p>
              )}
            </div>
          ))}

          {visibleRequests.length === 0 && (
            <p className="text-center py-8 text-[#555555]">এই তালিকায় কোনো নিবন্ধন অনুরোধ নেই।</p>
          )}
        </div>
      )}

      {/* USERS TAB */}
      {tab === 'users' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2 items-center">
            <div className="relative flex-1 min-w-[220px] max-w-md">
              <Search className="w-4 h-4 absolute left-3.5 top-3.5 text-[#7A847D]" />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="নাম, ইমেইল, মোবাইল বা ইউনিয়ন খুঁজুন..." className={`${inputCls} pl-10`} />
            </div>
            {(
              [
                ['all', 'সব'],
                ['admin', 'প্রার্থী (অ্যাডমিন)'],
                ['worker', 'মাঠ কর্মী'],
                ['pending', 'অপেক্ষমাণ'],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setRoleFilter(k)}
                className={`rounded-full px-3.5 py-2 text-xs font-bold cursor-pointer ${
                  roleFilter === k ? 'bg-[#006A4E] text-white' : 'bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738]'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          {filteredUsers.map((u) => {
            const effectiveRole = getEffectiveRole(u);
            const isSuper = isMasterAdminEmail(u.email) || effectiveRole === 'super_admin';
            return (
              <div key={u.uid} className="rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="text-lg font-extrabold flex flex-wrap items-center gap-2">
                      <span>{u.name}</span>
                      <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${isSuper ? 'bg-[#D32F2F] text-white' : 'bg-[#E6F4EA] dark:bg-[#16372A] text-[#006A4E] dark:text-[#19C37D]'}`}>
                        {isSuper && <ShieldCheck className="w-3 h-3" />}
                        {getRoleLabelBn(effectiveRole)}
                      </span>
                      <span className={`text-xs font-bold ${u.status === 'approved' ? 'text-[#006A4E]' : u.status === 'pending' ? 'text-[#9A6B00]' : 'text-[#D32F2F]'}`}>
                        · {getStatusLabelBn(isSuper ? 'approved' : u.status)}
                      </span>
                    </h3>
                    <p className="text-xs text-[#555555] dark:text-[#B6C7BE] tabular-nums mt-0.5">
                      {u.phone || 'মোবাইল নেই'} · {u.email || ''} · {u.post || ''} {u.union || ''} {u.ward ? `ওয়ার্ড ${u.ward}` : ''}
                    </p>
                  </div>

                  {!isSuper && (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => handleUserStatus(u, 'approved')}
                        className="rounded-full bg-[#006A4E] text-white text-xs font-bold px-3.5 py-2 cursor-pointer"
                      >
                        চালু / অনুমোদন
                      </button>
                      <button
                        type="button"
                        onClick={() => handleUserStatus(u, 'suspended')}
                        className="rounded-full bg-[#F2A900]/20 text-[#8C6200] text-xs font-bold px-3.5 py-2 cursor-pointer"
                      >
                        স্থগিত করুন
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteUser(u)}
                        className="rounded-full bg-[#D32F2F]/12 text-[#D32F2F] text-xs font-bold px-3 py-2 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> মুছুন
                      </button>
                    </div>
                  )}
                </div>

                {!isSuper && (
                  <div className="space-y-2 border-t border-[#DCE6DE] dark:border-[#214738] pt-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#555555] dark:text-[#B6C7BE]">সুবিধা চালু/বন্ধ (সার্ভার যাচাইকৃত)</span>
                      <div className="flex gap-2">
                        <button type="button" onClick={() => handleBulkPerms(u, true)} className="text-xs font-bold text-[#006A4E] underline cursor-pointer">সব চালু</button>
                        <button type="button" onClick={() => handleBulkPerms(u, false)} className="text-xs font-bold text-[#D32F2F] underline cursor-pointer">সব বন্ধ</button>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                      {FEATURE_LIST.map((f) => {
                        const on = Boolean(u.permissions?.[f.key]);
                        return (
                          <button
                            key={f.key}
                            type="button"
                            onClick={() => handleTogglePermission(u, f.key)}
                            className={`rounded-xl px-3 py-2 text-xs font-bold text-left border cursor-pointer transition ${
                              on
                                ? 'bg-[#006A4E] border-[#006A4E] text-white'
                                : 'bg-[#FFF8EC] dark:bg-[#0B1F17] border-[#DCE6DE] dark:border-[#214738] text-[#555555] dark:text-[#B6C7BE]'
                            }`}
                          >
                            {on ? '✓ ' : '🔒 '}
                            {f.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
          {filteredUsers.length === 0 && (
            <p className="text-center py-8 text-[#555555]">কোনো অ্যাকাউন্ট পাওয়া যায়নি।</p>
          )}
        </div>
      )}

      {/* VIDEO ORDERS & DELIVERY TAB */}
      {tab === 'orders' && (
        <div className="space-y-6">
          {/* Upload / Attach / Replace Final Video for Candidate Admin */}
          <form onSubmit={handleSaveCandidateVideo} className="rounded-3xl bg-white dark:bg-[#122B21] border-2 border-[#006A4E]/40 p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-lg font-extrabold flex items-center gap-2 text-[#006A4E] dark:text-[#19C37D]">
                <Upload className="w-5 h-5" />
                {cvEditingId ? 'ডেলিভারি করা ভিডিও আপডেট / বদলান' : 'প্রার্থীর প্যানেলে প্রচার ভিডিও আপলোড/ডেলিভারি করুন'}
              </h3>
              {cvEditingId && (
                <button
                  type="button"
                  onClick={() => {
                    setCvEditingId('');
                    setCvOrderId('');
                    setCvTitle('');
                    setCvUrl('');
                    setCvThumb('');
                    setCvDesc('');
                  }}
                  className="text-xs font-bold text-[#D32F2F] underline cursor-pointer"
                >
                  সম্পাদনা বাতিল
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <select
                required
                disabled={Boolean(cvEditingId)}
                value={cvCandidateId}
                onChange={(e) => setCvCandidateId(e.target.value)}
                className={inputCls}
              >
                <option value="">প্রার্থী (অ্যাডমিন) নির্বাচন করুন *</option>
                {approvedCandidateAdmins.map((ca) => (
                  <option key={ca.uid} value={ca.candidateId || ca.uid}>
                    {ca.name} ({ca.union || ca.phone})
                  </option>
                ))}
              </select>
              <input
                required
                value={cvTitle}
                onChange={(e) => setCvTitle(e.target.value)}
                placeholder="ভিডিওর শিরোনাম *"
                className={inputCls}
              />
              <input
                required
                value={cvUrl}
                onChange={(e) => setCvUrl(e.target.value)}
                placeholder="ফাইনাল ভিডিও URL (mp4 / YouTube / Drive লিংক) *"
                className={inputCls}
              />
              <input
                value={cvThumb}
                onChange={(e) => setCvThumb(e.target.value)}
                placeholder="থাম্বনেইল ছবির URL (ঐচ্ছিক)"
                className={inputCls}
              />
            </div>
            <textarea
              rows={2}
              value={cvDesc}
              onChange={(e) => setCvDesc(e.target.value)}
              placeholder="ভিডিওর বিবরণ বা শেয়ার ক্যাপশন (ঐচ্ছিক)"
              className={inputCls}
            />
            {cvOrderId && (
              <p className="text-xs font-bold text-[#006A4E] dark:text-[#19C37D]">
                সংযুক্ত অর্ডার আইডি: {cvOrderId} (ডেলিভারি দিলে অর্ডারটি স্বয়ংক্রিয়ভাবে &apos;ডেলিভারি হয়েছে&apos; হবে)
              </p>
            )}
            <button
              type="submit"
              disabled={cvSaving}
              className="rounded-full bg-[#006A4E] text-white font-bold px-6 py-2.5 min-h-[44px] inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <Upload className="w-4 h-4" />
              {cvSaving ? 'সংরক্ষণ হচ্ছে...' : cvEditingId ? 'ভিডিও পরিবর্তন সংরক্ষণ করুন' : 'ভিডিও ডেলিভারি করুন'}
            </button>
          </form>

          {/* Incoming Video Orders */}
          <div className="space-y-3">
            <h3 className="text-lg font-extrabold">ভিডিও অর্ডারসমূহ ({toBengaliDigits(orders.length)})</h3>
            {orders.map((o) => (
              <div key={o.id} className="rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-5 space-y-2.5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h4 className="text-lg font-extrabold">{o.candidateName} <span className="text-sm font-semibold text-[#006A4E]">({o.post})</span></h4>
                    <p className="text-xs text-[#555555] dark:text-[#B6C7BE] tabular-nums">
                      {o.union} {o.ward ? `, ${o.ward}` : ''} · মার্কা: {o.symbolName || o.hasSymbol || '—'} · ধরন: {o.videoType || 'প্রচার ভিডিও'} · পরিমাণ: {o.quantity}
                    </p>
                    <p className="text-sm font-bold text-[#006A4E] dark:text-[#19C37D] tabular-nums mt-0.5">
                      মোবাইল: {o.contactPhone} ({o.orderedBy || 'নিজে'})
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5 items-center">
                    {(['new', 'in_progress', 'delivered', 'cancelled'] as OrderStatus[]).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => handleOrderStatus(o.id, st)}
                        className={`rounded-full px-3 py-1.5 text-xs font-bold cursor-pointer ${
                          o.status === st ? 'bg-[#006A4E] text-white' : 'bg-black/5 dark:bg-white/5'
                        }`}
                      >
                        {st === 'new' ? 'অপেক্ষমাণ' : st === 'in_progress' ? 'তৈরি হচ্ছে' : st === 'delivered' ? 'ডেলিভারি হয়েছে' : 'বাতিল'}
                      </button>
                    ))}
                    {(o.candidateId || o.ownerUid) && (
                      <button
                        type="button"
                        onClick={() => {
                          setCvEditingId('');
                          setCvCandidateId(o.candidateId || o.ownerUid || '');
                          setCvOrderId(o.id);
                          setCvTitle(`${o.candidateName} — ${o.videoType || 'প্রচার ভিডিও'}`);
                        }}
                        className="rounded-full bg-[#E6F4EA] dark:bg-[#16372A] text-[#006A4E] dark:text-[#19C37D] px-3 py-1.5 text-xs font-bold cursor-pointer"
                      >
                        ভিডিও সংযুক্ত করুন
                      </button>
                    )}
                    <button type="button" onClick={() => handleDeleteOrder(o.id)} className="rounded-full bg-[#D32F2F]/12 text-[#D32F2F] p-2 cursor-pointer" aria-label="অর্ডার মুছুন">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                {(o.messageProblems || o.messagePromises || o.slogan) && (
                  <p className="text-xs bg-[#FFF8EC] dark:bg-[#0B1F17] p-3 rounded-xl">
                    {o.slogan ? `স্লোগান: ${o.slogan} | ` : ''}
                    {o.messageProblems ? `স্ক্রিপ্ট/নোট: ${o.messageProblems} | ` : ''}
                    {o.messagePromises ? `প্রতিশ্রুতি: ${o.messagePromises}` : ''}
                  </p>
                )}
              </div>
            ))}
            {orders.length === 0 && <p className="text-center py-6 text-[#555555]">এখনো কোনো ভিডিও অর্ডার আসেনি।</p>}
          </div>

          {/* Delivered Candidate Videos List */}
          <div className="space-y-3">
            <h3 className="text-lg font-extrabold">ডেলিভারি করা প্রার্থীর ভিডিও ({toBengaliDigits(candidateVideos.length)})</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {candidateVideos.map((cv) => (
                <div key={cv.id} className="rounded-2xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#006A4E] dark:text-[#19C37D]">{candidateNameById(cv.candidateId)}</p>
                      <p className="font-extrabold text-sm truncate">{cv.title}</p>
                      <p className="text-[11px] text-[#7A847D] truncate">{cv.videoUrl}</p>
                    </div>
                    <span className={`text-[10px] font-bold rounded-full px-2 py-0.5 shrink-0 ${cv.visibleToWorkers ? 'bg-[#E6F4EA] text-[#006A4E]' : 'bg-black/10 text-[#555555]'}`}>
                      {cv.visibleToWorkers ? 'কর্মীদের জন্য চালু' : 'বন্ধ'}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setCvEditingId(cv.id);
                        setCvCandidateId(cv.candidateId);
                        setCvOrderId(cv.orderId || '');
                        setCvTitle(cv.title);
                        setCvUrl(cv.videoUrl);
                        setCvThumb(cv.thumbnailUrl || '');
                        setCvDesc(cv.description || '');
                      }}
                      className="rounded-full bg-[#E6F4EA] dark:bg-[#16372A] text-[#006A4E] dark:text-[#19C37D] text-xs font-bold px-3 py-1.5 cursor-pointer"
                    >
                      আপডেট / বদলান
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteCandidateVideo(cv.id)}
                      className="rounded-full bg-[#D32F2F]/12 text-[#D32F2F] text-xs font-bold px-3 py-1.5 cursor-pointer"
                    >
                      মুছুন
                    </button>
                  </div>
                </div>
              ))}
              {candidateVideos.length === 0 && (
                <p className="text-sm text-[#555555] md:col-span-2 py-4">এখনো কোনো প্রচার ভিডিও ডেলিভারি করা হয়নি।</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* POSTER ORDERS TAB */}
      {tab === 'posters' && (
        <div className="space-y-4">
          <h3 className="text-lg font-extrabold">পোস্টার ডিজাইন অর্ডার ({toBengaliDigits(posterOrders.length)})</h3>
          {posterOrders.map((po) => {
            const draft = posterDrafts[po.id] ?? { title: po.designTitle || '', url: po.finalDesignUrl || '' };
            return (
              <div key={po.id} className="rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-5 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h4 className="text-lg font-extrabold">{po.candidateName}</h4>
                    <p className="text-xs text-[#555555] dark:text-[#B6C7BE] tabular-nums">
                      পরিমাণ: {po.quantity} · সাইজ/ধরন: {po.sizeType} · মোবাইল: {po.contactPhone}
                    </p>
                    {po.notes && <p className="text-xs bg-[#FFF8EC] dark:bg-[#0B1F17] p-2.5 rounded-xl mt-2">নোট: {po.notes}</p>}
                  </div>
                  <div className="flex flex-wrap gap-1.5 items-center">
                    {(['pending', 'in_progress', 'delivered', 'cancelled'] as PosterOrderStatus[]).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => handlePosterOrderStatus(po.id, st)}
                        className={`rounded-full px-3 py-1.5 text-xs font-bold cursor-pointer ${
                          po.status === st ? 'bg-[#006A4E] text-white' : 'bg-black/5 dark:bg-white/5'
                        }`}
                      >
                        {st === 'pending' ? 'অপেক্ষমাণ' : st === 'in_progress' ? 'তৈরি হচ্ছে' : st === 'delivered' ? 'ডেলিভারি হয়েছে' : 'বাতিল'}
                      </button>
                    ))}
                    <button type="button" onClick={() => handleDeletePosterOrder(po.id)} className="rounded-full bg-[#D32F2F]/12 text-[#D32F2F] p-2 cursor-pointer" aria-label="পোস্টার অর্ডার মুছুন">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-[#DCE6DE] dark:border-[#214738]">
                  <input
                    value={draft.title}
                    onChange={(e) => setPosterDrafts((prev) => ({ ...prev, [po.id]: { ...draft, title: e.target.value } }))}
                    placeholder="ডিজাইনের নাম"
                    className={inputCls}
                  />
                  <input
                    value={draft.url}
                    onChange={(e) => setPosterDrafts((prev) => ({ ...prev, [po.id]: { ...draft, url: e.target.value } }))}
                    placeholder="চূড়ান্ত পোস্টার ছবির URL / লিংক"
                    className={inputCls}
                  />
                  <button
                    type="button"
                    onClick={() => handleDeliverPoster(po)}
                    className="rounded-full bg-[#006A4E] text-white font-bold px-4 py-2 min-h-[42px] text-xs cursor-pointer"
                  >
                    পোস্টার ডেলিভারি করুন
                  </button>
                </div>
              </div>
            );
          })}
          {posterOrders.length === 0 && <p className="text-center py-8 text-[#555555]">এখনো কোনো পোস্টার অর্ডার আসেনি।</p>}
        </div>
      )}

      {/* PAYMENTS MANAGEMENT TAB */}
      {tab === 'payments' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-2xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-4">
              <p className="text-xs text-[#555555] dark:text-[#B6C7BE]">মোট বিল</p>
              <p className="text-2xl font-extrabold tabular-nums mt-1">৳ {toBengaliDigits(paymentSummary.totalAmount)}</p>
            </div>
            <div className="rounded-2xl bg-[#E6F4EA] dark:bg-[#16372A] border border-[#006A4E]/30 p-4">
              <p className="text-xs text-[#006A4E] dark:text-[#19C37D] font-bold">মোট আদায়</p>
              <p className="text-2xl font-extrabold tabular-nums text-[#006A4E] dark:text-[#19C37D] mt-1">৳ {toBengaliDigits(paymentSummary.totalPaid)}</p>
            </div>
            <div className="rounded-2xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-4">
              <p className="text-xs text-[#555555] dark:text-[#B6C7BE]">মোট বাকি</p>
              <p className="text-2xl font-extrabold tabular-nums text-[#D32F2F] dark:text-[#EF5350] mt-1">৳ {toBengaliDigits(paymentSummary.totalDue)}</p>
            </div>
            <div className="rounded-2xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-4">
              <p className="text-xs text-[#555555] dark:text-[#B6C7BE]">মোট এন্ট্রি</p>
              <p className="text-2xl font-extrabold tabular-nums mt-1">{toBengaliDigits(paymentSummary.count)}</p>
            </div>
          </div>

          <form onSubmit={handleSavePayment} className="rounded-3xl bg-white dark:bg-[#122B21] border-2 border-[#006A4E]/40 p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-lg font-extrabold flex items-center gap-2 text-[#006A4E] dark:text-[#19C37D]">
                <CreditCard className="w-5 h-5" />
                {payEditingId ? 'পেমেন্ট এন্ট্রি সম্পাদনা করুন' : 'নতুন পেমেন্ট / বিল এন্ট্রি যুক্ত করুন'}
              </h3>
              {payEditingId && (
                <button
                  type="button"
                  onClick={() => {
                    setPayEditingId('');
                    setPayOrderId('');
                    setPayTitle('');
                    setPayTotal('');
                    setPayPaid('');
                    setPayNote('');
                  }}
                  className="text-xs font-bold text-[#D32F2F] underline cursor-pointer"
                >
                  সম্পাদনা বাতিল
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <select
                required
                value={payCandidateId}
                onChange={(e) => setPayCandidateId(e.target.value)}
                className={inputCls}
              >
                <option value="">প্রার্থী নির্বাচন করুন *</option>
                {approvedCandidateAdmins.map((ca) => (
                  <option key={ca.uid} value={ca.candidateId || ca.uid}>
                    {ca.name} ({ca.union || ca.phone})
                  </option>
                ))}
              </select>
              <select
                value={payOrderType}
                onChange={(e) => setPayOrderType(e.target.value as PaymentOrderType)}
                className={inputCls}
              >
                <option value="video">ভিডিও অর্ডার</option>
                <option value="poster">পোস্টার অর্ডার</option>
                <option value="other">অন্যান্য</option>
              </select>
              <input
                required
                value={payTitle}
                onChange={(e) => setPayTitle(e.target.value)}
                placeholder="বিলের বিবরণ (যেমন: ৫টি প্রচার ভিডিও) *"
                className={inputCls}
              />
              <input
                required
                type="number"
                min={0}
                value={payTotal}
                onChange={(e) => setPayTotal(e.target.value)}
                placeholder="মোট বিল (টাকা) *"
                className={`${inputCls} tabular-nums`}
              />
              <input
                type="number"
                min={0}
                value={payPaid}
                onChange={(e) => setPayPaid(e.target.value)}
                placeholder="পরিশোধিত টাকা"
                className={`${inputCls} tabular-nums`}
              />
              <div className="min-h-[42px] rounded-xl bg-[#FFF8EC] dark:bg-[#0B1F17] border border-[#DCE6DE] dark:border-[#214738] px-3 flex items-center text-sm font-extrabold tabular-nums">
                বাকি: ৳ {toBengaliDigits(Math.max(0, (Number(payTotal) || 0) - (Number(payPaid) || 0)))}
              </div>
              <input type="date" value={payDate} onChange={(e) => setPayDate(e.target.value)} className={inputCls} />
              <select
                value={payMethod}
                onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
                className={inputCls}
              >
                <option value="বিকাশ">বিকাশ</option>
                <option value="নগদ অ্যাপ">নগদ অ্যাপ</option>
                <option value="রকেট">রকেট</option>
                <option value="নগদ">নগদ (হাতে)</option>
                <option value="ব্যাংক">ব্যাংক</option>
                <option value="অন্যান্য">অন্যান্য</option>
              </select>
              <input
                value={payOrderId}
                onChange={(e) => setPayOrderId(e.target.value)}
                placeholder="অর্ডার আইডি (ঐচ্ছিক)"
                className={inputCls}
              />
              <input
                value={payNote}
                onChange={(e) => setPayNote(e.target.value)}
                placeholder="নোট / ট্রানজেকশন নম্বর (ঐচ্ছিক)"
                className={`${inputCls} sm:col-span-2 lg:col-span-3`}
              />
            </div>
            <button
              type="submit"
              disabled={paySaving}
              className="rounded-full bg-[#006A4E] text-white font-bold px-6 py-2.5 min-h-[44px] cursor-pointer disabled:opacity-60"
            >
              {paySaving ? 'সংরক্ষণ হচ্ছে...' : payEditingId ? 'পেমেন্ট আপডেট করুন' : 'পেমেন্ট সংরক্ষণ করুন'}
            </button>
          </form>

          <div className="space-y-3">
            {payments.map((pay) => (
              <div key={pay.id} className="rounded-2xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-4 flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <p className="text-xs font-bold text-[#006A4E] dark:text-[#19C37D]">{candidateNameById(pay.candidateId)}</p>
                  <p className="font-extrabold text-base">{pay.title}</p>
                  <p className="text-xs text-[#555555] dark:text-[#B6C7BE] tabular-nums">
                    {pay.orderType === 'video' ? 'ভিডিও' : pay.orderType === 'poster' ? 'পোস্টার' : 'অন্যান্য'} · তারিখ: {pay.paymentDate} · {pay.paymentMethod}
                  </p>
                  {pay.note && <p className="text-xs text-[#7A847D]">{pay.note}</p>}
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <div className="text-right text-xs font-bold tabular-nums">
                    <p>মোট: ৳ {toBengaliDigits(pay.totalAmount)}</p>
                    <p className="text-[#006A4E] dark:text-[#19C37D]">পরিশোধ: ৳ {toBengaliDigits(pay.paidAmount)}</p>
                    <p className={pay.dueAmount > 0 ? 'text-[#D32F2F]' : 'text-[#555555]'}>বাকি: ৳ {toBengaliDigits(pay.dueAmount)}</p>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setPayEditingId(pay.id);
                        setPayCandidateId(pay.candidateId);
                        setPayOrderType(pay.orderType);
                        setPayOrderId(pay.orderId || '');
                        setPayTitle(pay.title);
                        setPayTotal(String(pay.totalAmount));
                        setPayPaid(String(pay.paidAmount));
                        setPayDate(pay.paymentDate);
                        setPayMethod(pay.paymentMethod);
                        setPayNote(pay.note || '');
                      }}
                      className="rounded-full bg-[#E6F4EA] dark:bg-[#16372A] text-[#006A4E] dark:text-[#19C37D] text-xs font-bold px-3 py-1.5 cursor-pointer"
                    >
                      সম্পাদনা
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeletePayment(pay.id)}
                      className="rounded-full bg-[#D32F2F]/12 text-[#D32F2F] p-2 cursor-pointer"
                      aria-label="পেমেন্ট মুছুন"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
            {payments.length === 0 && (
              <p className="text-center py-8 text-sm text-[#555555]">এখনো কোনো পেমেন্ট এন্ট্রি নেই।</p>
            )}
          </div>
        </div>
      )}

      {/* FULL SYSTEM BACKUP / EXPORT / RESTORE TAB */}
      {tab === 'backup' && (
        <div className="space-y-5">
          <div className="rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-5 space-y-4">
            <div className="space-y-1">
              <h3 className="text-lg font-extrabold flex items-center gap-2 text-[#006A4E] dark:text-[#19C37D]">
                <Database className="w-5 h-5" /> সম্পূর্ণ সিস্টেম ব্যাকআপ ও এক্সপোর্ট
              </h3>
              <p className="text-xs text-[#555555] dark:text-[#B6C7BE]">
                সব প্রার্থীর তথ্যসহ একটি পূর্ণাঙ্গ JSON ব্যাকআপ অথবা Excel-বান্ধব CSV ফাইল ডাউনলোড করুন।
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={backupBusy}
                onClick={handleExportSystemJson}
                className="rounded-full bg-[#006A4E] text-white font-bold px-5 py-2.5 min-h-[44px] text-sm inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
              >
                <Download className="w-4 h-4" /> {backupBusy ? 'তৈরি হচ্ছে...' : 'সম্পূর্ণ সিস্টেম JSON ব্যাকআপ'}
              </button>
              {[
                { key: 'orders' as const, label: 'ভিডিও অর্ডার CSV' },
                { key: 'posters' as const, label: 'পোস্টার অর্ডার CSV' },
                { key: 'payments' as const, label: 'পেমেন্ট হিসাব CSV' },
                { key: 'users' as const, label: 'প্রার্থী ও কর্মী CSV' },
                { key: 'voters' as const, label: 'সকল ভোটার CSV' },
              ].map((b) => (
                <button
                  key={b.key}
                  type="button"
                  disabled={backupBusy}
                  onClick={() => handleExportSystemCsv(b.key)}
                  className="rounded-full bg-[#E6F4EA] dark:bg-[#16372A] text-[#006A4E] dark:text-[#19C37D] font-bold px-4 py-2.5 min-h-[44px] text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <Download className="w-3.5 h-3.5" /> {b.label}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-5 space-y-4">
            <div className="space-y-1">
              <h3 className="text-lg font-extrabold flex items-center gap-2">
                <Upload className="w-5 h-5 text-[#006A4E] dark:text-[#19C37D]" /> JSON ব্যাকআপ রিস্টোর (লক্ষ্য প্রার্থী অনুযায়ী)
              </h3>
              <p className="text-xs text-[#555555] dark:text-[#B6C7BE]">
                একজন নির্দিষ্ট প্রার্থীর অ্যাকাউন্ট নির্বাচন করে নিরাপদে (পুরোনো তথ্য না মুছে) JSON ব্যাকআপ রিস্টোর করুন।
              </p>
            </div>
            <div className="flex flex-wrap gap-3 items-center">
              <select
                value={restoreTargetCandidateId}
                onChange={(e) => setRestoreTargetCandidateId(e.target.value)}
                className={`${inputCls} max-w-xs`}
              >
                <option value="">লক্ষ্য প্রার্থী নির্বাচন করুন *</option>
                {approvedCandidateAdmins.map((ca) => (
                  <option key={ca.uid} value={ca.candidateId || ca.uid}>
                    {ca.name} ({ca.union || ca.phone})
                  </option>
                ))}
              </select>
              <label className="inline-flex items-center gap-2 rounded-full border border-[#006A4E] text-[#006A4E] dark:text-[#19C37D] font-bold px-5 py-2.5 min-h-[44px] text-sm cursor-pointer">
                <Upload className="w-4 h-4" /> JSON ফাইল নির্বাচন করুন
                <input type="file" accept=".json,application/json" onChange={handleSelectRestoreFile} className="hidden" />
              </label>
            </div>
            {restoreErr && (
              <p className="rounded-xl bg-[#D32F2F]/10 px-3.5 py-2.5 text-sm font-bold text-[#B71C1C] dark:text-[#FF8A80]">
                {restoreErr}
              </p>
            )}
            {restorePreview && restorePreview.ok && (
              <div className="rounded-2xl bg-[#FFF8EC] dark:bg-[#0B1F17] border border-[#DCE6DE] dark:border-[#214738] p-4 space-y-3">
                <p className="text-sm font-extrabold">রিস্টোর প্রিভিউ:</p>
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
                    disabled={restoreBusy || !restoreTargetCandidateId}
                    onClick={handleConfirmSuperRestore}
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

      {/* GLOBAL NOTICE BOARD TAB */}
      {tab === 'notices' && (
        <div className="space-y-5">
          <form onSubmit={handlePostGlobalNotice} className="rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-5 space-y-3">
            <h3 className="text-lg font-extrabold flex items-center gap-2 text-[#006A4E] dark:text-[#19C37D]">
              <Megaphone className="w-5 h-5" /> সকল প্রার্থী (অ্যাডমিন)-এর জন্য গ্লোবাল নোটিশ দিন
            </h3>
            <input
              required
              value={ntTitle}
              onChange={(e) => setNtTitle(e.target.value)}
              placeholder="নোটিশের শিরোনাম *"
              className={inputCls}
            />
            <textarea
              required
              rows={3}
              value={ntBody}
              onChange={(e) => setNtBody(e.target.value)}
              placeholder="নোটিশের বিস্তারিত বার্তা লিখুন..."
              className={inputCls}
            />
            <button
              type="submit"
              disabled={ntSaving}
              className="rounded-full bg-[#006A4E] text-white font-bold px-6 py-2.5 min-h-[44px] cursor-pointer disabled:opacity-60"
            >
              {ntSaving ? 'প্রকাশ হচ্ছে...' : 'গ্লোবাল নোটিশ প্রকাশ করুন'}
            </button>
          </form>

          <div className="space-y-3">
            {globalNotices.map((nt) => (
              <div key={nt.id} className="rounded-2xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-4 flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <p className="font-extrabold text-base">{nt.title}</p>
                  <p className="text-sm text-[#333333] dark:text-[#D3DFD8] whitespace-pre-wrap">{nt.body}</p>
                  <p className="text-[11px] text-[#7A847D]">{nt.authorName} · {formatMinutesAgo(nt.createdAt)}</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteNotice(nt.id)}
                  className="rounded-full bg-[#D32F2F]/12 text-[#D32F2F] p-2 cursor-pointer shrink-0"
                  aria-label="নোটিশ মুছুন"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
            {globalNotices.length === 0 && (
              <p className="text-center py-6 text-sm text-[#555555]">এখনো কোনো গ্লোবাল নোটিশ প্রকাশ করা হয়নি।</p>
            )}
          </div>
        </div>
      )}

      {/* POSTS APPROVAL TAB */}
      {tab === 'posts' && (
        <div className="space-y-3">
          {posts.map((p) => (
            <div key={p.id} className="rounded-2xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-4 space-y-2.5">
              <div className="flex flex-wrap justify-between gap-2 text-xs font-bold">
                <span>{p.ownerName || 'প্রার্থী'} · {p.platform} · {p.scheduledFor.replace('T', ' ')}</span>
                <span className="text-[#006A4E]">{p.status}</span>
              </div>
              <p className="text-sm whitespace-pre-wrap">{p.content}</p>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => handlePostStatus(p.id, 'approved')} className="rounded-full bg-[#006A4E] text-white text-xs font-bold px-4 py-1.5 cursor-pointer">অনুমোদন দিন</button>
                <button type="button" onClick={() => handlePostStatus(p.id, 'cancelled')} className="rounded-full bg-[#D32F2F]/15 text-[#D32F2F] text-xs font-bold px-4 py-1.5 cursor-pointer">বাতিল</button>
              </div>
            </div>
          ))}
          {posts.length === 0 && <p className="text-center py-8 text-[#555555]">অনুমোদনের জন্য কোনো পোস্ট নেই।</p>}
        </div>
      )}

      {/* WORKER LIVE LOCATIONS TAB */}
      {tab === 'locations' && (
        <div className="space-y-4">
          <p className="text-xs rounded-xl bg-[#E6F4EA] dark:bg-[#16372A] px-4 py-2.5 text-[#1A1A1A] dark:text-[#E7F0EA]">
            নিরাপত্তা নোট: অ্যাডমিন বা সুপার অ্যাডমিনের লোকেশন কখনো সংগ্রহ বা দেখানো হয় না। শুধু সম্মতি দেওয়া কর্মীদের অ্যাপ খোলা + নেট + GPS চালু থাকলে লাইভ অবস্থান দেখা যায়।
          </p>
          <div className="rounded-3xl overflow-hidden border border-[#DCE6DE] dark:border-[#214738] bg-white">
            <div ref={mapElRef} className="w-full h-[360px]" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {locations.map((loc) => {
              const isLive = Boolean(loc.onDuty && loc.sharing);
              return (
                <button
                  key={loc.uid}
                  type="button"
                  onClick={() => setSelectedWorker(loc)}
                  className="rounded-2xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-4 text-left hover:border-[#006A4E] cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-bold text-base">{loc.name}</p>
                    <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${isLive ? 'bg-[#E6F4EA] text-[#006A4E]' : 'bg-black/8 dark:bg-white/10 text-[#555555] dark:text-[#B6C7BE]'}`}>
                      {isLive ? 'ডিউটি চালু (লাইভ)' : 'ডিউটি বন্ধ'}
                    </span>
                  </div>
                  <p className="text-xs text-[#555555] dark:text-[#B6C7BE] mt-1">
                    শেষ দেখা: {formatMinutesAgo(loc.updatedAt)} · {loc.area || loc.placeLabel || 'অজানা'}
                  </p>
                </button>
              );
            })}
            {locations.length === 0 && (
              <p className="sm:col-span-2 text-center py-6 text-sm text-[#555555]">
                এখনো কোনো কর্মী লোকেশন শেয়ার করেননি।
              </p>
            )}
          </div>
        </div>
      )}

      {/* SAMPLE VIDEOS EDITOR TAB */}
      {tab === 'samples' && (
        <div className="space-y-4">
          {editingSample && (
            <div className="rounded-3xl bg-white dark:bg-[#122B21] border-2 border-[#006A4E] p-5 space-y-3">
              <h3 className="font-extrabold text-lg">নমুনা সম্পাদনা: {editingSample.code}</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input value={editingSample.title} onChange={(e) => setEditingSample({ ...editingSample, title: e.target.value })} placeholder="শিরোনাম" className={inputCls} />
                <input value={editingSample.duration} onChange={(e) => setEditingSample({ ...editingSample, duration: e.target.value })} placeholder="সময় (যেমন: ০:৪৫)" className={inputCls} />
                <input value={editingSample.videoUrl || ''} onChange={(e) => setEditingSample({ ...editingSample, videoUrl: e.target.value })} placeholder="ভিডিও URL (mp4)" className={inputCls} />
                <input value={editingSample.audioUrl || ''} onChange={(e) => setEditingSample({ ...editingSample, audioUrl: e.target.value })} placeholder="অডিও URL (mp3/wav)" className={inputCls} />
              </div>
              <textarea rows={3} value={editingSample.script} onChange={(e) => setEditingSample({ ...editingSample, script: e.target.value })} placeholder="কণ্ঠের বাংলা স্ক্রিপ্ট" className={inputCls} />
              <div className="flex gap-2">
                <button type="button" onClick={handleSaveSample} className="rounded-full bg-[#006A4E] text-white font-bold px-5 py-2 cursor-pointer">সংরক্ষণ</button>
                <button type="button" onClick={() => setEditingSample(null)} className="rounded-full border border-[#DCE6DE] px-5 py-2 cursor-pointer">বাতিল</button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {samples.map((s) => (
              <div key={s.id} className="rounded-2xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-4 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#006A4E]">{s.code} · {s.category}</p>
                  <p className="text-sm font-bold truncate">{s.title}</p>
                </div>
                <button type="button" onClick={() => setEditingSample(s)} className="rounded-full bg-[#E6F4EA] dark:bg-[#16372A] text-[#006A4E] dark:text-[#19C37D] text-xs font-bold px-3.5 py-2 shrink-0 cursor-pointer">
                  বদলান
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ACTIVITY LOGS TAB */}
      {tab === 'logs' && (
        <div className="space-y-2">
          {logs.map((lg) => (
            <div key={lg.id} className="rounded-2xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] px-4 py-3 text-sm flex flex-wrap justify-between gap-2">
              <span><strong>{lg.actorName || 'ব্যবহারকারী'}</strong> — {lg.action}</span>
              <span className="text-xs text-[#555555]">{formatMinutesAgo(lg.createdAt)}</span>
            </div>
          ))}
          {logs.length === 0 && <p className="text-center py-8 text-[#555555]">কোনো কার্যকলাপ লগ নেই।</p>}
        </div>
      )}
    </div>
  );
}
