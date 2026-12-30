import { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence, MotionConfig } from 'framer-motion';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import {
  Home,
  Video,
  Calculator,
  BookOpen,
  ClipboardList,
  MessageCircle,
  User,
  Moon,
  Sun,
  Download,
  FileText,
  Palette,
  Music,
  CreditCard,
  ShieldCheck,
  MapPin,
  CalendarClock,
  Users,
  WifiOff,
  Crown,
  RefreshCw,
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  Menu,
  X,
  Package,
  ShoppingBag,
  LayoutGrid,
  LayoutDashboard,
  Bell,
  Image,
  Database,
  Megaphone,
  Smartphone,
  Sparkles,
  ShieldAlert,
  BarChart3,
  Wallet,
  Shield,
  PlusCircle,
  Camera,
} from 'lucide-react';
import { auth, logOut, signInWithGoogle } from './lib/firebase';
import {
  createOrBootstrapUserProfile,
  fetchSampleVideos,
  flushOfflineQueue,
  getUserProfile,
  pushWorkerLocation,
  subscribeAllUsers,
  subscribeRegistrationRequests,
  updateOwnUserProfile,
} from './lib/db';
import { formatSyncStatusBn, readOfflineQueue } from './utils/offlineQueue';
import { INITIAL_SAMPLE_VIDEOS } from './data/samples';
import {
  BRAND_INFO,
  FEATURE_LIST,
  type AppUserProfile,
  type AppView,
  type FeatureKey,
  type RegistrationRequestRecord,
  type SampleVideoItem,
} from './types/app';
import {
  ALL_PERMISSIONS,
  getRoleLabelBn,
  getTenantCandidateId,
  hasFeaturePermission,
  isApprovedAdmin,
  isApprovedWorker,
  isMasterAdminEmail,
  isSuperAdminUser,
  isSyntheticWorkerEmail,
  mergePendingRegistrations,
  toBengaliDigits,
} from './utils/electionMath';
import { useOnlineStatus, usePWAInstall } from './hooks/usePWAInstall';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OrderPage, PackagesPage, PublicHome, VideosPage } from './components/PublicHome';
import { SampleVideoModal } from './components/SampleVideoModal';
import { AccountPanel } from './components/AccountPanel';
import {
  EmailVerificationScreen,
  PendingApprovalScreen,
  PermissionLockScreen,
} from './components/PermissionLock';
import { AdminPanel, type AdminTab } from './components/AdminPanel';
import { DeviceGate } from './components/DeviceBinding';
import { CandidateAdminPanel, type CandidateTab } from './components/CandidateAdminPanel';
import { FieldWorkerDashboard, type WorkerTab } from './components/FieldWorkerDashboard';
import { ParaCollectionTool, VoterCounterTool, VoterSlipMaker } from './components/tools/VoterTools';
import { DesignMakerTool, WorkerIdCardTool } from './components/tools/DesignAndIdTools';
import { PostSchedulerTool, PromiseTrackerTool, SixLedgersTool } from './components/tools/PromiseAndLedgerTools';
import { MapAndMovementTool } from './components/tools/MapAndMovementTool';
import { CampaignSongStudio, ElectionGuideTool } from './components/tools/GuideAndSongTools';
import {
  EASE_CIVIC,
  PageTransition,
  SPRING_UI,
  StaggerGrid,
  StaggerItem,
} from './components/MotionPrimitives';
import { LanguageToggleButton, useLanguage } from './lib/i18n';

function BallotLogo() {
  return (
    <span className="w-8 h-8 rounded-xl bg-[#006A4E] dark:bg-[#18C37D] flex items-center justify-center shrink-0">
      <svg viewBox="0 0 36 36" className="w-4.5 h-4.5" aria-hidden="true">
        <rect x="7" y="16" width="22" height="14" rx="3" fill="#FAF8F4" />
        <rect x="7" y="16" width="22" height="4" rx="1.5" fill="#F5B82E" />
        <rect x="12" y="6" width="12" height="11" rx="2" fill="#FFFFFF" />
        <circle cx="18" cy="11.5" r="2.8" fill="#C62828" />
        <circle cx="18" cy="24.5" r="2.5" fill="#006A4E" />
      </svg>
    </span>
  );
}

const TOOL_CARDS: Array<{
  view: AppView;
  feature?: FeatureKey;
  title: string;
  titleEn: string;
  desc: string;
  descEn: string;
  icon: typeof FileText;
}> = [
  { view: 'song', title: 'প্রচার গান স্টুডিও', titleEn: 'Campaign Song Studio', desc: 'ছেলে-মেয়ে দুই কণ্ঠে বিটসহ প্রচার গান', descEn: 'Duet campaign songs with beat & lyrics', icon: Music },
  { view: 'slip', feature: 'slip', title: 'ভোটার স্লিপ মেকার', titleEn: 'Voter Slip Maker', desc: 'CSV আপলোড ও A4 কাটার লাইনসহ প্রিন্ট', descEn: 'CSV import & print-ready A4 cut lines', icon: FileText },
  { view: 'counter', feature: 'counter', title: 'ভোটার হিসাব', titleEn: 'Voter Math', desc: 'সমর্থক গণনা, জয়ের লক্ষ্য ও ভোটের দিন', descEn: 'Supporter counts, win target & polling day', icon: Calculator },
  { view: 'para', feature: 'para', title: 'পাড়া ও বাড়ি কালেকশন', titleEn: 'Para & House Summary', desc: 'পাড়া ও বাড়িভিত্তিক অটো তালিকা', descEn: 'Auto grouping by neighborhood & household', icon: Users },
  { view: 'design', feature: 'design', title: 'ডিজাইন মেকার', titleEn: 'Design Maker', desc: 'লিফলেট, ব্যানার, ফেস্টুন ও Facebook পোস্ট', descEn: 'Leaflets, banners, festoons & Facebook posts', icon: Palette },
  { view: 'idcard', feature: 'idcard', title: 'কর্মী আইডি কার্ড', titleEn: 'Worker ID Card', desc: 'সামনে-পেছনে প্রিভিউ ও প্রিন্ট গ্রিড', descEn: 'Front/back preview & print grid', icon: CreditCard },
  { view: 'promise', feature: 'promise', title: 'প্রতিশ্রুতি ট্র্যাকার', titleEn: 'Promise Tracker', desc: 'পাড়াভিত্তিক প্রতিশ্রুতি ও অবস্থা', descEn: 'Area-wise pledges & status tracking', icon: ShieldCheck },
  { view: 'map', feature: 'map', title: 'ডিজিটাল ম্যাপ ও মুভমেন্ট', titleEn: 'Digital Map & Movement', desc: 'এলাকার রাস্তা, পিন ও প্রচার লগ', descEn: 'Area routes, pins & field logs', icon: MapPin },
  { view: 'guide', title: 'তথ্য ও গাইড', titleEn: 'Election Info & Guide', desc: 'তারিখ, প্রতীক, আচরণবিধি ও যোগ্যতা যাচাই', descEn: 'Dates, symbols, rules & eligibility check', icon: BookOpen },
  { view: 'khata', feature: 'khata', title: 'প্রচার খাতা (৬টি)', titleEn: 'Campaign Ledgers (6)', desc: 'এজেন্ট, কর্মী, বুথ, বৈঠক, খরচ ও প্রতিশ্রুতি', descEn: 'Agents, workers, booths, meetings, budget & pledges', icon: ClipboardList },
  { view: 'posts', feature: 'posts', title: 'পোস্ট শিডিউল', titleEn: 'Post Scheduler', desc: 'অনুমোদনভিত্তিক Facebook/WhatsApp শিডিউল', descEn: 'Approval-based Facebook/WhatsApp schedule', icon: CalendarClock },
];

const ADMIN_TABS: Array<{ id: AdminTab; label: string; labelEn: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'ওভারভিউ', labelEn: 'Overview', icon: LayoutDashboard },
  { id: 'requests', label: 'নিবন্ধনের অনুরোধ', labelEn: 'Registration Requests', icon: Bell },
  { id: 'users', label: 'প্রার্থী তালিকা', labelEn: 'Candidates', icon: Users },
  { id: 'orders', label: 'অর্ডার', labelEn: 'Video Orders', icon: Video },
  { id: 'posters', label: 'পোস্টার অর্ডার', labelEn: 'Poster Orders', icon: Image },
  { id: 'payments', label: 'পেমেন্ট', labelEn: 'Payments', icon: CreditCard },
  { id: 'backup', label: 'ব্যাকআপ / এক্সপোর্ট', labelEn: 'Backup / Export', icon: Database },
  { id: 'notices', label: 'গ্লোবাল নোটিশ', labelEn: 'Global Notices', icon: Megaphone },
  { id: 'posts', label: 'পোস্ট অনুমোদন', labelEn: 'Post Approvals', icon: CheckCircle2 },
  { id: 'locations', label: 'কর্মী লোকেশন', labelEn: 'Worker Locations', icon: MapPin },
  { id: 'live_camera', label: 'কর্মী লাইভ ক্যামেরা', labelEn: 'Worker Live Camera', icon: Camera },
  { id: 'samples', label: 'নমুনা ভিডিও', labelEn: 'Sample Videos', icon: Video },
  { id: 'devices', label: 'ডিভাইস অনুমোদন', labelEn: 'Device Approvals', icon: Smartphone },
  { id: 'studio', label: 'পোস্টার স্টুডিও', labelEn: 'Poster Studio', icon: Sparkles },
  { id: 'logs', label: 'কার্যকলাপ লগ', labelEn: 'Activity Logs', icon: ClipboardList },
];

