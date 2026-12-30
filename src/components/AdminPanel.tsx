import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  AlertTriangle,
  Mail,
  Phone,
  CalendarClock,
  Wallet,
  ClipboardList,
  ShieldAlert,
  Smartphone,
  Sparkles,
  Camera,
} from 'lucide-react';
import { DeviceApprovalsPanel } from './DeviceBinding';
import { PosterStudio } from './PosterStudio';
import { WorkerLiveMonitor } from './WorkerLiveMonitor';
import { TabPanel } from './MotionPrimitives';
import { auth, refreshAuthVerification, resendVerificationEmail } from '../lib/firebase';
import { useLanguage } from '../lib/i18n';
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
  subscribeAllOrders,
  subscribeAllPayments,
  subscribeAllPosterOrders,
  subscribeAllUsers,
  subscribeRegistrationRequests,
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
  ALL_PERMISSIONS,
  EMPTY_PERMISSIONS,
  computePaymentSummary,
  formatRequestDateBn,
  getEffectiveRole,
  getRoleLabelBn,
  getStatusLabelBn,
  isMasterAdminEmail,
  mergePendingRegistrations,
  toBengaliDigits,
  toSortableTimestampMs,
} from '../utils/electionMath';
import {
  buildBackupPayload,
  downloadTextFile,
  toCsvString,
  validateBackupRestorePayload,
  type ValidatedRestoreResult,
} from '../utils/backupHelpers';

export type AdminTab =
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
  | 'devices'
  | 'studio'
  | 'live_camera'
  | 'logs';

const inputCls =
  'w-full min-h-[44px] rounded-xl border border-[#E0E7E2] dark:border-[#1D3B2E] bg-[#FAF8F4] dark:bg-[#0B1B15] px-3.5 py-2 text-sm text-[#132019] dark:text-[#EFF5F1] focus:outline-none focus:ring-2 focus:ring-[#006A4E] dark:focus:ring-[#18C37D]';

function formatRelativeBn(ts: unknown): string {
  const ms = toSortableTimestampMs(ts);
  if (!ms) return 'তারিখ অজানা';
  const diffMin = Math.max(0, Math.round((Date.now() - ms) / 60000));
  if (diffMin < 1) return 'এইমাত্র';
  if (diffMin < 60) return `${toBengaliDigits(diffMin)} মিনিট আগে`;
  const hrs = Math.round(diffMin / 60);
  if (hrs < 24) return `${toBengaliDigits(hrs)} ঘণ্টা আগে`;
  return `${toBengaliDigits(Math.round(hrs / 24))} দিন আগে`;
}

function formatReadableErrorBn(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('permission-denied') || raw.includes('Missing or insufficient permissions')) {
    return 'অনুমতি পাওয়া যায়নি (permission-denied)। যাচাই করুন যে আপনি ভেরিফায়েড jolchobisetabganj@gmail.com অ্যাকাউন্ট দিয়ে লগইন আছেন।';
  }
  if (raw.includes('failed-precondition') || raw.includes('index')) {
    return 'ডাটাবেস ইনডেক্স বা কোয়েরি ত্রুটি (failed-precondition)।';
  }
  if (raw.includes('unavailable') || raw.includes('offline') || raw.includes('network')) {
    return 'ইন্টারনেট বা সার্ভার সংযোগে সমস্যা হয়েছে।';
  }
  return raw.slice(0, 180);
}

function formatLocationLine(req: RegistrationRequestRecord): string {
  const parts = [
    req.union ? `ইউনিয়ন/পৌরসভা: ${req.union}` : '',
    req.ward ? `ওয়ার্ড ${req.ward}` : '',
    req.upazila ? `উপজেলা: ${req.upazila}` : '',
    req.district ? `জেলা: ${req.district}` : '',
  ].filter(Boolean);
  return parts.join(' · ');
}