const CANDIDATE_TABS: Array<{ id: CandidateTab; label: string; labelEn: string; icon: typeof Users }> = [
  { id: 'workers', label: 'মাঠ কর্মী', labelEn: 'Field Workers', icon: Users },
  { id: 'videos', label: 'ভিডিও ও অর্ডার', labelEn: 'Videos & Orders', icon: Video },
  { id: 'posters', label: 'পোস্টার অর্ডার', labelEn: 'Poster Orders', icon: Image },
  { id: 'studio', label: 'পোস্টার স্টুডিও', labelEn: 'Poster Studio', icon: Sparkles },
  { id: 'devices', label: 'ডিভাইস অনুমোদন', labelEn: 'Device Approvals', icon: Smartphone },
  { id: 'live_camera', label: 'কর্মী লাইভ ক্যামেরা', labelEn: 'Worker Live Camera', icon: Camera },
  { id: 'safety', label: 'নিরাপত্তা ও লাইভ', labelEn: 'Live Safety', icon: ShieldAlert },
  { id: 'tasks', label: 'কাজ ও রিপোর্ট', labelEn: 'Tasks & Reports', icon: ClipboardList },
  { id: 'centers', label: 'ভোট ও ফলাফল', labelEn: 'Centers & Results', icon: BarChart3 },
  { id: 'budget', label: 'বাজেট ও খরচ', labelEn: 'Budget & Expenses', icon: Wallet },
  { id: 'payments', label: 'পেমেন্ট হিসাব', labelEn: 'Payments', icon: CreditCard },
  { id: 'locations', label: 'কর্মী লোকেশন', labelEn: 'Worker Locations', icon: MapPin },
  { id: 'backup', label: 'ব্যাকআপ ও এক্সপোর্ট', labelEn: 'Backup & Export', icon: Database },
  { id: 'notices', label: 'নোটিশ বোর্ড', labelEn: 'Notice Board', icon: Megaphone },
];

const WORKER_TABS: Array<{ id: WorkerTab; label: string; labelEn: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'ওভারভিউ', labelEn: 'Overview', icon: LayoutDashboard },
  { id: 'survey', label: 'ভোটার জরিপ', labelEn: 'Voter Survey', icon: PlusCircle },
  { id: 'centers', label: 'ভোটকেন্দ্র', labelEn: 'Polling Centers', icon: BarChart3 },
  { id: 'media', label: 'মিডিয়া ও পোস্টার', labelEn: 'Media & Posters', icon: Video },
  { id: 'safety', label: 'নিরাপত্তা ও লাইভ', labelEn: 'Live Safety', icon: ShieldAlert },
];

const VIEW_TITLES: Record<AppView, { bn: string; en: string }> = {
  home: { bn: 'হোম', en: 'Home' },
  videos: { bn: 'নমুনা প্রচার ভিডিও', en: 'Sample Campaign Videos' },
  packages: { bn: 'প্যাকেজ ও দাম', en: 'Packages & Pricing' },
  order: { bn: 'ভিডিও অর্ডার ফর্ম', en: 'Video Order Form' },
  tools: { bn: 'সব টুল ও সুবিধা', en: 'All Tools & Features' },
  song: { bn: 'প্রচার গান স্টুডিও', en: 'Campaign Song Studio' },
  guide: { bn: 'তথ্য ও গাইড', en: 'Election Info & Guide' },
  slip: { bn: 'ভোটার স্লিপ মেকার', en: 'Voter Slip Maker' },
  counter: { bn: 'ভোটার হিসাব', en: 'Voter Math' },
  para: { bn: 'পাড়া ও বাড়ি কালেকশন', en: 'Para & House Summary' },
  design: { bn: 'ডিজাইন মেকার', en: 'Design Maker' },
  idcard: { bn: 'কর্মী আইডি কার্ড', en: 'Worker ID Card' },
  promise: { bn: 'প্রতিশ্রুতি ট্র্যাকার', en: 'Promise Tracker' },
  map: { bn: 'ডিজিটাল ম্যাপ ও মুভমেন্ট', en: 'Digital Map & Movement' },
  khata: { bn: 'প্রচার খাতা (৬টি)', en: 'Campaign Ledgers (6)' },
  posts: { bn: 'পোস্ট শিডিউল', en: 'Post Scheduler' },
  account: { bn: 'লগইন / অ্যাকাউন্ট', en: 'Login / Account' },
  admin: { bn: 'সুপার অ্যাডমিন প্যানেল', en: 'Super Admin Panel' },
  admin_panel: { bn: 'প্রার্থী (অ্যাডমিন) প্যানেল', en: 'Candidate Admin Panel' },
  worker_dashboard: { bn: 'মাঠ কর্মী ড্যাশবোর্ড', en: 'Field Worker Dashboard' },
};

const VALID_ADMIN_TABS = new Set<string>(ADMIN_TABS.map((t) => t.id));
const VALID_CANDIDATE_TABS = new Set<string>(CANDIDATE_TABS.map((t) => t.id));
const VALID_WORKER_TABS = new Set<string>(WORKER_TABS.map((t) => t.id));

const PUBLIC_VIEW_SLUGS: Record<string, AppView> = {
  '': 'home',
  home: 'home',
  videos: 'videos',
  packages: 'packages',
  order: 'order',
  tools: 'tools',
  song: 'song',
  guide: 'guide',
  slip: 'slip',
  counter: 'counter',
  para: 'para',
  design: 'design',
  idcard: 'idcard',
  promise: 'promise',
  map: 'map',
  khata: 'khata',
  posts: 'posts',
  account: 'account',
};

interface ParsedRoute {
  view: AppView;
  adminTab?: AdminTab;
  candidateTab?: CandidateTab;
  workerTab?: WorkerTab;
}

function parseHashRoute(hash: string): ParsedRoute {
  const clean = hash.replace(/^#\/?/, '').split('?')[0].trim().toLowerCase();
  const [seg1 = '', seg2 = ''] = clean.split('/');

  if (seg1 === 'admin') {
    return {
      view: 'admin',
      adminTab: VALID_ADMIN_TABS.has(seg2) ? (seg2 as AdminTab) : 'overview',
    };
  }
  if (seg1 === 'admin-panel' || seg1 === 'admin_panel') {
    return {
      view: 'admin_panel',
      candidateTab: VALID_CANDIDATE_TABS.has(seg2) ? (seg2 as CandidateTab) : 'workers',
    };
  }
  if (seg1 === 'worker' || seg1 === 'worker_dashboard') {
    return {
      view: 'worker_dashboard',
      workerTab: VALID_WORKER_TABS.has(seg2) ? (seg2 as WorkerTab) : 'overview',
    };
  }
  return { view: PUBLIC_VIEW_SLUGS[seg1] ?? 'home' };
}

function buildHashRoute(
  view: AppView,
  subTabs?: { adminTab?: AdminTab; candidateTab?: CandidateTab; workerTab?: WorkerTab },
): string {
  if (view === 'home') return '#/';
  if (view === 'admin') return `#/admin/${subTabs?.adminTab || 'overview'}`;
  if (view === 'admin_panel') return `#/admin-panel/${subTabs?.candidateTab || 'workers'}`;
  if (view === 'worker_dashboard') return `#/worker/${subTabs?.workerTab || 'overview'}`;
  return `#/${view}`;
}

export default function App() {
  const { lang, t, n } = useLanguage();
  const initialRoute = useMemo(
    () => (typeof window !== 'undefined' ? parseHashRoute(window.location.hash) : { view: 'home' as AppView }),
    [],
  );

  const [view, setView] = useState<AppView>(initialRoute.view);
  const [adminTab, setAdminTab] = useState<AdminTab>(initialRoute.adminTab ?? 'overview');
  const [candidateTab, setCandidateTab] = useState<CandidateTab>(initialRoute.candidateTab ?? 'workers');
  const [workerTab, setWorkerTab] = useState<WorkerTab>(initialRoute.workerTab ?? 'overview');
  const [drawerOpen, setDrawerOpen] = useState(false);

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return localStorage.getItem('vm-theme') === 'dark';
  });
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [profile, setProfile] = useState<AppUserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [emailVerifiedFlag, setEmailVerifiedFlag] = useState(false);

  const [samples, setSamples] = useState<SampleVideoItem[]>(INITIAL_SAMPLE_VIDEOS);
  const [activeSample, setActiveSample] = useState<SampleVideoItem | null>(null);
  const [selectedSampleCode, setSelectedSampleCode] = useState('');
  const [selectedQuantity, setSelectedQuantity] = useState('৫টি ভিডিও');

  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSPrompt, setShowIOSPrompt] = useState(false);
  const [installDismissed, setInstallDismissed] = useState(false);
  const isOnline = useOnlineStatus();
  const [pendingSyncCount, setPendingSyncCount] = useState<number>(() => readOfflineQueue().length);
  const [syncingQueue, setSyncingQueue] = useState(false);
  const [justSyncedMsg, setJustSyncedMsg] = useState<string | null>(null);
  const [superAdminPendingCount, setSuperAdminPendingCount] = useState(0);

  // Sync browser back/forward navigation with app pages
  useEffect(() => {
    const onHashChange = () => {
      const parsed = parseHashRoute(window.location.hash);
      setView(parsed.view);
      if (parsed.adminTab) setAdminTab(parsed.adminTab);
      if (parsed.candidateTab) setCandidateTab(parsed.candidateTab);
      if (parsed.workerTab) setWorkerTab(parsed.workerTab);
      setDrawerOpen(false);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Close mobile drawer on Escape
  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawerOpen]);

  const navigate = (
    next: AppView,
    subTabs?: { adminTab?: AdminTab; candidateTab?: CandidateTab; workerTab?: WorkerTab },
  ) => {
    const nextAdminTab = subTabs?.adminTab ?? adminTab;
    const nextCandidateTab = subTabs?.candidateTab ?? candidateTab;
    const nextWorkerTab = subTabs?.workerTab ?? workerTab;

    setView(next);
    if (subTabs?.adminTab) setAdminTab(subTabs.adminTab);
    if (subTabs?.candidateTab) setCandidateTab(subTabs.candidateTab);
    if (subTabs?.workerTab) setWorkerTab(subTabs.workerTab);
    setDrawerOpen(false);

    const targetHash = buildHashRoute(next, {
      adminTab: nextAdminTab,
      candidateTab: nextCandidateTab,
      workerTab: nextWorkerTab,
    });
    if (window.location.hash !== targetHash) {
      window.location.hash = targetHash;
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const changeAdminTab = (next: AdminTab) => navigate('admin', { adminTab: next });
  const changeCandidateTab = (next: CandidateTab) => navigate('admin_panel', { candidateTab: next });
  const changeWorkerTab = (next: WorkerTab) => navigate('worker_dashboard', { workerTab: next });

  const runSync = async () => {
    if (!navigator.onLine || syncingQueue) return;
    const countBefore = readOfflineQueue().length;
    if (countBefore === 0) return;
    setSyncingQueue(true);
    try {
      const res = await flushOfflineQueue();
      setPendingSyncCount(res.remaining);
      if (res.synced > 0) {
        setJustSyncedMsg(`${res.synced}টি অফলাইন এন্ট্রি সফলভাবে সিঙ্ক হয়েছে।`);
        window.setTimeout(() => setJustSyncedMsg(null), 4000);
      }
    } finally {
      setSyncingQueue(false);
    }
  };

  useEffect(() => {
    const refreshCount = () => setPendingSyncCount(readOfflineQueue().length);
    window.addEventListener('vm-offline-queue-changed', refreshCount);
    window.addEventListener('storage', refreshCount);
    return () => {
      window.removeEventListener('vm-offline-queue-changed', refreshCount);
      window.removeEventListener('storage', refreshCount);
    };
  }, []);

  useEffect(() => {
    if (isOnline && firebaseUser && readOfflineQueue().length > 0) {
      runSync();
    }
  }, [isOnline, firebaseUser?.uid]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    localStorage.setItem('vm-theme', darkMode ? 'dark' : 'light');
  }, [darkMode]);

  const loadSamples = async () => {
    const dbSamples = await fetchSampleVideos();
    if (dbSamples.length === 0) {
      setSamples(INITIAL_SAMPLE_VIDEOS);
      return;
    }
    const merged = new Map<string, SampleVideoItem>();
    for (const s of INITIAL_SAMPLE_VIDEOS) merged.set(s.id, s);
    for (const s of dbSamples) merged.set(s.id, s);
    setSamples([...merged.values()].sort((a, b) => a.orderIndex - b.orderIndex));
  };

  useEffect(() => {
    loadSamples();
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      setFirebaseUser(u);
      setEmailVerifiedFlag(Boolean(u?.emailVerified));
      if (!u) {
        setProfile(null);
        setAuthReady(true);
        return;
      }
      try {
        let p = await getUserProfile(u.uid);
        if (!p && isMasterAdminEmail(u.email)) {
          p = await createOrBootstrapUserProfile({
            uid: u.uid,
            email: u.email || BRAND_INFO.adminEmail,
            name: u.displayName || 'সুপার অ্যাডমিন',
            phone: BRAND_INFO.phonePrimary,
          });
        }
        if (p && isMasterAdminEmail(u.email || p.email)) {
          p = {
            ...p,
            role: 'super_admin',
            status: 'approved',
            permissions: { ...ALL_PERMISSIONS },
            candidateId: p.uid,
            ownerAdminId: p.uid,
          };
        }
        setProfile(p);
      } catch {
        setProfile(null);
      } finally {
        setAuthReady(true);
      }
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (!profile || profile.role !== 'worker' || !profile.locationConsent || !profile.onDuty) return;
    if (!navigator.geolocation) return;
    const workerCandidateId = getTenantCandidateId(profile);
    if (!workerCandidateId) return;

    const sendLoc = () => {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          pushWorkerLocation({
            uid: profile.uid,
            candidateId: workerCandidateId,
            name: profile.name,
            roleLabel: profile.workerRoleLabel,
            area: profile.workerArea || profile.union,
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            accuracy: pos.coords.accuracy,
            sharing: true,
            onDuty: true,
            dutyStartedAt: profile.dutyStartedAt || new Date().toISOString(),
          }).catch(() => {});
        },
        () => {},
        { enableHighAccuracy: false, timeout: 10000 },
      );
    };

    sendLoc();
    const timer = window.setInterval(sendLoc, 60000);
    return () => window.clearInterval(timer);
  }, [profile?.uid, profile?.role, profile?.locationConsent, profile?.onDuty]);

  const handleOrderSimilar = (sample: SampleVideoItem) => {
    setActiveSample(null);
    setSelectedSampleCode(sample.code);
    navigate('order');
  };

  const isSuperAdmin = isSuperAdminUser(profile);
  const isCandidateAdmin = isApprovedAdmin(profile) && !isSuperAdmin;
  const isWorker = isApprovedWorker(profile);
  const tenantCandidateId = getTenantCandidateId(profile) || firebaseUser?.uid || '';
  const needsEmailVerification = Boolean(
    firebaseUser && !emailVerifiedFlag && !isSyntheticWorkerEmail(firebaseUser.email),
  );

  const handleEmailVerified = async () => {
    setEmailVerifiedFlag(true);
    if (auth.currentUser) {
      setFirebaseUser(auth.currentUser);
      try {
        let p = await getUserProfile(auth.currentUser.uid);
        if (p && isMasterAdminEmail(auth.currentUser.email || p.email)) {
          p = {
            ...p,
            role: 'super_admin',
            status: 'approved',
            permissions: { ...ALL_PERMISSIONS },
            candidateId: p.uid,
            ownerAdminId: p.uid,
          };
        }
        if (p) setProfile(p);
      } catch {
        // Keep current profile
      }
    }
  };

  useEffect(() => {
    if (!authReady || !firebaseUser || !isSuperAdmin) {
      setSuperAdminPendingCount(0);
      return;
    }
    let latestReqs: RegistrationRequestRecord[] = [];
    let latestUsers: AppUserProfile[] = [];
    const recompute = () => {
      const { pendingRequests } = mergePendingRegistrations(latestReqs, latestUsers);
      setSuperAdminPendingCount(pendingRequests.length);
    };
    const unsubReqs = subscribeRegistrationRequests((rows) => {
      latestReqs = rows;
      recompute();
    });
    const unsubUsers = subscribeAllUsers((rows) => {
      latestUsers = rows;
      recompute();
    });
    return () => {
      unsubReqs();
      unsubUsers();
    };
  }, [authReady, firebaseUser?.uid, isSuperAdmin]);

  const isDashboardView = view === 'admin' || view === 'admin_panel' || view === 'worker_dashboard';
  const isFullWidthPublic = view === 'home' || view === 'videos' || view === 'packages' || view === 'order';
  const showAdminSidebar =
    (view === 'admin' && isSuperAdmin && Boolean(profile)) ||
    (view === 'admin_panel' && isCandidateAdmin && Boolean(profile));
  const isToolSubView =
    view === 'tools' ||
    view === 'song' ||
    view === 'guide' ||
    view === 'slip' ||
    view === 'counter' ||
    view === 'para' ||
    view === 'design' ||
    view === 'idcard' ||
    view === 'promise' ||
    view === 'map' ||
    view === 'khata' ||
    view === 'posts';

  const accountTargetView: AppView =
    isSuperAdmin && view !== 'admin'
      ? 'admin'
      : isCandidateAdmin && view !== 'admin_panel'
        ? 'admin_panel'
        : isWorker && view !== 'worker_dashboard'
          ? 'worker_dashboard'
          : 'account';

  const topNavItems: Array<{ id: AppView; label: string; labelEn: string; icon: typeof Home; active: boolean }> = [
    { id: 'home', label: 'হোম', labelEn: 'Home', icon: Home, active: view === 'home' },
    { id: 'videos', label: 'নমুনা', labelEn: 'Samples', icon: Video, active: view === 'videos' },
    { id: 'packages', label: 'প্যাকেজ', labelEn: 'Packages', icon: Package, active: view === 'packages' },
    { id: 'order', label: 'অর্ডার', labelEn: 'Order', icon: ShoppingBag, active: view === 'order' },
    { id: 'tools', label: 'টুলস', labelEn: 'Tools', icon: LayoutGrid, active: isToolSubView },
  ];

  const mobileBottomNavItems: Array<{ id: AppView; label: string; labelEn: string; icon: typeof Home; active: boolean }> = [
    { id: 'home', label: 'হোম', labelEn: 'Home', icon: Home, active: view === 'home' },
    {
      id: 'videos',
      label: 'ভিডিও',
      labelEn: 'Videos',
      icon: Video,
      active: view === 'videos' || view === 'packages' || view === 'order',
    },
    {
      id: 'counter',
      label: 'হিসাব',
      labelEn: 'Counter',
      icon: Calculator,
      active: view === 'counter' || view === 'para' || view === 'slip',
    },
    { id: 'guide', label: 'গাইড', labelEn: 'Guide', icon: BookOpen, active: view === 'guide' },
    {
      id: 'khata',
      label: 'খাতা',
      labelEn: 'Ledgers',
      icon: ClipboardList,
      active:
        view === 'khata' ||
        view === 'promise' ||
        view === 'map' ||
        view === 'posts' ||
        view === 'design' ||
        view === 'idcard' ||
        view === 'song' ||
        view === 'tools',
    },
  ];

  const currentPageTitle =
    view === 'admin'
      ? (() => {
          const item = ADMIN_TABS.find((x) => x.id === adminTab);
          return item ? t(item.label, item.labelEn) : t(VIEW_TITLES.admin.bn, VIEW_TITLES.admin.en);
        })()
      : view === 'admin_panel'
        ? (() => {
            const item = CANDIDATE_TABS.find((x) => x.id === candidateTab);
            return item ? t(item.label, item.labelEn) : t(VIEW_TITLES.admin_panel.bn, VIEW_TITLES.admin_panel.en);
          })()
        : view === 'worker_dashboard'
          ? (() => {
              const item = WORKER_TABS.find((x) => x.id === workerTab);
              return item ? t(item.label, item.labelEn) : t(VIEW_TITLES.worker_dashboard.bn, VIEW_TITLES.worker_dashboard.en);
            })()
          : t(VIEW_TITLES[view].bn, VIEW_TITLES[view].en);

  const currentSectionLabel =
    view === 'admin'
      ? t('সুপার অ্যাডমিন', 'Super Admin')
      : view === 'admin_panel'
        ? t('প্রার্থী প্যানেল', 'Candidate Panel')
        : view === 'worker_dashboard'
          ? t('মাঠ কর্মী', 'Field Worker')
          : t(BRAND_INFO.name, BRAND_INFO.englishName);

  const renderProtectedTool = (feature: FeatureKey | null, node: React.ReactNode) => {
    if (feature === null) return node;
    if (!firebaseUser) {
      return (
        <PermissionLockScreen
          featureLabel={FEATURE_LIST.find((f) => f.key === feature)?.label || 'এই সুবিধা'}
          isLoggedIn={false}
          onGoLogin={() => navigate('account')}
        />
      );
    }
    if (!profile) {
      return (
        <AccountPanel
          isAuthenticated
          authEmail={firebaseUser.email}
          emailVerified={emailVerifiedFlag}
          onEmailVerified={handleEmailVerified}
          profile={null}
          onGoogleLogin={async () => { await signInWithGoogle(); }}
          onCompleteProfile={async (d) => {
            const created = await createOrBootstrapUserProfile({
              uid: firebaseUser.uid,
              email: firebaseUser.email || '',
              ...d,
            });
            setProfile(created);
          }}
          onUpdateProfile={async () => {}}
          onLogout={async () => { await logOut(); }}
          onNavigate={navigate}
        />
      );
    }
    if (needsEmailVerification) {
      return (
        <EmailVerificationScreen
          email={firebaseUser.email}
          onVerified={handleEmailVerified}
          onLogout={async () => { await logOut(); navigate('home'); }}
        />
      );
    }
    if (!isSuperAdmin && profile.status !== 'approved') {
      return (
        <PendingApprovalScreen
          userName={profile.name}
          status={profile.status}
          roleLabel={getRoleLabelBn(profile.role)}
          onLogout={async () => { await logOut(); }}
        />
      );
    }
    if (!hasFeaturePermission(profile, feature)) {
      return (
        <PermissionLockScreen
          featureLabel={FEATURE_LIST.find((f) => f.key === feature)?.label || 'এই সুবিধা'}
          isLoggedIn
          onGoLogin={() => navigate('account')}
        />
      );
    }
    return node;
  };

  const renderSidebarNav = (layoutPrefix: string) => {
    const itemBtnCls = (active: boolean) =>
      `relative w-full rounded-xl px-3 py-2.5 min-h-[40px] text-sm font-bold inline-flex items-center justify-between gap-2 text-left cursor-pointer transition-colors ${
        active
          ? 'text-white dark:text-[#081711]'
          : 'text-[#31443A] dark:text-[#CFE0D6] hover:bg-[#F2F5F2] dark:hover:bg-[#142F25]'
      }`;

    const ActiveBg = ({ active }: { active: boolean }) =>
      active ? (
        <motion.span
          layoutId={`${layoutPrefix}-sidebar-active`}
          transition={SPRING_UI}
          className="absolute inset-0 rounded-xl bg-[#006A4E] dark:bg-[#18C37D] shadow-xs"
        />
      ) : null;

    if (view === 'admin' && isSuperAdmin) {
      return (
        <div className="space-y-4">
          <button
            type="button"
            onClick={() => navigate('home')}
            className="w-full rounded-xl border border-[#E0E7E2] dark:border-[#1D3B2E] px-3 py-2 text-xs font-bold text-[#006A4E] dark:text-[#18C37D] hover:bg-[#E8F4EE] dark:hover:bg-[#16372A] inline-flex items-center gap-2 cursor-pointer transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            {t('মূল সাইটে ফিরুন', 'Back to Site')}
          </button>
          <div>
            <p className="px-3 mb-1.5 text-[11px] font-extrabold tracking-wide text-[#8C6200] dark:text-[#F5B82E] inline-flex items-center gap-1.5">
              <Crown className="w-3.5 h-3.5" /> {t('সুপার অ্যাডমিন মেনু', 'Super Admin Menu')}
            </p>
            <div className="space-y-1">
              {ADMIN_TABS.map((item) => {
                const active = adminTab === item.id;
                const badge = item.id === 'requests' && superAdminPendingCount > 0 ? superAdminPendingCount : undefined;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => changeAdminTab(item.id)}
                    className={itemBtnCls(active)}
                  >
                    <ActiveBg active={active} />
                    <span className="relative z-10 inline-flex items-center gap-2.5 min-w-0">
                      <item.icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{t(item.label, item.labelEn)}</span>
                    </span>
                    {badge !== undefined && (
                      <span className="relative z-10 rounded-md bg-[#C62828] text-white px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums leading-none">
                        {n(badge)}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      );
    }

    if (view === 'admin_panel' && isCandidateAdmin) {
      return (
        <div className="space-y-4">
          <button
            type="button"
            onClick={() => navigate('home')}
            className="w-full rounded-xl border border-[#E0E7E2] dark:border-[#1D3B2E] px-3 py-2 text-xs font-bold text-[#006A4E] dark:text-[#18C37D] hover:bg-[#E8F4EE] dark:hover:bg-[#16372A] inline-flex items-center gap-2 cursor-pointer transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            {t('মূল সাইটে ফিরুন', 'Back to Site')}
          </button>
          <div>
            <p className="px-3 mb-1.5 text-[11px] font-extrabold tracking-wide text-[#006A4E] dark:text-[#18C37D] inline-flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5" /> {t('প্রার্থী প্যানেল মেনু', 'Candidate Panel Menu')}
            </p>
            <div className="space-y-1">
              {CANDIDATE_TABS.map((item) => {
                const active = candidateTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => changeCandidateTab(item.id)}
                    className={itemBtnCls(active)}
                  >
                    <ActiveBg active={active} />
                    <span className="relative z-10 inline-flex items-center gap-2.5 min-w-0">
                      <item.icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{t(item.label, item.labelEn)}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      );
    }

    if (view === 'worker_dashboard' && isWorker) {
      return (
        <div className="space-y-4">
          <button
            type="button"
            onClick={() => navigate('home')}
            className="w-full rounded-xl border border-[#E0E7E2] dark:border-[#1D3B2E] px-3 py-2 text-xs font-bold text-[#006A4E] dark:text-[#18C37D] hover:bg-[#E8F4EE] dark:hover:bg-[#16372A] inline-flex items-center gap-2 cursor-pointer transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            {t('মূল সাইটে ফিরুন', 'Back to Site')}
          </button>
          <div>
            <p className="px-3 mb-1.5 text-[11px] font-extrabold tracking-wide text-[#006A4E] dark:text-[#18C37D]">
              {t('মাঠ কর্মী মেনু', 'Field Worker Menu')}
            </p>
            <div className="space-y-1">
              {WORKER_TABS.map((item) => {
                const active = workerTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => changeWorkerTab(item.id)}
                    className={itemBtnCls(active)}
                  >
                    <ActiveBg active={active} />
                    <span className="relative z-10 inline-flex items-center gap-2.5 min-w-0">
                      <item.icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{t(item.label, item.labelEn)}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      );
    }

    // Main Website Sidebar Menu (every item opens its own separate page)
    const mainItems: Array<{ id: AppView; label: string; icon: typeof Home; badge?: string }> = [
      { id: 'home', label: t('হোম', 'Home'), icon: Home },
      { id: 'videos', label: t('নমুনা ভিডিও', 'Sample Videos'), icon: Video, badge: n(samples.length) },
      { id: 'packages', label: t('প্যাকেজ ও দাম', 'Packages & Pricing'), icon: Package },
      { id: 'order', label: t('ভিডিও অর্ডার', 'Order Video'), icon: ShoppingBag },
    ];

    const toolItems: Array<{ id: AppView; label: string; icon: typeof LayoutGrid }> = [
      { id: 'tools', label: t('সব টুল (১১টি)', 'All Tools (11)'), icon: LayoutGrid },
      { id: 'song', label: t('প্রচার গান স্টুডিও', 'Campaign Song Studio'), icon: Music },
      { id: 'guide', label: t('তথ্য ও গাইড', 'Election Info & Guide'), icon: BookOpen },
      { id: 'slip', label: t('ভোটার স্লিপ মেকার', 'Voter Slip Maker'), icon: FileText },
      { id: 'counter', label: t('ভোটার হিসাব', 'Voter Math'), icon: Calculator },
      { id: 'para', label: t('পাড়া ও বাড়ি কালেকশন', 'Para & House Summary'), icon: Users },
      { id: 'design', label: t('ডিজাইন মেকার', 'Design Maker'), icon: Palette },
      { id: 'idcard', label: t('কর্মী আইডি কার্ড', 'Worker ID Card'), icon: CreditCard },
      { id: 'promise', label: t('প্রতিশ্রুতি ট্র্যাকার', 'Promise Tracker'), icon: ShieldCheck },
      { id: 'map', label: t('ডিজিটাল ম্যাপ', 'Digital Map'), icon: MapPin },
      { id: 'khata', label: t('প্রচার খাতা (৬টি)', 'Campaign Ledgers (6)'), icon: ClipboardList },
      { id: 'posts', label: t('পোস্ট শিডিউল', 'Post Scheduler'), icon: CalendarClock },
    ];

    return (
      <div className="space-y-5">
        <div>
          <p className="px-3 mb-1.5 text-[11px] font-bold text-[#6B7E74] dark:text-[#849E91]">
            {t('প্রধান মেনু', 'Main Menu')}
          </p>
          <div className="space-y-1">
            {mainItems.map((item) => {
              const active = view === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(item.id)}
                  className={itemBtnCls(active)}
                >
                  <ActiveBg active={active} />
                  <span className="relative z-10 inline-flex items-center gap-2.5 min-w-0">
                    <item.icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.badge && (
                    <span
                      className={`relative z-10 rounded-md px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums leading-none ${
                        active
                          ? 'bg-white/20 text-white dark:bg-[#081711]/15 dark:text-[#081711]'
                          : 'bg-[#E8F4EE] dark:bg-[#16372A] text-[#006A4E] dark:text-[#18C37D]'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <p className="px-3 mb-1.5 text-[11px] font-bold text-[#6B7E74] dark:text-[#849E91]">
            {t('প্রচার ও টুলস', 'Campaign & Tools')}
          </p>
          <div className="space-y-1">
            {toolItems.map((item) => {
              const active = view === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(item.id)}
                  className={itemBtnCls(active)}
                >
                  <ActiveBg active={active} />
                  <span className="relative z-10 inline-flex items-center gap-2.5 min-w-0">
                    <item.icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <p className="px-3 mb-1.5 text-[11px] font-bold text-[#6B7E74] dark:text-[#849E91]">
            {t('অ্যাকাউন্ট ও ড্যাশবোর্ড', 'Account & Dashboard')}
          </p>
          <div className="space-y-1">
            {isSuperAdmin && (
              <button
                type="button"
                onClick={() => navigate('admin', { adminTab: 'overview' })}
                className={itemBtnCls(view === 'admin')}
              >
                <ActiveBg active={view === 'admin'} />
                <span className="relative z-10 inline-flex items-center gap-2.5 min-w-0">
                  <Crown className="w-4 h-4 shrink-0 text-[#D99400] dark:text-[#F5B82E]" />
                  <span className="truncate">{t('সুপার অ্যাডমিন', 'Super Admin')}</span>
                </span>
                {superAdminPendingCount > 0 && (
                  <span className="relative z-10 rounded-md bg-[#C62828] text-white px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums leading-none">
                    {n(superAdminPendingCount)}
                  </span>
                )}
              </button>
            )}
            {isCandidateAdmin && (
              <button
                type="button"
                onClick={() => navigate('admin_panel', { candidateTab: 'workers' })}
                className={itemBtnCls(view === 'admin_panel')}
              >
                <ActiveBg active={view === 'admin_panel'} />
                <span className="relative z-10 inline-flex items-center gap-2.5 min-w-0">
                  <Shield className="w-4 h-4 shrink-0" />
                  <span className="truncate">{t('প্রার্থী প্যানেল', 'Candidate Panel')}</span>
                </span>
              </button>
            )}
            {isWorker && (
              <button
                type="button"
                onClick={() => navigate('worker_dashboard', { workerTab: 'overview' })}
                className={itemBtnCls(view === 'worker_dashboard')}
              >
                <ActiveBg active={view === 'worker_dashboard'} />
                <span className="relative z-10 inline-flex items-center gap-2.5 min-w-0">
                  <LayoutDashboard className="w-4 h-4 shrink-0" />
                  <span className="truncate">{t('কর্মী প্যানেল', 'Worker Panel')}</span>
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={() => navigate('account')}
              className={itemBtnCls(view === 'account')}
            >
              <ActiveBg active={view === 'account'} />
              <span className="relative z-10 inline-flex items-center gap-2.5 min-w-0">
                <User className="w-4 h-4 shrink-0" />
                <span className="truncate">
                  {firebaseUser ? t('আমার অ্যাকাউন্ট', 'My Account') : t('লগইন / নিবন্ধন', 'Login / Register')}
                </span>
              </span>
            </button>
          </div>
        </div>
      </div>
    );
  };

  const renderSidebarFooter = () => (
    <div className="p-3 border-t border-[#E0E7E2] dark:border-[#1D3B2E] space-y-2 shrink-0 bg-white dark:bg-[#0B1C15]">
      {!isInstalled && (isInstallable || isIOS) && (
        <button
          type="button"
          onClick={() => (isInstallable ? install() : setShowIOSPrompt(true))}
          className="w-full rounded-xl bg-[#D99400] hover:bg-[#B87D00] text-white text-xs font-extrabold py-2.5 px-3 min-h-[38px] inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
        >
          <Download className="w-3.5 h-3.5" /> {t('অ্যাপ ইনস্টল করুন', 'Install App')}
        </button>
      )}
      <a
        href={`https://wa.me/${BRAND_INFO.whatsappNumber}`}
        target="_blank"
        rel="noopener noreferrer"
        className="w-full rounded-xl bg-[#E8F4EE] dark:bg-[#16372A] text-[#006A4E] dark:text-[#18C37D] text-xs font-extrabold py-2.5 px-3 min-h-[38px] inline-flex items-center justify-center gap-1.5 transition-colors hover:bg-[#D4ECDE] dark:hover:bg-[#1C4736]"
      >
        <MessageCircle className="w-4 h-4" /> WhatsApp: {BRAND_INFO.phonePrimary}
      </a>
    </div>
  );

  return (
    <MotionConfig reducedMotion="user">
      <ErrorBoundary>
        <div className="min-h-screen flex bg-[#FAF8F4] text-[#132019] dark:bg-[#081711] dark:text-[#EFF5F1] transition-colors duration-200">
          {/* DESKTOP PERSISTENT LEFT SIDEBAR (Admin Dashboards Only) */}
          {showAdminSidebar && (
            <aside className="no-print hidden lg:flex lg:flex-col w-[260px] shrink-0 sticky top-0 h-screen bg-white dark:bg-[#0B1C15] border-r border-[#E0E7E2] dark:border-[#1D3B2E] z-30">
              <div className="h-14 px-4 flex items-center justify-between border-b border-[#E0E7E2] dark:border-[#1D3B2E] shrink-0">
                <button
                  type="button"
                  onClick={() => navigate('home')}
                  className="flex items-center gap-2 font-extrabold text-lg text-[#006A4E] dark:text-[#18C37D] whitespace-nowrap cursor-pointer"
                >
                  <BallotLogo />
                  <span>{t(BRAND_INFO.name, BRAND_INFO.englishName)}</span>
                </button>
              </div>
              <nav
                aria-label={t('অ্যাডমিন সাইডবার মেনু', 'Admin sidebar menu')}
                className="flex-1 overflow-y-auto px-3 py-4 no-scrollbar"
              >
                {renderSidebarNav('desktop')}
              </nav>
              {renderSidebarFooter()}
            </aside>
          )}

          {/* MOBILE SLIDE-OVER SIDEBAR DRAWER (Admin Dashboards Only) */}
          <AnimatePresence>
            {showAdminSidebar && drawerOpen && (
              <>
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.2 }}
                  onClick={() => setDrawerOpen(false)}
                  className="no-print fixed inset-0 z-50 bg-[#081711]/60 backdrop-blur-xs lg:hidden"
                />
                <motion.aside
                  initial={{ x: '-100%' }}
                  animate={{ x: 0 }}
                  exit={{ x: '-100%' }}
                  transition={{ duration: 0.28, ease: EASE_CIVIC }}
                  className="no-print fixed inset-y-0 left-0 z-50 w-[280px] max-w-[84vw] bg-white dark:bg-[#0B1C15] border-r border-[#E0E7E2] dark:border-[#1D3B2E] flex flex-col shadow-2xl lg:hidden"
                  aria-label={t('মোবাইল অ্যাডমিন মেনু', 'Mobile admin menu')}
                >
                  <div className="h-14 px-4 flex items-center justify-between border-b border-[#E0E7E2] dark:border-[#1D3B2E] shrink-0">
                    <button
                      type="button"
                      onClick={() => navigate('home')}
                      className="flex items-center gap-2 font-extrabold text-lg text-[#006A4E] dark:text-[#18C37D] cursor-pointer"
                    >
                      <BallotLogo />
                      <span>{t(BRAND_INFO.name, BRAND_INFO.englishName)}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDrawerOpen(false)}
                      aria-label={t('মেনু বন্ধ করুন', 'Close menu')}
                      className="w-9 h-9 rounded-xl border border-[#E0E7E2] dark:border-[#1D3B2E] flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <nav className="flex-1 overflow-y-auto px-3 py-4 no-scrollbar">
                    {renderSidebarNav('mobile')}
                  </nav>
                  {renderSidebarFooter()}
                </motion.aside>
              </>
            )}
          </AnimatePresence>

          {/* MAIN CONTENT COLUMN */}
          <div className="flex-1 min-w-0 flex flex-col min-h-screen">
            {/* Sticky Top Bar */}
            <header className="no-print sticky top-0 z-40 h-14 bg-[#FAF8F4]/95 dark:bg-[#081711]/95 backdrop-blur-md border-b border-[#E0E7E2] dark:border-[#1D3B2E]">
              <div
                className={`h-full flex items-center justify-between gap-1.5 sm:gap-3 ${
                  showAdminSidebar ? 'px-3 sm:px-5' : 'max-w-7xl mx-auto px-2.5 sm:px-6'
                }`}
              >
                {showAdminSidebar ? (
                  <div className="flex items-center gap-2.5 min-w-0">
                    <button
                      type="button"
                      onClick={() => setDrawerOpen(true)}
                      aria-label={t('মেনু খুলুন', 'Open menu')}
                      className="lg:hidden w-9 h-9 rounded-xl border border-[#E0E7E2] dark:border-[#1D3B2E] bg-white dark:bg-[#0F241C] flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      <Menu className="w-4.5 h-4.5" />
                    </button>
                    <div className="min-w-0">
                      <p className="hidden sm:block text-[10px] font-bold text-[#6B7E74] dark:text-[#849E91] leading-none">
                        {currentSectionLabel}
                      </p>
                      <p className="text-sm sm:text-base font-extrabold text-[#132019] dark:text-[#EFF5F1] truncate leading-tight">
                        {currentPageTitle}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-3 lg:gap-6 min-w-0">
                    <button
                      type="button"
                      onClick={() => navigate('home')}
                      className="flex items-center gap-1.5 sm:gap-2 font-extrabold text-[15px] sm:text-lg text-[#006A4E] dark:text-[#18C37D] whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <BallotLogo />
                      <span>{t(BRAND_INFO.name, BRAND_INFO.englishName)}</span>
                    </button>
                    <nav
                      aria-label={t('প্রধান নেভিগেশন', 'Primary navigation')}
                      className="hidden md:flex items-center gap-1"
                    >
                      {topNavItems.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => navigate(item.id)}
                          aria-current={item.active ? 'page' : undefined}
                          className={`rounded-xl px-2.5 lg:px-3 py-1.5 text-sm font-bold whitespace-nowrap cursor-pointer transition-colors ${
                            item.active
                              ? 'bg-[#E8F4EE] dark:bg-[#16372A] text-[#006A4E] dark:text-[#18C37D]'
                              : 'text-[#51665A] dark:text-[#9CB5A8] hover:text-[#132019] dark:hover:text-[#EFF5F1] hover:bg-[#F2F5F2] dark:hover:bg-[#142F25]'
                          }`}
                        >
                          {t(item.label, item.labelEn)}
                        </button>
                      ))}
                    </nav>
                  </div>
                )}

                <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                  <LanguageToggleButton />
                  {!showAdminSidebar && !isInstalled && (
                    <button
                      type="button"
                      onClick={() => (isInstallable ? install() : setShowIOSPrompt(true))}
                      aria-label={t('অ্যাপ ইনস্টল করুন', 'Install app')}
                      className="sm:hidden w-8 h-8 rounded-full bg-[#F5B82E] hover:bg-[#D99400] text-[#081711] flex items-center justify-center shrink-0 cursor-pointer transition-colors shadow-xs"
                    >
                      <Download className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setDarkMode(!darkMode)}
                    aria-label={t('থিম পরিবর্তন করুন', 'Toggle theme')}
                    className="w-8 h-8 sm:w-9 sm:h-9 rounded-full border border-[#E0E7E2] dark:border-[#1D3B2E] hover:bg-[#F2F5F2] dark:hover:bg-[#142F25] flex items-center justify-center text-[#132019] dark:text-[#EFF5F1] cursor-pointer transition-colors shrink-0"
                  >
                    {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                  </button>
                  {showAdminSidebar ? (
                    <button
                      type="button"
                      onClick={() => navigate('home')}
                      aria-label={t('মূল সাইটে ফিরুন', 'Back to site')}
                      className="rounded-full border border-[#E0E7E2] dark:border-[#1D3B2E] hover:bg-[#F2F5F2] dark:hover:bg-[#142F25] text-[#132019] dark:text-[#EFF5F1] text-xs font-extrabold px-2.5 sm:px-3 py-1.5 min-h-[34px] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
                    >
                      <Home className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">{t('মূল সাইট', 'Site')}</span>
                    </button>
                  ) : (
                    <a
                      href={`https://wa.me/${BRAND_INFO.whatsappNumber}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={t('WhatsApp-এ যোগাযোগ করুন', 'Contact on WhatsApp')}
                      className="flex w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-[#18C37D] hover:bg-[#12A368] text-[#081711] items-center justify-center transition-colors shrink-0 shadow-xs"
                    >
                      <MessageCircle className="w-4 h-4" />
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => navigate(accountTargetView)}
                    className="rounded-full bg-[#006A4E] hover:bg-[#00513B] text-white dark:bg-[#0B231A] dark:hover:bg-[#14372A] dark:border dark:border-[#18C37D]/70 dark:text-[#18C37D] text-xs font-extrabold px-2.5 sm:px-3.5 h-8 sm:h-9 inline-flex items-center gap-1 sm:gap-1.5 whitespace-nowrap cursor-pointer transition-colors shrink-0"
                  >
                    {isSuperAdmin ? <Crown className="w-3.5 h-3.5" /> : <User className="w-3.5 h-3.5" />}
                    <span className="hidden sm:inline">
                      {!authReady
                        ? '...'
                        : isSuperAdmin
                          ? t('সুপার অ্যাডমিন', 'Super Admin')
                          : isCandidateAdmin
                            ? t('প্রার্থী প্যানেল', 'Candidate')
                            : isWorker
                              ? t('কর্মী প্যানেল', 'Worker')
                              : firebaseUser
                                ? t('অ্যাকাউন্ট', 'Account')
                                : t('লগইন', 'Login')}
                    </span>
                    <span className="sm:hidden">
                      {!authReady
                        ? '...'
                        : isSuperAdmin || isCandidateAdmin || isWorker
                          ? t('প্যানেল', 'Panel')
                          : firebaseUser
                            ? t('অ্যাকাউন্ট', 'Account')
                            : t('লগইন', 'Login')}
                    </span>
                    {isSuperAdmin && superAdminPendingCount > 0 && (
                      <span
                        className="inline-flex items-center justify-center rounded-full bg-[#C62828] text-white px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums leading-none"
                        aria-label={t(`${toBengaliDigits(superAdminPendingCount)}টি অপেক্ষমাণ নিবন্ধন`, `${superAdminPendingCount} pending registrations`)}
                      >
                        {n(superAdminPendingCount)}
                      </span>
                    )}
                  </button>
                </div>
              </div>
            </header>

            {/* Device Binding Gate */}
            {profile && <DeviceGate profile={profile} />}

            {/* Worker duty-hours live indicator */}
            {profile?.role === 'worker' && profile.locationConsent && profile.onDuty && (
              <div className="no-print bg-[#E8F4EE] dark:bg-[#142F25] border-b border-[#006A4E]/15 text-[#006A4E] dark:text-[#18C37D] text-xs font-bold text-center py-1.5 px-4">
                {t(
                  'ডিউটি চালু — আপনার লাইভ অবস্থান শুধু আপনার প্রার্থী অ্যাডমিন ও সুপার অ্যাডমিন দেখছেন',
                  'On Duty — your live location is only visible to your Candidate Admin & Super Admin',
                )}
              </div>
            )}

            {/* Mobile PWA Install Banner */}
            {!isInstalled && !installDismissed && (isInstallable || isIOS) && (
              <div className="no-print sm:hidden bg-[#00513B] text-white px-3.5 py-2 flex items-center justify-between gap-2 text-xs">
                <span className="font-bold">
                  {t('ভোটের মাঠ অ্যাপ ফোনে ইনস্টল করুন', 'Install Voter Math on your phone')}
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => (isInstallable ? install() : setShowIOSPrompt(true))}
                    className="rounded-full bg-[#F5B82E] text-[#081711] font-extrabold px-3 py-1 cursor-pointer inline-flex items-center gap-1"
                  >
                    <Download className="w-3 h-3" /> {t('ইনস্টল করুন', 'Install')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setInstallDismissed(true)}
                    aria-label={t('বন্ধ করুন', 'Close')}
                    className="px-1.5 py-1 text-white/80 font-bold cursor-pointer"
                  >
                    ✕
                  </button>
                </div>
              </div>
            )}

            {/* Offline & Sync Queue Indicator */}
            {(!isOnline || pendingSyncCount > 0 || justSyncedMsg) && (
              <div
                className={`no-print text-xs font-bold py-1.5 px-4 flex flex-wrap items-center justify-center gap-2 ${
                  !isOnline
                    ? 'bg-[#D99400] text-white'
                    : pendingSyncCount > 0
                      ? 'bg-[#FFF3CD] text-[#664D03]'
                      : 'bg-[#E8F4EE] text-[#006A4E]'
                }`}
              >
                {!isOnline ? (
                  <WifiOff className="w-4 h-4 shrink-0" />
                ) : pendingSyncCount > 0 ? (
                  <RefreshCw className={`w-4 h-4 shrink-0 ${syncingQueue ? 'animate-spin' : ''}`} />
                ) : (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                )}
                <span>
                  {justSyncedMsg ||
                    (lang === 'en'
                      ? !isOnline
                        ? `Offline mode — ${pendingSyncCount} items queued`
                        : pendingSyncCount > 0
                          ? syncingQueue
                            ? `Syncing ${pendingSyncCount} offline entries...`
                            : `${pendingSyncCount} offline entries waiting to sync`
                          : 'Synced'
                      : formatSyncStatusBn({ isOnline, pendingCount: pendingSyncCount, syncing: syncingQueue }))}
                </span>
                {isOnline && pendingSyncCount > 0 && !syncingQueue && (
                  <button
                    type="button"
                    onClick={runSync}
                    className="rounded-lg bg-[#006A4E] text-white px-2.5 py-0.5 text-[11px] font-bold cursor-pointer"
                  >
                    {t('সিঙ্ক করুন', 'Sync Now')}
                  </button>
                )}
              </div>
            )}

            {/* Dedicated Page Content Area */}
            <main className={`flex-1 ${showAdminSidebar ? '' : 'pb-20 md:pb-0'}`}>
              <AnimatePresence mode="wait">
                {isFullWidthPublic ? (
                  <PageTransition key={view}>
                    {view === 'home' && (
                      <PublicHome
                        samples={samples}
                        onOpenSample={setActiveSample}
                        onNavigate={navigate}
                      />
                    )}
                    {view === 'videos' && (
                      <VideosPage
                        samples={samples}
                        onOpenSample={setActiveSample}
                        onNavigate={navigate}
                      />
                    )}
                    {view === 'packages' && (
                      <PackagesPage
                        onSelectQuantity={setSelectedQuantity}
                        onNavigate={navigate}
                      />
                    )}
                    {view === 'order' && (
                      <OrderPage
                        selectedSampleCode={selectedSampleCode}
                        selectedQuantity={selectedQuantity}
                        currentUid={firebaseUser?.uid}
                      />
                    )}
                  </PageTransition>
                ) : (
                  <PageTransition
                    key={view}
                    className={isDashboardView ? 'max-w-[1320px] mx-auto px-3 sm:px-5 py-5' : 'max-w-6xl mx-auto px-4 sm:px-6 py-7'}
                  >
                    {view === 'tools' && (
                      <div className="space-y-6">
                        <div className="space-y-1">
                          <p className="text-xs font-bold text-[#006A4E] dark:text-[#18C37D]">
                            {t('সম্পূর্ণ টুলকিট', 'Full Toolkit')}
                          </p>
                          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#132019] dark:text-[#EFF5F1]">
                            {t('সব টুল ও সুবিধা', 'All Tools & Features')}
                          </h1>
                          <p className="text-sm text-[#51665A] dark:text-[#9CB5A8]">
                            {t(
                              'তথ্য গাইড ও প্রচার গান স্টুডিও সবার জন্য উন্মুক্ত। অন্যান্য টুল অনুমোদনের পর চালু হবে।',
                              'Election Guide and Campaign Song Studio are open to everyone. Other tools unlock after approval.',
                            )}
                          </p>
                        </div>
                        <StaggerGrid className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                          {TOOL_CARDS.map((card) => {
                            const unlocked = !card.feature || hasFeaturePermission(profile, card.feature);
                            return (
                              <StaggerItem key={card.view}>
                                <button
                                  type="button"
                                  onClick={() => navigate(card.view)}
                                  className="group w-full h-full rounded-2xl bg-white dark:bg-[#0F241C] border border-[#E0E7E2] dark:border-[#1D3B2E] hover:border-[#006A4E]/50 dark:hover:border-[#18C37D]/50 p-5 text-left transition-all cursor-pointer flex items-start gap-4"
                                >
                                  <span className="w-11 h-11 rounded-xl bg-[#E8F4EE] dark:bg-[#16372A] text-[#006A4E] dark:text-[#18C37D] flex items-center justify-center shrink-0">
                                    <card.icon className="w-5 h-5" />
                                  </span>
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-start justify-between gap-2">
                                      <h2 className="font-extrabold text-base text-[#132019] dark:text-[#EFF5F1]">
                                        {t(card.title, card.titleEn)}
                                      </h2>
                                      <ArrowRight className="w-4 h-4 text-[#51665A] dark:text-[#9CB5A8] group-hover:translate-x-0.5 transition-transform shrink-0 mt-1" />
                                    </div>
                                    <p className="text-xs text-[#51665A] dark:text-[#9CB5A8] mt-1 leading-relaxed">
                                      {t(card.desc, card.descEn)}
                                    </p>
                                    <p className={`text-[11px] font-bold mt-2.5 ${unlocked ? 'text-[#006A4E] dark:text-[#18C37D]' : 'text-[#C62828] dark:text-[#EF5350]'}`}>
                                      {unlocked ? t('চালু আছে', 'Available') : t('অনুমোদন সাপেক্ষে', 'Approval Required')}
                                    </p>
                                  </div>
                                </button>
                              </StaggerItem>
                            );
                          })}
                        </StaggerGrid>
                      </div>
                    )}

                    {view === 'account' && (
                      <AccountPanel
                        isAuthenticated={Boolean(firebaseUser)}
                        authEmail={firebaseUser?.email}
                        emailVerified={emailVerifiedFlag}
                        onEmailVerified={handleEmailVerified}
                        profile={profile}
                        onGoogleLogin={async () => { await signInWithGoogle(); }}
                        onCompleteProfile={async (data) => {
                          if (!firebaseUser) return;
                          const created = await createOrBootstrapUserProfile({
                            uid: firebaseUser.uid,
                            email: firebaseUser.email || '',
                            ...data,
                          });
                          setProfile(created);
                        }}
                        onUpdateProfile={async (patch) => {
                          if (!profile) return;
                          await updateOwnUserProfile(profile.uid, patch);
                          setProfile({ ...profile, ...patch });
                        }}
                        onLogout={async () => {
                          await logOut();
                          navigate('home');
                        }}
                        onNavigate={navigate}
                      />
                    )}

                    {view === 'admin' &&
                      (isSuperAdmin && profile ? (
                        <AdminPanel
                          currentUser={profile}
                          samples={samples}
                          onSamplesChanged={loadSamples}
                          activeTab={adminTab}
                          onTabChange={changeAdminTab}
                          hideSidebar
                        />
                      ) : (
                        <PermissionLockScreen
                          featureLabel="সুপার অ্যাডমিন প্যানেল"
                          isLoggedIn={Boolean(firebaseUser)}
                          onGoLogin={() => navigate('account')}
                        />
                      ))}

                    {view === 'admin_panel' &&
                      (needsEmailVerification && profile ? (
                        <EmailVerificationScreen
                          email={firebaseUser?.email}
                          onVerified={handleEmailVerified}
                          onLogout={async () => { await logOut(); navigate('home'); }}
                        />
                      ) : isCandidateAdmin && profile ? (
                        <CandidateAdminPanel
                          profile={profile}
                          onNavigate={navigate}
                          activeTab={candidateTab}
                          onTabChange={changeCandidateTab}
                          hideSidebar
                        />
                      ) : profile && !isSuperAdmin && profile.status !== 'approved' ? (
                        <PendingApprovalScreen
                          userName={profile.name}
                          status={profile.status}
                          roleLabel="প্রার্থী (অ্যাডমিন)"
                          onLogout={async () => { await logOut(); navigate('home'); }}
                        />
                      ) : (
                        <PermissionLockScreen
                          featureLabel="প্রার্থী (অ্যাডমিন) প্যানেল"
                          isLoggedIn={Boolean(firebaseUser)}
                          onGoLogin={() => navigate('account')}
                        />
                      ))}

                    {view === 'worker_dashboard' &&
                      (needsEmailVerification && profile ? (
                        <EmailVerificationScreen
                          email={firebaseUser?.email}
                          onVerified={handleEmailVerified}
                          onLogout={async () => { await logOut(); navigate('home'); }}
                        />
                      ) : isWorker && profile ? (
                        <FieldWorkerDashboard
                          profile={profile}
                          activeTab={workerTab}
                          onTabChange={changeWorkerTab}
                          hideTabs={false}
                          onToggleDutyLocation={async (nextOnDuty, nextConsent) => {
                            const nowIso = new Date().toISOString();
                            const patch: Partial<AppUserProfile> = {
                              locationConsent: nextConsent,
                              onDuty: nextOnDuty && nextConsent,
                              ...(nextOnDuty && nextConsent ? { dutyStartedAt: nowIso } : {}),
                            };
                            await updateOwnUserProfile(profile.uid, {
                              locationConsent: Boolean(patch.locationConsent),
                              onDuty: Boolean(patch.onDuty),
                              ...(patch.dutyStartedAt ? { dutyStartedAt: patch.dutyStartedAt } : {}),
                            });
                            setProfile({ ...profile, ...patch });
                            if ((!nextOnDuty || !nextConsent) && getTenantCandidateId(profile)) {
                              pushWorkerLocation({
                                uid: profile.uid,
                                candidateId: getTenantCandidateId(profile),
                                name: profile.name,
                                roleLabel: profile.workerRoleLabel,
                                area: profile.workerArea || profile.union,
                                lat: 25.7985,
                                lng: 88.4585,
                                sharing: false,
                                onDuty: false,
                                dutyEndedAt: nowIso,
                              }).catch(() => {});
                            }
                          }}
                        />
                      ) : profile && !isSuperAdmin && profile.status !== 'approved' ? (
                        <PendingApprovalScreen
                          userName={profile.name}
                          status={profile.status}
                          roleLabel={getRoleLabelBn(profile.role)}
                          onLogout={async () => { await logOut(); navigate('home'); }}
                        />
                      ) : (
                        <PermissionLockScreen
                          featureLabel="মাঠ কর্মী ড্যাশবোর্ড"
                          isLoggedIn={Boolean(firebaseUser)}
                          onGoLogin={() => navigate('account')}
                        />
                      ))}

                    {view === 'slip' && renderProtectedTool('slip', <VoterSlipMaker ownerUid={tenantCandidateId} />)}
                    {view === 'counter' && renderProtectedTool('counter', <VoterCounterTool ownerUid={tenantCandidateId} />)}
                    {view === 'para' && renderProtectedTool('para', <ParaCollectionTool ownerUid={tenantCandidateId} />)}
                    {view === 'design' && renderProtectedTool('design', <DesignMakerTool />)}
                    {view === 'idcard' && renderProtectedTool('idcard', <WorkerIdCardTool ownerUid={tenantCandidateId} />)}
                    {view === 'promise' && renderProtectedTool('promise', <PromiseTrackerTool ownerUid={tenantCandidateId} />)}
                    {view === 'map' && renderProtectedTool('map', <MapAndMovementTool ownerUid={tenantCandidateId} />)}
                    {view === 'khata' && renderProtectedTool('khata', <SixLedgersTool ownerUid={tenantCandidateId} />)}
                    {view === 'posts' &&
                      renderProtectedTool(
                        'posts',
                        <PostSchedulerTool
                          ownerUid={tenantCandidateId}
                          ownerName={profile?.name || 'প্রার্থী'}
                          canApprove={isCandidateAdmin || isSuperAdmin}
                        />,
                      )}
                    {view === 'guide' && renderProtectedTool(null, <ElectionGuideTool />)}
                    {view === 'song' && renderProtectedTool(null, <CampaignSongStudio />)}
                  </PageTransition>
                )}
              </AnimatePresence>
            </main>
          </div>

          {/* Fixed Mobile Bottom Navigation Bar (Non-Admin Views) */}
          {!showAdminSidebar && (
            <nav
              aria-label={t('মোবাইল নিচের নেভিগেশন', 'Mobile bottom navigation')}
              className="no-print md:hidden fixed bottom-0 left-0 right-0 z-50 bg-white dark:bg-[#061812] border-t border-[#E0E7E2] dark:border-[#1D3B2E] pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_18px_rgba(0,0,0,0.12)]"
            >
              <div className="grid grid-cols-5 h-16">
                {mobileBottomNavItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={`${item.id}-${item.labelEn}`}
                      type="button"
                      onClick={() => navigate(item.id)}
                      aria-current={item.active ? 'page' : undefined}
                      className={`relative flex flex-col items-center justify-center gap-1 text-[11px] font-bold cursor-pointer transition-colors ${
                        item.active
                          ? 'text-[#006A4E] dark:text-[#18C37D]'
                          : 'text-[#51665A] dark:text-[#A9C2B5] hover:text-[#132019] dark:hover:text-[#EFF5F1]'
                      }`}
                    >
                      <Icon className="w-5 h-5" />
                      <span className="leading-tight py-0.5 truncate max-w-[68px]">{t(item.label, item.labelEn)}</span>
                    </button>
                  );
                })}
              </div>
            </nav>
          )}

          {/* Sample Video Modal */}
          <SampleVideoModal
            sample={activeSample}
            onClose={() => setActiveSample(null)}
            onOrderSimilar={handleOrderSimilar}
          />

          {/* iOS Install Guide Modal */}
          <AnimatePresence>
            {showIOSPrompt && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-[60] flex items-center justify-center bg-[#081711]/70 backdrop-blur-sm p-4"
                onClick={() => setShowIOSPrompt(false)}
              >
                <motion.div
                  initial={{ opacity: 0, scale: 0.94, y: 12 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  transition={{ duration: 0.22, ease: EASE_CIVIC }}
                  className="max-w-sm w-full rounded-2xl bg-white dark:bg-[#0F241C] border border-[#E0E7E2] dark:border-[#1D3B2E] p-6 space-y-4"
                  onClick={(e) => e.stopPropagation()}
                >
                  <h3 className="text-lg font-extrabold">{t('iPhone/iPad-এ ইনস্টল করুন', 'Install on iPhone/iPad')}</h3>
                  <p className="text-sm text-[#51665A] dark:text-[#9CB5A8] leading-relaxed">
                    {t('১. Safari-এর নিচে ', '1. Tap ')}<strong>Share</strong>{t(' বাটনে চাপ দিন।', ' at the bottom of Safari.')}
                    <br />
                    {t('২. ', '2. Select ')}<strong>Add to Home Screen</strong>{t(' নির্বাচন করুন।', '.')}
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowIOSPrompt(false)}
                    className="w-full rounded-xl bg-[#006A4E] text-white font-bold py-2.5 min-h-[44px] text-sm cursor-pointer"
                  >
                    {t('বুঝেছি', 'Got it')}
                  </button>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </ErrorBoundary>
    </MotionConfig>
  );
}