export function AdminPanel({
  currentUser,
  samples,
  onSamplesChanged,
  activeTab,
  onTabChange,
  hideSidebar = false,
}: {
  currentUser: AppUserProfile;
  samples: SampleVideoItem[];
  onSamplesChanged: () => void;
  activeTab?: AdminTab;
  onTabChange?: (next: AdminTab) => void;
  hideSidebar?: boolean;
}) {
  const { t, n } = useLanguage();
  const [internalTab, setInternalTab] = useState<AdminTab>('overview');
  const tab = activeTab ?? internalTab;
  const setTab = (next: AdminTab) => {
    setInternalTab(next);
    onTabChange?.(next);
  };
  const [users, setUsers] = useState<AppUserProfile[]>([]);
  const [rawRequests, setRawRequests] = useState<RegistrationRequestRecord[]>([]);
  const [orders, setOrders] = useState<VideoOrder[]>([]);
  const [candidateVideos, setCandidateVideos] = useState<CandidateVideoRecord[]>([]);
  const [posterOrders, setPosterOrders] = useState<PosterOrderRecord[]>([]);
  const [globalNotices, setGlobalNotices] = useState<NoticeRecord[]>([]);
  const [posts, setPosts] = useState<ScheduledPostRecord[]>([]);
  const [locations, setLocations] = useState<WorkerLocationRecord[]>([]);
  const [logs, setLogs] = useState<ActivityLogRecord[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);

  const [loadErrors, setLoadErrors] = useState<Record<string, string>>({});
  const [loadingSecondary, setLoadingSecondary] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);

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

  const setSectionError = useCallback((sectionKey: string, err: unknown | null) => {
    setLoadErrors((prev) => {
      if (!err) {
        if (!(sectionKey in prev)) return prev;
        const next = { ...prev };
        delete next[sectionKey];
        return next;
      }
      return { ...prev, [sectionKey]: formatReadableErrorBn(err) };
    });
  }, []);

  const loadSecondary = useCallback(async () => {
    setLoadingSecondary(true);
    try {
      const results = await Promise.allSettled([
        superAdminFetchAllCandidateVideos(),
        fetchGlobalNotices(),
        adminFetchAllPosts(),
        adminFetchWorkerLocations(),
        adminFetchActivityLogs(),
      ]);
      const [cv, gn, p, l, lg] = results;

      if (cv.status === 'fulfilled') {
        setCandidateVideos(cv.value);
        setSectionError('candidateVideos', null);
      } else {
        setSectionError('candidateVideos', cv.reason);
      }

      if (gn.status === 'fulfilled') {
        setGlobalNotices(gn.value);
        setSectionError('notices', null);
      } else {
        setSectionError('notices', gn.reason);
      }

      if (p.status === 'fulfilled') {
        setPosts(p.value);
        setSectionError('posts', null);
      } else {
        setSectionError('posts', p.reason);
      }

      if (l.status === 'fulfilled') {
        setLocations(l.value);
        setSectionError('locations', null);
      } else {
        setSectionError('locations', l.reason);
      }

      if (lg.status === 'fulfilled') {
        setLogs(lg.value);
        setSectionError('logs', null);
      } else {
        setSectionError('logs', lg.reason);
      }
      setLastSyncedAt(new Date());
    } finally {
      setLoadingSecondary(false);
    }
  }, [setSectionError]);

  const manualRefresh = useCallback(async () => {
    setErrorMsg(null);
    setLoadingSecondary(true);
    try {
      const [rq, u, o, po, pays] = await Promise.allSettled([
        superAdminFetchRegistrationRequests(),
        adminFetchAllUsers(),
        adminFetchAllOrders(),
        superAdminFetchAllPosterOrders(),
        superAdminFetchAllPayments(),
      ]);
      if (rq.status === 'fulfilled') {
        setRawRequests(rq.value);
        setSectionError('registrationRequests', null);
      } else {
        setSectionError('registrationRequests', rq.reason);
      }
      if (u.status === 'fulfilled') {
        setUsers(u.value);
        setSectionError('users', null);
      } else {
        setSectionError('users', u.reason);
      }
      if (o.status === 'fulfilled') {
        setOrders(o.value);
        setSectionError('orders', null);
      } else {
        setSectionError('orders', o.reason);
      }
      if (po.status === 'fulfilled') {
        setPosterOrders(po.value);
        setSectionError('posterOrders', null);
      } else {
        setSectionError('posterOrders', po.reason);
      }
      if (pays.status === 'fulfilled') {
        setPayments(pays.value);
        setSectionError('payments', null);
      } else {
        setSectionError('payments', pays.reason);
      }
      await loadSecondary();
    } finally {
      setLoadingSecondary(false);
    }
  }, [loadSecondary, setSectionError]);

  // Real-time listeners for critical Super Admin collections (registrationRequests, users, orders, posterOrders, payments)
  useEffect(() => {
    if (!currentUser?.uid) return;
    const unsubs = [
      subscribeRegistrationRequests(
        (rows) => {
          setRawRequests(rows);
          setSectionError('registrationRequests', null);
          setLastSyncedAt(new Date());
        },
        (err) => setSectionError('registrationRequests', err),
      ),
      subscribeAllUsers(
        (rows) => {
          setUsers(rows);
          setSectionError('users', null);
          setLastSyncedAt(new Date());
        },
        (err) => setSectionError('users', err),
      ),
      subscribeAllOrders(
        (rows) => {
          setOrders(rows);
          setSectionError('orders', null);
          setLastSyncedAt(new Date());
        },
        (err) => setSectionError('orders', err),
      ),
      subscribeAllPosterOrders(
        (rows) => {
          setPosterOrders(rows);
          setSectionError('posterOrders', null);
          setLastSyncedAt(new Date());
        },
        (err) => setSectionError('posterOrders', err),
      ),
      subscribeAllPayments(
        (rows) => {
          setPayments(rows);
          setSectionError('payments', null);
          setLastSyncedAt(new Date());
        },
        (err) => setSectionError('payments', err),
      ),
    ];
    loadSecondary();
    return () => {
      for (const unsub of unsubs) unsub();
    };
  }, [currentUser?.uid, loadSecondary, setSectionError]);

  // Auto-refresh live worker locations only while on locations tab
  useEffect(() => {
    if (tab !== 'locations') return;
    const t = window.setInterval(() => {
      adminFetchWorkerLocations()
        .then((rows) => {
          setLocations(rows);
          setSectionError('locations', null);
        })
        .catch((err) => setSectionError('locations', err));
    }, 15000);
    return () => window.clearInterval(t);
  }, [tab, setSectionError]);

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

  // Merge live registrationRequests with any pending candidates from users collection as a fallback
  const { allRequests: requests, pendingRequests } = useMemo(
    () => mergePendingRegistrations(rawRequests, users),
    [rawRequests, users],
  );
  const visibleRequests = requestFilter === 'pending' ? pendingRequests : requests;

  const approvedCandidateAdmins = users.filter((u) => getEffectiveRole(u) === 'admin' && u.status === 'approved');
  const candidateAdminsCount = approvedCandidateAdmins.length;
  const workersCount = users.filter((u) => getEffectiveRole(u) === 'worker').length;
  const totalUsersCount = users.length;
  const totalOrdersCount = orders.length + posterOrders.length;
  const pendingVideoOrdersCount = orders.filter((o) => o.status === 'new').length;
  const pendingPosterOrdersCount = posterOrders.filter((p) => p.status === 'pending').length;
  const paymentSummary = computePaymentSummary(payments);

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

  const emailUnverified = Boolean(auth.currentUser && !auth.currentUser.emailVerified);
  const sectionLabelsBn: Record<string, string> = {
    registrationRequests: 'নিবন্ধনের অনুরোধ',
    users: 'প্রার্থী/ব্যবহারকারী তালিকা',
    orders: 'ভিডিও অর্ডার',
    posterOrders: 'পোস্টার অর্ডার',
    payments: 'পেমেন্ট হিসাব',
    candidateVideos: 'ডেলিভারি করা ভিডিও',
    notices: 'গ্লোবাল নোটিশ',
    posts: 'পোস্ট অনুমোদন',
    locations: 'কর্মী লোকেশন',
    logs: 'কার্যকলাপ লগ',
  };
  const errorEntries = Object.entries(loadErrors);

  const candidateNameById = (cid: string) =>
    users.find((u) => u.uid === cid || u.candidateId === cid)?.name || 'অজানা প্রার্থী';

  const handleApproveRequest = async (req: RegistrationRequestRecord) => {
    setActionBusyId(req.id);
    setErrorMsg(null);
    setBusyMsg(null);
    try {
      await superAdminApproveCandidateRequest({
        request: req,
        approverUid: currentUser.uid,
        approverName: currentUser.name || 'সুপার অ্যাডমিন',
        assignedUnion: req.union,
        assignedWard: req.ward,
      });
      setBusyMsg(`${req.name} প্রার্থী (অ্যাডমিন) হিসেবে অনুমোদিত হয়েছেন।`);
      await loadSecondary();
    } catch (err) {
      setErrorMsg(`অনুমোদন সম্পন্ন করা যায়নি: ${formatReadableErrorBn(err)}`);
    } finally {
      setActionBusyId(null);
    }
  };

  const handleRejectRequest = async (req: RegistrationRequestRecord) => {
    setActionBusyId(req.id);
    setErrorMsg(null);
    setBusyMsg(null);
    try {
      await superAdminRejectCandidateRequest({
        request: req,
        approverUid: currentUser.uid,
        approverName: currentUser.name || 'সুপার অ্যাডমিন',
        reviewNote: rejectNotes[req.id] || '',
      });
      setBusyMsg(`${req.name}-এর আবেদন বাতিল করা হয়েছে।`);
      await loadSecondary();
    } catch (err) {
      setErrorMsg(`বাতিল করা যায়নি: ${formatReadableErrorBn(err)}`);
    } finally {
      setActionBusyId(null);
    }
  };

  const handleUserStatus = async (u: AppUserProfile, status: AppUserProfile['status']) => {
    if (isMasterAdminEmail(u.email)) return;
    setErrorMsg(null);
    try {
      await adminUpdateUser(
        u.uid,
        {
          status,
          ...(status === 'approved' && (u.role === 'user' || u.status === 'pending')
            ? {
                role: u.role === 'worker' ? 'worker' : 'admin',
                candidateId: u.role === 'worker' ? u.candidateId || u.uid : u.uid,
                ownerAdminId: u.role === 'worker' ? u.ownerAdminId || u.candidateId || u.uid : u.uid,
                approvedBy: currentUser.uid,
                permissions: { ...ALL_PERMISSIONS },
              }
            : {}),
        },
        {
          actorUid: currentUser.uid,
          actorName: currentUser.name || 'সুপার অ্যাডমিন',
          action: `ব্যবহারকারীর অবস্থা পরিবর্তন (${getStatusLabelBn(status)}): ${u.name}`,
          category: 'role_status',
        },
      );
      setBusyMsg(`${u.name}-এর অ্যাকাউন্ট অবস্থা আপডেট হয়েছে।`);
    } catch (err) {
      setErrorMsg(`অবস্থা আপডেট করা যায়নি: ${formatReadableErrorBn(err)}`);
    }
  };

  const handleTogglePermission = async (u: AppUserProfile, key: FeatureKey) => {
    if (isMasterAdminEmail(u.email)) return;
    const enabled = !u.permissions?.[key];
    const next = { ...u.permissions, [key]: enabled };
    try {
      await adminUpdateUser(
        u.uid,
        { permissions: next },
        {
          actorUid: currentUser.uid,
          actorName: currentUser.name || 'সুপার অ্যাডমিন',
          action: `সুবিধা ${enabled ? 'চালু' : 'বন্ধ'} (${key}): ${u.name}`,
          category: 'permission',
        },
      );
      setUsers((prev) => prev.map((x) => (x.uid === u.uid ? { ...x, permissions: next } : x)));
    } catch (err) {
      setErrorMsg(`সুবিধা আপডেট করা যায়নি: ${formatReadableErrorBn(err)}`);
    }
  };

  const handleBulkPerms = async (u: AppUserProfile, enableAll: boolean) => {
    if (isMasterAdminEmail(u.email)) return;
    const next = enableAll ? { ...ALL_PERMISSIONS } : { ...EMPTY_PERMISSIONS };
    try {
      await adminUpdateUser(
        u.uid,
        { permissions: next },
        {
          actorUid: currentUser.uid,
          actorName: currentUser.name || 'সুপার অ্যাডমিন',
          action: `সব সুবিধা ${enableAll ? 'চালু' : 'বন্ধ'}: ${u.name}`,
          category: 'permission',
        },
      );
      setUsers((prev) => prev.map((x) => (x.uid === u.uid ? { ...x, permissions: next } : x)));
    } catch (err) {
      setErrorMsg(`সুবিধা আপডেট করা যায়নি: ${formatReadableErrorBn(err)}`);
    }
  };

  const handleDeleteUser = async (u: AppUserProfile) => {
    if (isMasterAdminEmail(u.email)) return;
    try {
      await adminDeleteDoc('users', u.uid, {
        actorUid: currentUser.uid,
        actorName: currentUser.name || 'সুপার অ্যাডমিন',
        action: `ব্যবহারকারী মুছে ফেলা হয়েছে: ${u.name}`,
      });
      setBusyMsg(`${u.name} মুছে ফেলা হয়েছে।`);
    } catch (err) {
      setErrorMsg(`মুছে ফেলা যায়নি: ${formatReadableErrorBn(err)}`);
    }
  };

  const handleOrderStatus = async (orderId: string, status: OrderStatus) => {
    try {
      await adminUpdateOrderStatus(orderId, status);
    } catch (err) {
      setErrorMsg(`অর্ডার অবস্থা আপডেট করা যায়নি: ${formatReadableErrorBn(err)}`);
    }
  };

  const handleDeleteOrder = async (orderId: string) => {
    try {
      await adminDeleteDoc('orders', orderId, {
        actorUid: currentUser.uid,
        actorName: currentUser.name || 'সুপার অ্যাডমিন',
        action: `ভিডিও অর্ডার মুছে ফেলা হয়েছে (${orderId.slice(0, 14)})`,
      });
    } catch (err) {
      setErrorMsg(`অর্ডার মুছে ফেলা যায়নি: ${formatReadableErrorBn(err)}`);
    }
  };

  const handlePostStatus = async (postId: string, status: ScheduledPostRecord['status']) => {
    try {
      await updateScheduledPostStatus(postId, status);
      await loadSecondary();
    } catch (err) {
      setErrorMsg(`পোস্ট আপডেট করা যায়নি: ${formatReadableErrorBn(err)}`);
    }
  };

  const handleSaveSample = async () => {
    if (!editingSample) return;
    try {
      await saveSampleVideoAdmin(editingSample);
      setEditingSample(null);
      setBusyMsg('নমুনা ভিডিও আপডেট হয়েছে।');
      onSamplesChanged();
    } catch (err) {
      setErrorMsg(`নমুনা ভিডিও সংরক্ষণ করা যায়নি: ${formatReadableErrorBn(err)}`);
    }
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
      await loadSecondary();
    } catch (err) {
      setErrorMsg(`ভিডিও ডেলিভারি করা যায়নি: ${formatReadableErrorBn(err)}`);
    } finally {
      setCvSaving(false);
    }
  };

  const handleDeleteCandidateVideo = async (videoId: string) => {
    try {
      await adminDeleteDoc('candidateVideos', videoId, {
        actorUid: currentUser.uid,
        actorName: currentUser.name || 'সুপার অ্যাডমিন',
        action: `ডেলিভারি ভিডিও মুছে ফেলা হয়েছে (${videoId.slice(0, 14)})`,
      });
      setBusyMsg('ডেলিভারি করা ভিডিও মুছে ফেলা হয়েছে।');
      await loadSecondary();
    } catch (err) {
      setErrorMsg(`ভিডিও মুছে ফেলা যায়নি: ${formatReadableErrorBn(err)}`);
    }
  };

  const handlePosterOrderStatus = async (orderId: string, status: PosterOrderStatus) => {
    try {
      await superAdminUpdatePosterOrder(orderId, { status });
      setBusyMsg('পোস্টার অর্ডারের অবস্থা আপডেট হয়েছে।');
    } catch (err) {
      setErrorMsg(`পোস্টার অর্ডার আপডেট করা যায়নি: ${formatReadableErrorBn(err)}`);
    }
  };

  const handleDeliverPoster = async (po: PosterOrderRecord) => {
    const draft = posterDrafts[po.id] ?? { title: po.designTitle || '', url: po.finalDesignUrl || '' };
    if (!draft.url.trim()) {
      setErrorMsg('ডেলিভারির জন্য পোস্টার ডিজাইনের লিংক দিন।');
      return;
    }
    setErrorMsg(null);
    try {
      await superAdminUpdatePosterOrder(po.id, {
        status: 'delivered',
        designTitle: (draft.title || `${po.candidateName} পোস্টার`).slice(0, 140),
        finalDesignUrl: draft.url.trim().slice(0, 500),
      });
      setBusyMsg(`${po.candidateName}-এর পোস্টার ডিজাইন ডেলিভারি করা হয়েছে।`);
    } catch (err) {
      setErrorMsg(`পোস্টার ডেলিভারি করা যায়নি: ${formatReadableErrorBn(err)}`);
    }
  };

  const handleDeletePosterOrder = async (orderId: string) => {
    try {
      await adminDeleteDoc('posterOrders', orderId, {
        actorUid: currentUser.uid,
        actorName: currentUser.name || 'সুপার অ্যাডমিন',
        action: `পোস্টার অর্ডার মুছে ফেলা হয়েছে (${orderId.slice(0, 14)})`,
      });
      setBusyMsg('পোস্টার অর্ডার মুছে ফেলা হয়েছে।');
    } catch (err) {
      setErrorMsg(`পোস্টার অর্ডার মুছে ফেলা যায়নি: ${formatReadableErrorBn(err)}`);
    }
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
      await loadSecondary();
    } catch (err) {
      setErrorMsg(`নোটিশ প্রকাশ করা যায়নি: ${formatReadableErrorBn(err)}`);
    } finally {
      setNtSaving(false);
    }
  };

  const handleDeleteNotice = async (id: string) => {
    try {
      await adminDeleteDoc('notices', id, {
        actorUid: currentUser.uid,
        actorName: currentUser.name || 'সুপার অ্যাডমিন',
        action: `গ্লোবাল নোটিশ মুছে ফেলা হয়েছে (${id.slice(0, 14)})`,
      });
      setBusyMsg('নোটিশ মুছে ফেলা হয়েছে।');
      await loadSecondary();
    } catch (err) {
      setErrorMsg(`নোটিশ মুছে ফেলা যায়নি: ${formatReadableErrorBn(err)}`);
    }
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
    } catch (err) {
      setErrorMsg(`পেমেন্ট সংরক্ষণ করা যায়নি: ${formatReadableErrorBn(err)}`);
    } finally {
      setPaySaving(false);
    }
  };

  const handleDeletePayment = async (id: string) => {
    try {
      await adminDeleteDoc('payments', id, {
        actorUid: currentUser.uid,
        actorName: currentUser.name || 'সুপার অ্যাডমিন',
        action: `পেমেন্ট এন্ট্রি মুছে ফেলা হয়েছে (${id.slice(0, 14)})`,
      });
      setBusyMsg('পেমেন্ট এন্ট্রি মুছে ফেলা হয়েছে।');
    } catch (err) {
      setErrorMsg(`পেমেন্ট মুছে ফেলা যায়নি: ${formatReadableErrorBn(err)}`);
    }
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
    } catch (err) {
      setErrorMsg(`ব্যাকআপ তৈরি করা যায়নি: ${formatReadableErrorBn(err)}`);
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
    } catch (err) {
      setErrorMsg(`CSV তৈরি করা যায়নি: ${formatReadableErrorBn(err)}`);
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
    } catch (err) {
      setRestoreErr(`রিস্টোর সম্পন্ন করা যায়নি: ${formatReadableErrorBn(err)}`);
    } finally {
      setRestoreBusy(false);
    }
  };

  const renderPendingCard = (req: RegistrationRequestRecord, compact = false) => {
    const locationLine = formatLocationLine(req);
    return (
      <div
        key={req.id}
        className={`rounded-2xl border p-4 sm:p-5 space-y-3 transition ${
          compact
            ? 'bg-white dark:bg-[#0B1F17] border-[#F2A900]/60 shadow-sm'
            : 'bg-white dark:bg-[#122B21] border-[#DCE6DE] dark:border-[#214738]'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
          <div className="space-y-1.5 min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="text-lg font-extrabold text-[#1A1A1A] dark:text-white break-words">
                {req.name}
              </h4>
              <span className="inline-flex items-center rounded-md bg-[#E6F4EA] dark:bg-[#16372A] px-2.5 py-0.5 text-[11px] font-bold text-[#006A4E] dark:text-[#19C37D]">
                {req.post || 'প্রার্থী (অ্যাডমিন)'}
              </span>
              <span
                className={`inline-flex items-center rounded-md px-2.5 py-0.5 text-[11px] font-bold ${
                  req.status === 'approved'
                    ? 'bg-[#006A4E] text-white'
                    : req.status === 'rejected'
                      ? 'bg-[#D32F2F]/12 text-[#D32F2F]'
                      : 'bg-[#F2A900]/25 text-[#6D4C00] dark:text-[#F5B82E]'
                }`}
              >
                {getStatusLabelBn(req.status)}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-xs text-[#3F4A43] dark:text-[#C4D3CB]">
              <p className="inline-flex items-center gap-1.5 min-w-0 break-all">
                <Mail className="w-3.5 h-3.5 text-[#006A4E] dark:text-[#19C37D] shrink-0" />
                <span className="min-w-0 break-all">{req.email || 'ইমেইল নেই'}</span>
              </p>
              <p className="inline-flex items-center gap-1.5 tabular-nums">
                <Phone className="w-3.5 h-3.5 text-[#006A4E] dark:text-[#19C37D] shrink-0" />
                <span>{req.phone || 'মোবাইল উল্লেখ নেই'}</span>
              </p>
              {locationLine && (
                <p className="inline-flex items-center gap-1.5 sm:col-span-2">
                  <MapPin className="w-3.5 h-3.5 text-[#006A4E] dark:text-[#19C37D] shrink-0" />
                  <span>{locationLine}</span>
                </p>
              )}
              <p className="inline-flex items-center gap-1.5 sm:col-span-2 text-[#5D6A62] dark:text-[#9EB0A6]">
                <CalendarClock className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {formatRequestDateBn(req.createdAt)} · {formatRelativeBn(req.createdAt)}
                </span>
              </p>
            </div>
          </div>

          {req.status === 'pending' && (
            <div className="flex flex-col sm:flex-row gap-2 shrink-0 w-full sm:w-auto">
              <button
                type="button"
                disabled={actionBusyId === req.id}
                onClick={() => handleApproveRequest(req)}
                className="w-full sm:w-auto justify-center rounded-xl bg-[#006A4E] hover:bg-[#00553E] text-white text-sm font-extrabold px-5 py-2.5 min-h-[44px] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 transition"
              >
                <UserCheck className="w-4 h-4" />
                {actionBusyId === req.id ? 'অপেক্ষা করুন...' : 'অনুমোদন দিন'}
              </button>
              <button
                type="button"
                disabled={actionBusyId === req.id}
                onClick={() => handleRejectRequest(req)}
                className="w-full sm:w-auto justify-center rounded-xl border border-[#D32F2F]/40 bg-[#D32F2F]/10 hover:bg-[#D32F2F]/15 text-[#B71C1C] dark:text-[#FF8A80] text-sm font-extrabold px-5 py-2.5 min-h-[44px] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 transition"
              >
                <XCircle className="w-4 h-4" />
                বাতিল করুন
              </button>
            </div>
          )}
        </div>

        {req.status === 'pending' && !compact && (
          <input
            value={rejectNotes[req.id] || ''}
            onChange={(e) => setRejectNotes((prev) => ({ ...prev, [req.id]: e.target.value }))}
            placeholder="বাতিল করলে কারণ লিখুন (ঐচ্ছিক)"
            className={inputCls}
          />
        )}
        {req.reviewNote && (
          <p className="text-xs text-[#B71C1C] dark:text-[#FF8A80] bg-[#D32F2F]/8 rounded-xl px-3 py-2">
            মন্তব্য: {req.reviewNote}
          </p>
        )}
      </div>
    );
  };

  const navTabs: Array<{ id: AdminTab; label: string; icon: typeof LayoutDashboard; badge?: number; urgent?: boolean }> = [
    { id: 'overview', label: t('ওভারভিউ', 'Overview'), icon: LayoutDashboard },
    { id: 'requests', label: t('নিবন্ধনের অনুরোধ', 'Registration Requests'), icon: Bell, badge: pendingRequests.length, urgent: pendingRequests.length > 0 },
    { id: 'users', label: t('প্রার্থী তালিকা', 'Candidates'), icon: Users, badge: totalUsersCount > 0 ? totalUsersCount : undefined },
    { id: 'orders', label: t('অর্ডার', 'Video Orders'), icon: Video, badge: pendingVideoOrdersCount > 0 ? pendingVideoOrdersCount : undefined, urgent: pendingVideoOrdersCount > 0 },
    { id: 'posters', label: t('পোস্টার অর্ডার', 'Poster Orders'), icon: Image, badge: pendingPosterOrdersCount > 0 ? pendingPosterOrdersCount : undefined, urgent: pendingPosterOrdersCount > 0 },
    { id: 'payments', label: t('পেমেন্ট', 'Payments'), icon: CreditCard },
    { id: 'backup', label: t('ব্যাকআপ / এক্সপোর্ট', 'Backup / Export'), icon: Database },
    { id: 'notices', label: t('গ্লোবাল নোটিশ', 'Global Notices'), icon: Megaphone },
    { id: 'posts', label: t('পোস্ট অনুমোদন', 'Post Approvals'), icon: CheckCircle2 },
    { id: 'locations', label: t('কর্মী লোকেশন', 'Worker Locations'), icon: MapPin },
    { id: 'live_camera', label: t('কর্মী লাইভ ক্যামেরা', 'Worker Live Camera'), icon: Camera },
    { id: 'samples', label: t('নমুনা ভিডিও', 'Sample Videos'), icon: Video },
    { id: 'devices', label: t('ডিভাইস অনুমোদন', 'Device Approvals'), icon: Smartphone },
    { id: 'studio', label: t('পোস্টার স্টুডিও', 'Poster Studio'), icon: Sparkles },
    { id: 'logs', label: t('কার্যকলাপ লগ', 'Activity Logs'), icon: ClipboardList },
  ];

  return (
    <div className="space-y-5 overflow-x-hidden">
      {/* CIVIC HEADER */}
      <div className="rounded-2xl bg-white dark:bg-[#0F241C] border border-[#E0E7E2] dark:border-[#1D3B2E] p-5 sm:p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="inline-flex items-center gap-1.5 rounded-md bg-[#D99400]/15 text-[#8C6200] dark:bg-[#F5B82E]/15 dark:text-[#F5B82E] px-2.5 py-1 text-xs font-extrabold">
              <Crown className="w-3.5 h-3.5" /> {t('সুপার অ্যাডমিন', 'Super Admin')}
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight leading-snug text-[#132019] dark:text-[#EFF5F1]">
              {t('সুপার অ্যাডমিন ড্যাশবোর্ড', 'Super Admin Dashboard')}
            </h1>
            <p className="text-xs sm:text-sm text-[#56695F] dark:text-[#9DB2A6] break-all">
              {currentUser.name || t('সুপার অ্যাডমিন', 'Super Admin')} · {currentUser.email || auth.currentUser?.email || ''}
            </p>
            {lastSyncedAt && (
              <p className="text-[11px] text-[#006A4E] dark:text-[#18C37D] font-semibold">
                {t('সর্বশেষ আপডেট:', 'Last updated:')} {formatRequestDateBn(lastSyncedAt)}
              </p>
            )}
          </div>
          <button
            type="button"
            disabled={loadingSecondary}
            onClick={manualRefresh}
            className="w-full sm:w-auto justify-center rounded-xl bg-[#006A4E] hover:bg-[#00553E] dark:bg-[#18C37D] dark:text-[#081711] dark:hover:bg-[#14A96C] text-white font-bold px-5 py-2.5 min-h-[44px] inline-flex items-center gap-2 cursor-pointer disabled:opacity-60 transition shrink-0"
          >
            <RefreshCw className={`w-4 h-4 ${loadingSecondary ? 'animate-spin' : ''}`} />
            {loadingSecondary ? t('রিফ্রেশ হচ্ছে...', 'Refreshing...') : t('রিফ্রেশ করুন', 'Refresh')}
          </button>
        </div>
      </div>

      {/* EMAIL VERIFICATION WARNING (if signed in via unverified email/password) */}
      {emailUnverified && (
        <div className="rounded-2xl bg-[#F2A900]/20 border border-[#F2A900] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm text-[#4A3500] dark:text-[#FFE082]">
          <div className="flex items-start gap-3 min-w-0">
            <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5 text-[#9A6B00] dark:text-[#F5B82E]" />
            <div className="space-y-0.5 min-w-0">
              <p className="font-extrabold">ইমেইল যাচাই করুন</p>
              <p className="text-xs leading-relaxed">
                সার্ভার নিরাপত্তা নিয়মের কারণে লাইভ ডাটা দেখতে ও অনুমোদন করতে আপনার ইমেইল ({auth.currentUser?.email}) ভেরিফাই করা থাকা প্রয়োজন। Google লগইনে এটি স্বয়ংক্রিয়ভাবে সম্পন্ন হয়।
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <button
              type="button"
              onClick={async () => {
                try {
                  await resendVerificationEmail();
                  setBusyMsg('যাচাইকরণ ইমেইল পাঠানো হয়েছে। ইনবক্স অথবা স্প্যাম ফোল্ডার দেখুন।');
                } catch {
                  setErrorMsg('যাচাইকরণ ইমেইল পাঠানো যায়নি। কিছুক্ষণ পর আবার চেষ্টা করুন।');
                }
              }}
              className="rounded-xl bg-[#9A6B00] text-white text-xs font-bold px-3.5 py-2 min-h-[36px] cursor-pointer"
            >
              যাচাই লিংক পাঠান
            </button>
            <button
              type="button"
              onClick={async () => {
                const ok = await refreshAuthVerification();
                if (ok) {
                  setBusyMsg('ইমেইল যাচাই সম্পন্ন হয়েছে — তথ্য রিফ্রেশ হচ্ছে।');
                  await manualRefresh();
                } else {
                  setErrorMsg('এখনো যাচাই সম্পন্ন হয়নি। ইমেইলের লিংকে ক্লিক করে আবার চেষ্টা করুন।');
                }
              }}
              className="rounded-xl border border-[#9A6B00] text-[#4A3500] dark:text-[#FFE082] text-xs font-bold px-3.5 py-2 min-h-[36px] cursor-pointer"
            >
              রিফ্রেশ
            </button>
          </div>
        </div>
      )}

      {/* LOAD ERRORS BANNER (Never silently show empty) */}
      {errorEntries.length > 0 && (
        <div className="rounded-2xl bg-[#D32F2F]/10 border border-[#D32F2F]/40 p-4 space-y-2 text-[#7F1D1D] dark:text-[#FFCDD2]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-extrabold text-sm inline-flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              কিছু তথ্য লোড করতে সমস্যা হয়েছে
            </p>
            <button
              type="button"
              onClick={manualRefresh}
              className="rounded-lg bg-[#D32F2F] text-white text-xs font-bold px-3 py-1.5 min-h-[34px] cursor-pointer"
            >
              পুনরায় চেষ্টা করুন
            </button>
          </div>
          <ul className="space-y-1 text-xs">
            {errorEntries.map(([key, msg]) => (
              <li key={key} className="break-words">
                <strong>{sectionLabelsBn[key] || key}:</strong> {msg}
              </li>
            ))}
          </ul>
        </div>
      )}

      {busyMsg && (
        <div className="rounded-2xl bg-[#E6F4EA] dark:bg-[#16372A] border border-[#006A4E]/30 px-4 py-3 text-sm font-bold text-[#006A4E] dark:text-[#19C37D] flex items-center justify-between gap-2">
          <span>{busyMsg}</span>
          <button type="button" onClick={() => setBusyMsg(null)} className="text-xs underline cursor-pointer shrink-0">
            বন্ধ
          </button>
        </div>
      )}
      {errorMsg && (
        <div className="rounded-2xl bg-[#D32F2F]/10 border border-[#D32F2F]/30 px-4 py-3 text-sm font-bold text-[#B71C1C] dark:text-[#FF8A80] flex items-center justify-between gap-2">
          <span className="break-words">{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg(null)} className="text-xs underline cursor-pointer shrink-0">
            বন্ধ
          </button>
        </div>
      )}

      {/* PROMINENT TOP PENDING REGISTRATION NOTIFICATION SECTION (Always visible at top when count > 0) */}
      {pendingRequests.length > 0 && tab !== 'requests' && (
        <section
          aria-label="নিবন্ধনের অনুরোধ"
          className="rounded-3xl bg-[#FFF6E0] dark:bg-[#1B2A1E] border-2 border-[#F2A900] p-4 sm:p-5 space-y-4 shadow-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="w-10 h-10 rounded-xl bg-[#D32F2F] text-white flex items-center justify-center shrink-0">
                <Bell className="w-5 h-5" />
              </span>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg sm:text-xl font-extrabold text-[#1A1A1A] dark:text-white">
                    নিবন্ধনের অনুরোধ
                  </h2>
                  <span className="inline-flex items-center rounded-md bg-[#D32F2F] text-white px-2.5 py-0.5 text-xs font-extrabold tabular-nums">
                    {toBengaliDigits(pendingRequests.length)}টি অপেক্ষমাণ
                  </span>
                </div>
                <p className="text-xs text-[#5A4B1C] dark:text-[#D5CBA3]">
                  নতুন প্রার্থীদের আবেদন অনুমোদন বা বাতিল করুন — রিয়েল-টাইমে আপডেট হচ্ছে।
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setRequestFilter('pending');
                setTab('requests');
              }}
              className="rounded-xl bg-[#006A4E] text-white text-xs font-bold px-4 py-2 min-h-[40px] cursor-pointer shrink-0"
            >
              সব অনুরোধ খুলুন ({toBengaliDigits(pendingRequests.length)})
            </button>
          </div>
          <div className="space-y-3">
            {pendingRequests.map((req) => renderPendingCard(req, true))}
          </div>
        </section>
      )}

      {/* DESKTOP SIDEBAR + MOBILE SCROLLABLE TABS (hidden when using unified App sidebar) */}
      <div className={hideSidebar ? '' : 'lg:grid lg:grid-cols-[240px_minmax(0,1fr)] gap-5 items-start space-y-4 lg:space-y-0'}>
        {!hideSidebar && (
          <aside className="lg:sticky lg:top-20 rounded-2xl lg:bg-white lg:dark:bg-[#0F241C] lg:border lg:border-[#E0E7E2] lg:dark:border-[#1D3B2E] lg:p-2.5">
            <nav
              aria-label="সুপার অ্যাডমিন মেনু"
              className="flex lg:flex-col gap-1.5 overflow-x-auto lg:overflow-visible no-scrollbar pb-1 lg:pb-0"
            >
              {navTabs.map((t) => {
                const active = tab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTab(t.id)}
                    className={`rounded-xl px-3.5 py-2.5 min-h-[42px] text-sm font-bold inline-flex items-center justify-between gap-2 whitespace-nowrap shrink-0 cursor-pointer transition lg:w-full ${
                      active
                        ? 'bg-[#006A4E] text-white dark:bg-[#18C37D] dark:text-[#081711] shadow-xs'
                        : 'bg-white dark:bg-[#0F241C] lg:bg-transparent lg:dark:bg-transparent border border-[#E0E7E2] dark:border-[#1D3B2E] lg:border-transparent lg:dark:border-transparent text-[#132019] dark:text-[#E7F0EA] hover:bg-[#FAF8F4] dark:hover:bg-[#152F25]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2">
                      <t.icon className="w-4 h-4 shrink-0" />
                      <span>{t.label}</span>
                    </span>
                    {t.badge !== undefined && t.badge > 0 && (
                      <span
                        className={`inline-flex items-center justify-center rounded-md px-1.5 py-0.5 text-[11px] font-extrabold tabular-nums leading-none ${
                          t.urgent
                            ? 'bg-[#C62828] text-white'
                            : active
                              ? 'bg-white/20 text-white dark:bg-[#081711]/15 dark:text-[#081711]'
                              : 'bg-[#E6F4EA] dark:bg-[#16372A] text-[#006A4E] dark:text-[#18C37D]'
                        }`}
                      >
                        {toBengaliDigits(t.badge)}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </aside>
        )}

        <div className="min-w-0">
          <TabPanel tabKey={tab}>

      {/* OVERVIEW TAB */}
      {tab === 'overview' && (
        <div className="space-y-5">
          {/* 4 REQUESTED STATS CARDS */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <button
              type="button"
              onClick={() => setTab('users')}
              className="rounded-2xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] hover:border-[#006A4E] p-4 sm:p-5 text-left transition cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-[#555555] dark:text-[#B6C7BE]">{t('মোট প্রার্থী/ব্যবহারকারী', 'Total Candidates / Users')}</p>
                <span className="w-9 h-9 rounded-xl bg-[#E6F4EA] dark:bg-[#16372A] text-[#006A4E] dark:text-[#19C37D] flex items-center justify-center shrink-0">
                  <Users className="w-4 h-4" />
                </span>
              </div>
              <p className="text-3xl font-extrabold tabular-nums text-[#006A4E] dark:text-[#19C37D] mt-2">
                {n(totalUsersCount)}
              </p>
              <p className="text-[11px] text-[#5D6A62] dark:text-[#9EB0A6] mt-1 tabular-nums">
                {t(`অনুমোদিত প্রার্থী: ${n(candidateAdminsCount)} · কর্মী: ${n(workersCount)}`, `Approved: ${candidateAdminsCount} · Workers: ${workersCount}`)}
              </p>
            </button>

            <button
              type="button"
              onClick={() => {
                setRequestFilter('pending');
                setTab('requests');
              }}
              className={`rounded-2xl border p-4 sm:p-5 text-left transition cursor-pointer ${
                pendingRequests.length > 0
                  ? 'bg-[#FFF6E0] dark:bg-[#1B2A1E] border-[#F2A900] hover:border-[#D32F2F]'
                  : 'bg-white dark:bg-[#122B21] border-[#DCE6DE] dark:border-[#214738] hover:border-[#006A4E]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-[#555555] dark:text-[#B6C7BE]">{t('অপেক্ষমাণ নিবন্ধন', 'Pending Approvals')}</p>
                <span
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                    pendingRequests.length > 0
                      ? 'bg-[#D32F2F] text-white'
                      : 'bg-[#E6F4EA] dark:bg-[#16372A] text-[#006A4E] dark:text-[#19C37D]'
                  }`}
                >
                  <Bell className="w-4 h-4" />
                </span>
              </div>
              <p
                className={`text-3xl font-extrabold tabular-nums mt-2 ${
                  pendingRequests.length > 0
                    ? 'text-[#D32F2F] dark:text-[#FF8A80]'
                    : 'text-[#006A4E] dark:text-[#19C37D]'
                }`}
              >
                {n(pendingRequests.length)}
              </p>
              <p className="text-[11px] text-[#5D6A62] dark:text-[#9EB0A6] mt-1 tabular-nums">
                {pendingRequests.length > 0
                  ? t('অনুমোদনের জন্য ক্লিক করুন', 'Click to review requests')
                  : t('কোনো অপেক্ষমাণ আবেদন নেই', 'No pending requests')}
              </p>
            </button>

            <button
              type="button"
              onClick={() => setTab('orders')}
              className="rounded-2xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] hover:border-[#006A4E] p-4 sm:p-5 text-left transition cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-[#555555] dark:text-[#B6C7BE]">{t('মোট অর্ডার', 'Total Orders')}</p>
                <span className="w-9 h-9 rounded-xl bg-[#F2A900]/20 text-[#8C6200] dark:text-[#F5B82E] flex items-center justify-center shrink-0">
                  <Video className="w-4 h-4" />
                </span>
              </div>
              <p className="text-3xl font-extrabold tabular-nums text-[#8C6200] dark:text-[#F5B82E] mt-2">
                {n(totalOrdersCount)}
              </p>
              <p className="text-[11px] text-[#5D6A62] dark:text-[#9EB0A6] mt-1 tabular-nums">
                ভিডিও: {toBengaliDigits(orders.length)} ({toBengaliDigits(pendingVideoOrdersCount)} নতুন) · পোস্টার: {toBengaliDigits(posterOrders.length)}
              </p>
            </button>

            <button
              type="button"
              onClick={() => setTab('payments')}
              className="rounded-2xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] hover:border-[#006A4E] p-4 sm:p-5 text-left transition cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-[#555555] dark:text-[#B6C7BE]">পেমেন্ট/আয়</p>
                <span className="w-9 h-9 rounded-xl bg-[#E6F4EA] dark:bg-[#16372A] text-[#006A4E] dark:text-[#19C37D] flex items-center justify-center shrink-0">
                  <Wallet className="w-4 h-4" />
                </span>
              </div>
              <p className="text-3xl font-extrabold tabular-nums text-[#006A4E] dark:text-[#19C37D] mt-2">
                ৳ {toBengaliDigits(paymentSummary.totalPaid)}
              </p>
              <p className="text-[11px] text-[#5D6A62] dark:text-[#9EB0A6] mt-1 tabular-nums">
                মোট বিল: ৳ {toBengaliDigits(paymentSummary.totalAmount)} · বাকি: ৳ {toBengaliDigits(paymentSummary.totalDue)}
              </p>
            </button>
          </div>

          {pendingRequests.length === 0 && (
            <div className="rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-6 text-center space-y-2">
              <CheckCircle2 className="w-9 h-9 mx-auto text-[#006A4E] dark:text-[#19C37D]" />
              <h3 className="text-lg font-extrabold">সব নিবন্ধন অনুরোধ পর্যালোচনা সম্পন্ন</h3>
              <p className="text-xs text-[#555555] dark:text-[#B6C7BE]">
                বর্তমানে অনুমোদনের অপেক্ষায় কোনো প্রার্থী আবেদন নেই। নতুন আবেদন এলেই সাথে সাথে এখানে দেখা যাবে।
              </p>
            </div>
          )}

          {/* Quick Actions Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {[
              { id: 'users' as AdminTab, title: 'প্রার্থী তালিকা ও অনুমতি', desc: 'সকল প্রার্থী/কর্মীর অবস্থা ও সুবিধা চালু/বন্ধ', icon: Users },
              { id: 'orders' as AdminTab, title: 'ভিডিও অর্ডার ও ডেলিভারি', desc: 'নতুন অর্ডার দেখা ও ফাইনাল ভিডিও পাঠানো', icon: Video },
              { id: 'payments' as AdminTab, title: 'পেমেন্ট ও বকেয়া হিসাব', desc: 'বিল, আদায়, বাকি ও লেনদেন এন্ট্রি', icon: CreditCard },
              { id: 'posters' as AdminTab, title: 'পোস্টার অর্ডার', desc: 'পোস্টার ডিজাইনের অর্ডার ও ডেলিভারি', icon: Image },
              { id: 'notices' as AdminTab, title: 'গ্লোবাল নোটিশ বোর্ড', desc: 'সকল প্রার্থীর জন্য জরুরি নোটিশ প্রকাশ', icon: Megaphone },
              { id: 'backup' as AdminTab, title: 'ব্যাকআপ ও এক্সপোর্ট', desc: 'JSON/CSV ডাউনলোড ও নিরাপদ রিস্টোর', icon: Database },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className="rounded-2xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] hover:border-[#006A4E] p-4 text-left flex items-start gap-3 transition cursor-pointer"
              >
                <span className="w-10 h-10 rounded-xl bg-[#E6F4EA] dark:bg-[#16372A] text-[#006A4E] dark:text-[#19C37D] flex items-center justify-center shrink-0">
                  <item.icon className="w-5 h-5" />
                </span>
                <div className="min-w-0">
                  <p className="font-extrabold text-sm text-[#1A1A1A] dark:text-white">{item.title}</p>
                  <p className="text-xs text-[#555555] dark:text-[#B6C7BE] mt-0.5">{item.desc}</p>
                </div>
              </button>
            ))}
          </div>

          <div className="rounded-2xl bg-[#E6F4EA] dark:bg-[#16372A] px-4 py-3 text-xs text-[#1A1A1A] dark:text-[#E7F0EA]">
            <strong>ডাটা বিচ্ছিন্নতা নীতি:</strong> প্রতিটি অনুমোদিত প্রার্থী (অ্যাডমিন)-এর ভোটার, কর্মী, বাজেট ও রিপোর্ট নিজ নিজ <span className="font-mono">candidateId</span> দিয়ে সম্পূর্ণ আলাদা থাকে। এক প্রার্থী অন্য প্রার্থীর কোনো তথ্য দেখতে পারেন না।
          </div>
        </div>
      )}

      {/* REGISTRATION REQUESTS TAB */}
      {tab === 'requests' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setRequestFilter('pending')}
                className={`rounded-xl px-4 py-2.5 min-h-[42px] text-xs font-extrabold cursor-pointer ${
                  requestFilter === 'pending'
                    ? 'bg-[#006A4E] text-white'
                    : 'bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738]'
                }`}
              >
                অপেক্ষমাণ ({toBengaliDigits(pendingRequests.length)})
              </button>
              <button
                type="button"
                onClick={() => setRequestFilter('all')}
                className={`rounded-xl px-4 py-2.5 min-h-[42px] text-xs font-extrabold cursor-pointer ${
                  requestFilter === 'all'
                    ? 'bg-[#006A4E] text-white'
                    : 'bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738]'
                }`}
              >
                সব আবেদন ({toBengaliDigits(requests.length)})
              </button>
            </div>
            <p className="text-xs text-[#555555] dark:text-[#B6C7BE]">
              রিয়েল-টাইম তালিকা (নতুন আবেদন স্বয়ংক্রিয়ভাবে যুক্ত হয়)
            </p>
          </div>

          <div className="space-y-3">
            {visibleRequests.map((req) => renderPendingCard(req, false))}
          </div>

          {visibleRequests.length === 0 && (
            <div className="rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-8 text-center text-sm text-[#555555] dark:text-[#B6C7BE]">
              এই তালিকায় কোনো নিবন্ধন অনুরোধ নেই।
            </div>
          )}
        </div>
      )}

      {/* USERS / CANDIDATE LIST TAB */}
      {tab === 'users' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row flex-wrap gap-2 sm:items-center">
            <div className="relative flex-1 min-w-0 sm:min-w-[240px] max-w-md">
              <Search className="w-4 h-4 absolute left-3.5 top-3.5 text-[#7A847D]" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="নাম, ইমেইল, মোবাইল বা ইউনিয়ন খুঁজুন..."
                className={`${inputCls} pl-10`}
              />
            </div>
            <div className="flex flex-wrap gap-2">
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
                  className={`rounded-xl px-3.5 py-2 min-h-[40px] text-xs font-bold cursor-pointer ${
                    roleFilter === k
                      ? 'bg-[#006A4E] text-white'
                      : 'bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738]'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          {filteredUsers.map((u) => {
            const effectiveRole = getEffectiveRole(u);
            const isSuper = isMasterAdminEmail(u.email) || effectiveRole === 'super_admin';
            return (
              <div key={u.uid} className="rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-4 sm:p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <h3 className="text-lg font-extrabold flex flex-wrap items-center gap-2">
                      <span className="break-words">{u.name}</span>
                      <span className={`inline-flex items-center gap-1 rounded-md px-2.5 py-0.5 text-[11px] font-bold ${isSuper ? 'bg-[#D32F2F] text-white' : 'bg-[#E6F4EA] dark:bg-[#16372A] text-[#006A4E] dark:text-[#19C37D]'}`}>
                        {isSuper && <ShieldCheck className="w-3 h-3" />}
                        {getRoleLabelBn(effectiveRole)}
                      </span>
                      <span className={`text-xs font-bold ${u.status === 'approved' ? 'text-[#006A4E]' : u.status === 'pending' ? 'text-[#9A6B00] dark:text-[#F5B82E]' : 'text-[#D32F2F]'}`}>
                        · {getStatusLabelBn(isSuper ? 'approved' : u.status)}
                      </span>
                    </h3>
                    <p className="text-xs text-[#555555] dark:text-[#B6C7BE] tabular-nums break-all">
                      {u.phone || 'মোবাইল নেই'} · {u.email || ''}
                    </p>
                    <p className="text-xs text-[#5D6A62] dark:text-[#9EB0A6]">
                      {[u.post, u.union, u.ward ? `ওয়ার্ড ${u.ward}` : '', u.upazila, u.district].filter(Boolean).join(' · ') || 'এলাকার তথ্য উল্লেখ নেই'}
                    </p>
                  </div>

                  {!isSuper && (
                    <div className="flex flex-wrap gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleUserStatus(u, 'approved')}
                        className="rounded-xl bg-[#006A4E] text-white text-xs font-bold px-3.5 py-2 min-h-[40px] cursor-pointer"
                      >
                        চালু / অনুমোদন
                      </button>
                      <button
                        type="button"
                        onClick={() => handleUserStatus(u, 'suspended')}
                        className="rounded-xl bg-[#F2A900]/20 text-[#8C6200] dark:text-[#F5B82E] text-xs font-bold px-3.5 py-2 min-h-[40px] cursor-pointer"
                      >
                        স্থগিত করুন
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteUser(u)}
                        className="rounded-xl bg-[#D32F2F]/12 text-[#D32F2F] text-xs font-bold px-3 py-2 min-h-[40px] inline-flex items-center gap-1 cursor-pointer"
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
                      <div className="flex gap-3">
                        <button type="button" onClick={() => handleBulkPerms(u, true)} className="text-xs font-bold text-[#006A4E] dark:text-[#19C37D] underline cursor-pointer">সব চালু</button>
                        <button type="button" onClick={() => handleBulkPerms(u, false)} className="text-xs font-bold text-[#D32F2F] underline cursor-pointer">সব বন্ধ</button>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2">
                      {FEATURE_LIST.map((f) => {
                        const on = Boolean(u.permissions?.[f.key]);
                        return (
                          <button
                            key={f.key}
                            type="button"
                            onClick={() => handleTogglePermission(u, f.key)}
                            className={`rounded-xl px-3 py-2.5 min-h-[42px] text-xs font-bold text-left border cursor-pointer transition ${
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
            <div className="rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-8 text-center text-sm text-[#555555] dark:text-[#B6C7BE]">
              কোনো অ্যাকাউন্ট পাওয়া যায়নি।
            </div>
          )}
        </div>
      )}

      {/* VIDEO ORDERS & DELIVERY TAB */}
      {tab === 'orders' && (
        <div className="space-y-6">
          <form onSubmit={handleSaveCandidateVideo} className="rounded-3xl bg-white dark:bg-[#122B21] border-2 border-[#006A4E]/35 p-4 sm:p-5 space-y-3">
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
              <p className="text-xs font-bold text-[#006A4E] dark:text-[#19C37D] break-all">
                সংযুক্ত অর্ডার আইডি: {cvOrderId} (ডেলিভারি দিলে অর্ডারটি স্বয়ংক্রিয়ভাবে &apos;ডেলিভারি হয়েছে&apos; হবে)
              </p>
            )}
            <button
              type="submit"
              disabled={cvSaving}
              className="w-full sm:w-auto justify-center rounded-xl bg-[#006A4E] text-white font-bold px-6 py-2.5 min-h-[44px] inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <Upload className="w-4 h-4" />
              {cvSaving ? 'সংরক্ষণ হচ্ছে...' : cvEditingId ? 'ভিডিও পরিবর্তন সংরক্ষণ করুন' : 'ভিডিও ডেলিভারি করুন'}
            </button>
          </form>

          <div className="space-y-3">
            <h3 className="text-lg font-extrabold">ভিডিও অর্ডারসমূহ ({toBengaliDigits(orders.length)})</h3>
            {orders.map((o) => (
              <div key={o.id} className="rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-4 sm:p-5 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <h4 className="text-lg font-extrabold break-words">
                      {o.candidateName} <span className="text-sm font-semibold text-[#006A4E] dark:text-[#19C37D]">({o.post})</span>
                    </h4>
                    <p className="text-xs text-[#555555] dark:text-[#B6C7BE] tabular-nums">
                      {o.union} {o.ward ? `, ${o.ward}` : ''} · মার্কা: {o.symbolName || o.hasSymbol || '—'} · ধরন: {o.videoType || 'প্রচার ভিডিও'} · পরিমাণ: {o.quantity}
                    </p>
                    <p className="text-sm font-bold text-[#006A4E] dark:text-[#19C37D] tabular-nums">
                      মোবাইল: {o.contactPhone} ({o.orderedBy || 'নিজে'})
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5 items-center">
                    {(['new', 'in_progress', 'delivered', 'cancelled'] as OrderStatus[]).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => handleOrderStatus(o.id, st)}
                        className={`rounded-lg px-3 py-2 min-h-[38px] text-xs font-bold cursor-pointer ${
                          o.status === st ? 'bg-[#006A4E] text-white' : 'bg-black/5 dark:bg-white/10'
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
                        className="rounded-lg bg-[#E6F4EA] dark:bg-[#16372A] text-[#006A4E] dark:text-[#19C37D] px-3 py-2 min-h-[38px] text-xs font-bold cursor-pointer"
                      >
                        ভিডিও সংযুক্ত করুন
                      </button>
                    )}
                    <button type="button" onClick={() => handleDeleteOrder(o.id)} className="rounded-lg bg-[#D32F2F]/12 text-[#D32F2F] p-2 min-h-[38px] min-w-[38px] flex items-center justify-center cursor-pointer" aria-label="অর্ডার মুছুন">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                {(o.messageProblems || o.messagePromises || o.slogan) && (
                  <p className="text-xs bg-[#FFF8EC] dark:bg-[#0B1F17] p-3 rounded-xl break-words">
                    {o.slogan ? `স্লোগান: ${o.slogan} | ` : ''}
                    {o.messageProblems ? `স্ক্রিপ্ট/নোট: ${o.messageProblems} | ` : ''}
                    {o.messagePromises ? `প্রতিশ্রুতি: ${o.messagePromises}` : ''}
                  </p>
                )}
              </div>
            ))}
            {orders.length === 0 && (
              <div className="rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-8 text-center text-sm text-[#555555] dark:text-[#B6C7BE]">
                এখনো কোনো ভিডিও অর্ডার আসেনি।
              </div>
            )}
          </div>

          <div className="space-y-3">
            <h3 className="text-lg font-extrabold">ডেলিভারি করা প্রার্থীর ভিডিও ({toBengaliDigits(candidateVideos.length)})</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {candidateVideos.map((cv) => (
                <div key={cv.id} className="rounded-2xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-4 space-y-2 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-[#006A4E] dark:text-[#19C37D]">{candidateNameById(cv.candidateId)}</p>
                      <p className="font-extrabold text-sm break-words">{cv.title}</p>
                      <p className="text-[11px] text-[#7A847D] truncate">{cv.videoUrl}</p>
                    </div>
                    <span className={`text-[10px] font-bold rounded-md px-2 py-0.5 shrink-0 ${cv.visibleToWorkers ? 'bg-[#E6F4EA] text-[#006A4E]' : 'bg-black/10 dark:bg-white/10 text-[#555555] dark:text-[#B6C7BE]'}`}>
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
                      className="rounded-lg bg-[#E6F4EA] dark:bg-[#16372A] text-[#006A4E] dark:text-[#19C37D] text-xs font-bold px-3 py-2 min-h-[38px] cursor-pointer"
                    >
                      আপডেট / বদলান
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteCandidateVideo(cv.id)}
                      className="rounded-lg bg-[#D32F2F]/12 text-[#D32F2F] text-xs font-bold px-3 py-2 min-h-[38px] cursor-pointer"
                    >
                      মুছুন
                    </button>
                  </div>
                </div>
              ))}
              {candidateVideos.length === 0 && (
                <p className="text-sm text-[#555555] dark:text-[#B6C7BE] md:col-span-2 py-4">এখনো কোনো প্রচার ভিডিও ডেলিভারি করা হয়নি।</p>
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
              <div key={po.id} className="rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-4 sm:p-5 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                  <div className="min-w-0">
                    <h4 className="text-lg font-extrabold break-words">{po.candidateName}</h4>
                    <p className="text-xs text-[#555555] dark:text-[#B6C7BE] tabular-nums">
                      পরিমাণ: {po.quantity} · সাইজ/ধরন: {po.sizeType} · মোবাইল: {po.contactPhone}
                    </p>
                    {po.notes && <p className="text-xs bg-[#FFF8EC] dark:bg-[#0B1F17] p-2.5 rounded-xl mt-2 break-words">নোট: {po.notes}</p>}
                  </div>
                  <div className="flex flex-wrap gap-1.5 items-center">
                    {(['pending', 'in_progress', 'delivered', 'cancelled'] as PosterOrderStatus[]).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => handlePosterOrderStatus(po.id, st)}
                        className={`rounded-lg px-3 py-2 min-h-[38px] text-xs font-bold cursor-pointer ${
                          po.status === st ? 'bg-[#006A4E] text-white' : 'bg-black/5 dark:bg-white/10'
                        }`}
                      >
                        {st === 'pending' ? 'অপেক্ষমাণ' : st === 'in_progress' ? 'তৈরি হচ্ছে' : st === 'delivered' ? 'ডেলিভারি হয়েছে' : 'বাতিল'}
                      </button>
                    ))}
                    <button type="button" onClick={() => handleDeletePosterOrder(po.id)} className="rounded-lg bg-[#D32F2F]/12 text-[#D32F2F] p-2 min-h-[38px] min-w-[38px] flex items-center justify-center cursor-pointer" aria-label="পোস্টার অর্ডার মুছুন">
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
                    className="rounded-xl bg-[#006A4E] text-white font-bold px-4 py-2 min-h-[44px] text-xs cursor-pointer"
                  >
                    পোস্টার ডেলিভারি করুন
                  </button>
                </div>
              </div>
            );
          })}
          {posterOrders.length === 0 && (
            <div className="rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-8 text-center text-sm text-[#555555] dark:text-[#B6C7BE]">
              এখনো কোনো পোস্টার অর্ডার আসেনি।
            </div>
          )}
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

          <form onSubmit={handleSavePayment} className="rounded-3xl bg-white dark:bg-[#122B21] border-2 border-[#006A4E]/35 p-4 sm:p-5 space-y-3">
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
              <div className="min-h-[44px] rounded-xl bg-[#FFF8EC] dark:bg-[#0B1F17] border border-[#DCE6DE] dark:border-[#214738] px-3.5 flex items-center text-sm font-extrabold tabular-nums">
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
              className="w-full sm:w-auto rounded-xl bg-[#006A4E] text-white font-bold px-6 py-2.5 min-h-[44px] cursor-pointer disabled:opacity-60"
            >
              {paySaving ? 'সংরক্ষণ হচ্ছে...' : payEditingId ? 'পেমেন্ট আপডেট করুন' : 'পেমেন্ট সংরক্ষণ করুন'}
            </button>
          </form>

          <div className="space-y-3">
            {payments.map((pay) => (
              <div key={pay.id} className="rounded-2xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-4 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <p className="text-xs font-bold text-[#006A4E] dark:text-[#19C37D]">{candidateNameById(pay.candidateId)}</p>
                  <p className="font-extrabold text-base break-words">{pay.title}</p>
                  <p className="text-xs text-[#555555] dark:text-[#B6C7BE] tabular-nums">
                    {pay.orderType === 'video' ? 'ভিডিও' : pay.orderType === 'poster' ? 'পোস্টার' : 'অন্যান্য'} · তারিখ: {pay.paymentDate} · {pay.paymentMethod}
                  </p>
                  {pay.note && <p className="text-xs text-[#7A847D] break-words">{pay.note}</p>}
                </div>
                <div className="flex flex-wrap items-center justify-between sm:justify-end gap-3 shrink-0">
                  <div className="text-left sm:text-right text-xs font-bold tabular-nums">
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
                      className="rounded-lg bg-[#E6F4EA] dark:bg-[#16372A] text-[#006A4E] dark:text-[#19C37D] text-xs font-bold px-3 py-2 min-h-[38px] cursor-pointer"
                    >
                      সম্পাদনা
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeletePayment(pay.id)}
                      className="rounded-lg bg-[#D32F2F]/12 text-[#D32F2F] p-2 min-h-[38px] min-w-[38px] flex items-center justify-center cursor-pointer"
                      aria-label="পেমেন্ট মুছুন"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
            {payments.length === 0 && (
              <div className="rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-8 text-center text-sm text-[#555555] dark:text-[#B6C7BE]">
                এখনো কোনো পেমেন্ট এন্ট্রি নেই।
              </div>
            )}
          </div>
        </div>
      )}

      {/* FULL SYSTEM BACKUP / EXPORT / RESTORE TAB */}
      {tab === 'backup' && (
        <div className="space-y-5">
          <div className="rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-4 sm:p-5 space-y-4">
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
                className="rounded-xl bg-[#006A4E] text-white font-bold px-5 py-2.5 min-h-[44px] text-sm inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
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
                  className="rounded-xl bg-[#E6F4EA] dark:bg-[#16372A] text-[#006A4E] dark:text-[#19C37D] font-bold px-4 py-2.5 min-h-[44px] text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <Download className="w-3.5 h-3.5" /> {b.label}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-4 sm:p-5 space-y-4">
            <div className="space-y-1">
              <h3 className="text-lg font-extrabold flex items-center gap-2">
                <Upload className="w-5 h-5 text-[#006A4E] dark:text-[#19C37D]" /> JSON ব্যাকআপ রিস্টোর (লক্ষ্য প্রার্থী অনুযায়ী)
              </h3>
              <p className="text-xs text-[#555555] dark:text-[#B6C7BE]">
                একজন নির্দিষ্ট প্রার্থীর অ্যাকাউন্ট নির্বাচন করে নিরাপদে (পুরোনো তথ্য না মুছে) JSON ব্যাকআপ রিস্টোর করুন।
              </p>
            </div>
            <div className="flex flex-col sm:flex-row flex-wrap gap-3 sm:items-center">
              <select
                value={restoreTargetCandidateId}
                onChange={(e) => setRestoreTargetCandidateId(e.target.value)}
                className={`${inputCls} sm:max-w-xs`}
              >
                <option value="">লক্ষ্য প্রার্থী নির্বাচন করুন *</option>
                {approvedCandidateAdmins.map((ca) => (
                  <option key={ca.uid} value={ca.candidateId || ca.uid}>
                    {ca.name} ({ca.union || ca.phone})
                  </option>
                ))}
              </select>
              <label className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#006A4E] text-[#006A4E] dark:text-[#19C37D] font-bold px-5 py-2.5 min-h-[44px] text-sm cursor-pointer">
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
                    className="rounded-xl bg-[#006A4E] text-white font-bold px-5 py-2.5 min-h-[44px] text-xs cursor-pointer disabled:opacity-60"
                  >
                    {restoreBusy ? 'রিস্টোর হচ্ছে...' : 'নিশ্চিত করে রিস্টোর করুন'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setRestorePreview(null)}
                    className="rounded-xl border border-[#DCE6DE] px-4 py-2 min-h-[44px] text-xs font-bold cursor-pointer"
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
          <form onSubmit={handlePostGlobalNotice} className="rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-4 sm:p-5 space-y-3">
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
              className="w-full sm:w-auto rounded-xl bg-[#006A4E] text-white font-bold px-6 py-2.5 min-h-[44px] cursor-pointer disabled:opacity-60"
            >
              {ntSaving ? 'প্রকাশ হচ্ছে...' : 'গ্লোবাল নোটিশ প্রকাশ করুন'}
            </button>
          </form>

          <div className="space-y-3">
            {globalNotices.map((nt) => (
              <div key={nt.id} className="rounded-2xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-4 flex items-start justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <p className="font-extrabold text-base break-words">{nt.title}</p>
                  <p className="text-sm text-[#333333] dark:text-[#D3DFD8] whitespace-pre-wrap break-words">{nt.body}</p>
                  <p className="text-[11px] text-[#7A847D]">{nt.authorName} · {formatRelativeBn(nt.createdAt)}</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteNotice(nt.id)}
                  className="rounded-lg bg-[#D32F2F]/12 text-[#D32F2F] p-2 min-h-[38px] min-w-[38px] flex items-center justify-center cursor-pointer shrink-0"
                  aria-label="নোটিশ মুছুন"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
            {globalNotices.length === 0 && (
              <div className="rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-8 text-center text-sm text-[#555555] dark:text-[#B6C7BE]">
                এখনো কোনো গ্লোবাল নোটিশ প্রকাশ করা হয়নি।
              </div>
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
                <span className="text-[#006A4E] dark:text-[#19C37D]">{p.status}</span>
              </div>
              <p className="text-sm whitespace-pre-wrap break-words">{p.content}</p>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => handlePostStatus(p.id, 'approved')} className="rounded-xl bg-[#006A4E] text-white text-xs font-bold px-4 py-2 min-h-[40px] cursor-pointer">অনুমোদন দিন</button>
                <button type="button" onClick={() => handlePostStatus(p.id, 'cancelled')} className="rounded-xl bg-[#D32F2F]/15 text-[#D32F2F] text-xs font-bold px-4 py-2 min-h-[40px] cursor-pointer">বাতিল</button>
              </div>
            </div>
          ))}
          {posts.length === 0 && (
            <div className="rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-8 text-center text-sm text-[#555555] dark:text-[#B6C7BE]">
              অনুমোদনের জন্য কোনো পোস্ট নেই।
            </div>
          )}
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
                    <span className={`rounded-md px-2.5 py-0.5 text-[11px] font-bold ${isLive ? 'bg-[#E6F4EA] text-[#006A4E]' : 'bg-black/8 dark:bg-white/10 text-[#555555] dark:text-[#B6C7BE]'}`}>
                      {isLive ? 'ডিউটি চালু (লাইভ)' : 'ডিউটি বন্ধ'}
                    </span>
                  </div>
                  <p className="text-xs text-[#555555] dark:text-[#B6C7BE] mt-1">
                    শেষ দেখা: {formatRelativeBn(loc.updatedAt)} · {loc.area || loc.placeLabel || 'অজানা'}
                  </p>
                </button>
              );
            })}
            {locations.length === 0 && (
              <p className="sm:col-span-2 text-center py-6 text-sm text-[#555555] dark:text-[#B6C7BE]">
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
            <div className="rounded-3xl bg-white dark:bg-[#122B21] border-2 border-[#006A4E] p-4 sm:p-5 space-y-3">
              <h3 className="font-extrabold text-lg">নমুনা সম্পাদনা: {editingSample.code}</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input value={editingSample.title} onChange={(e) => setEditingSample({ ...editingSample, title: e.target.value })} placeholder="শিরোনাম" className={inputCls} />
                <input value={editingSample.duration} onChange={(e) => setEditingSample({ ...editingSample, duration: e.target.value })} placeholder="সময় (যেমন: ০:৪৫)" className={inputCls} />
                <input value={editingSample.videoUrl || ''} onChange={(e) => setEditingSample({ ...editingSample, videoUrl: e.target.value })} placeholder="ভিডিও URL (mp4)" className={inputCls} />
                <input value={editingSample.audioUrl || ''} onChange={(e) => setEditingSample({ ...editingSample, audioUrl: e.target.value })} placeholder="অডিও URL (mp3/wav)" className={inputCls} />
              </div>
              <textarea rows={3} value={editingSample.script} onChange={(e) => setEditingSample({ ...editingSample, script: e.target.value })} placeholder="কণ্ঠের বাংলা স্ক্রিপ্ট" className={inputCls} />
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={handleSaveSample} className="rounded-xl bg-[#006A4E] text-white font-bold px-5 py-2.5 min-h-[42px] cursor-pointer">সংরক্ষণ</button>
                <button type="button" onClick={() => setEditingSample(null)} className="rounded-xl border border-[#DCE6DE] px-5 py-2.5 min-h-[42px] cursor-pointer">বাতিল</button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {samples.map((s) => (
              <div key={s.id} className="rounded-2xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-4 flex items-center justify-between gap-2 min-w-0">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#006A4E] dark:text-[#19C37D]">{s.code} · {s.category}</p>
                  <p className="text-sm font-bold truncate">{s.title}</p>
                </div>
                <button type="button" onClick={() => setEditingSample(s)} className="rounded-xl bg-[#E6F4EA] dark:bg-[#16372A] text-[#006A4E] dark:text-[#19C37D] text-xs font-bold px-3.5 py-2 min-h-[38px] shrink-0 cursor-pointer">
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
            <div key={lg.id} className="rounded-2xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] px-4 py-3 text-sm flex flex-col sm:flex-row sm:items-start sm:justify-between gap-1.5">
              <div className="min-w-0 space-y-0.5">
                <p className="break-words">
                  <strong>{lg.actorName || 'ব্যবহারকারী'}</strong> — {lg.action}
                </p>
                <p className="text-[11px] text-[#555555] dark:text-[#B6C7BE] break-all">
                  {[
                    lg.actorEmail || '',
                    lg.category ? `বিভাগ: ${lg.category}` : '',
                    lg.target ? `লক্ষ্য: ${lg.target}` : '',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>
              <span className="text-xs text-[#555555] dark:text-[#B6C7BE] shrink-0">{formatRelativeBn(lg.createdAt)}</span>
            </div>
          ))}
          {logs.length === 0 && (
            <div className="rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-8 text-center text-sm text-[#555555] dark:text-[#B6C7BE]">
              কোনো কার্যকলাপ লগ নেই।
            </div>
          )}
        </div>
      )}
      {/* DEVICE APPROVALS TAB */}
      {tab === 'devices' && <DeviceApprovalsPanel profile={currentUser} />}

      {/* POSTER STUDIO TAB */}
      {tab === 'studio' && <PosterStudio profile={currentUser} />}

      {/* WORKER LIVE CAMERA TAB */}
      {tab === 'live_camera' && (
        <WorkerLiveMonitor
          profile={currentUser}
          workers={users.filter((u) => u.role === 'worker')}
          fallbackLocations={locations}
          isSuperAdminView
          title="কর্মী লাইভ ক্যামেরা"
          titleEn="Worker Live Camera"
        />
      )}
          </TabPanel>
        </div>
      </div>
    </div>
  );
}
