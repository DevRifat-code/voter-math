import { useEffect, useState } from 'react';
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
import { PublicHome } from './components/PublicHome';
import { SampleVideoModal } from './components/SampleVideoModal';
import { AccountPanel } from './components/AccountPanel';
import { EmailVerificationScreen, PendingApprovalScreen, PermissionLockScreen } from './components/PermissionLock';
import { AdminPanel } from './components/AdminPanel'; import { PosterStudio } from './components/PosterStudio'; import { LiveSafety } from './components/LiveSafety'; import { DeviceGate } from './components/DeviceBinding.tsx/DeviceBinding';
import { CandidateAdminPanel } from './components/CandidateAdminPanel';
import { FieldWorkerDashboard } from './components/FieldWorkerDashboard';
import { ParaCollectionTool, VoterCounterTool, VoterSlipMaker } from './components/tools/VoterTools';
import { DesignMakerTool, WorkerIdCardTool } from './components/tools/DesignAndIdTools';
import { PostSchedulerTool, PromiseTrackerTool, SixLedgersTool } from './components/tools/PromiseAndLedgerTools';
import { MapAndMovementTool } from './components/tools/MapAndMovementTool';
import { CampaignSongStudio, ElectionGuideTool } from './components/tools/GuideAndSongTools';

function BallotLogo() {
  return (
    <span className="w-9 h-9 rounded-full bg-[#006A4E] flex items-center justify-center shrink-0 shadow-sm">
      <svg viewBox="0 0 36 36" className="w-5 h-5" aria-hidden="true">
        <rect x="7" y="16" width="22" height="14" rx="3" fill="#FFF8EC" />
        <rect x="7" y="16" width="22" height="4" rx="1.5" fill="#F2A900" />
        <rect x="12" y="6" width="12" height="11" rx="2" fill="#FFFFFF" />
        <circle cx="18" cy="11.5" r="2.8" fill="#D32F2F" />
        <circle cx="18" cy="24.5" r="2.5" fill="#006A4E" />
      </svg>
    </span>
  );
}

const TOOL_CARDS: Array<{ view: AppView; feature?: FeatureKey; title: string; desc: string; icon: typeof FileText }> = [
  { view: 'song', feature: 'song', title: 'প্রচার গান স্টুডিও', desc: 'ছেলে-মেয়ে দুই কণ্ঠে বিটসহ প্রচার গান', icon: Music },
  { view: 'slip', feature: 'slip', title: 'ভোটার স্লিপ মেকার', desc: 'CSV আপলোড ও A4 কাটার লাইনসহ প্রিন্ট', icon: FileText },
  { view: 'counter', feature: 'counter', title: 'ভোটার হিসাব', desc: 'সমর্থক গণনা, জয়ের লক্ষ্য ও ভোটের দিন', icon: Calculator },
  { view: 'para', feature: 'para', title: 'পাড়া ও বাড়ি কালেকশন', desc: 'পাড়া ও বাড়িভিত্তিক অটো তালিকা', icon: Users },
  { view: 'design', feature: 'design', title: 'ডিজাইন মেকার', desc: 'লিফলেট, ব্যানার, ফেস্টুন ও Facebook পোস্ট', icon: Palette },
  { view: 'idcard', feature: 'idcard', title: 'কর্মী আইডি কার্ড', desc: 'সামনে-পেছনে প্রিভিউ ও প্রিন্ট গ্রিড', icon: CreditCard },
  { view: 'promise', feature: 'promise', title: 'প্রতিশ্রুতি ট্র্যাকার', desc: 'পাড়াভিত্তিক প্রতিশ্রুতি ও অবস্থা', icon: ShieldCheck },
  { view: 'map', feature: 'map', title: 'ডিজিটাল ম্যাপ ও মুভমেন্ট', desc: 'এলাকার রাস্তা, পিন ও প্রচার লগ', icon: MapPin },
  { view: 'guide', title: 'তথ্য ও গাইড (ফ্রি)', desc: 'তারিখ, প্রতীক, আচরণবিধি ও যোগ্যতা যাচাই', icon: BookOpen },
  { view: 'khata', feature: 'khata', title: 'প্রচার খাতা (৬টি)', desc: 'এজেন্ট, কর্মী, বুথ, বৈঠক, খরচ ও প্রতিশ্রুতি', icon: ClipboardList },
  { view: 'posts', feature: 'posts', title: 'পোস্ট শিডিউল', desc: 'অনুমোদনভিত্তিক Facebook/WhatsApp শিডিউল', icon: CalendarClock },
];

export default function App() {
  const [view, setView] = useState<AppView>('home');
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
        // Always ensure master admin email behaves as active super_admin in UI even for legacy role='admin' docs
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

  // Opt-in DUTY-HOURS live worker GPS tracking (STRICTLY worker-only when BOTH locationConsent AND onDuty are ON; NEVER tracks admin!)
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

  const navigate = (next: AppView) => {
    setView(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOrderSimilar = (sample: SampleVideoItem) => {
    setActiveSample(null);
    setSelectedSampleCode(sample.code);
    setView('home');
    window.setTimeout(() => {
      const el = document.getElementById('order');
      if (el) el.scrollIntoView({ behavior: 'smooth' });
    }, 100);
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
        // Keep current profile state
      }
    }
  };

  // Keep live pending candidate registration badge synced in header ONLY for Super Admin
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

  const renderProtectedTool = (feature: FeatureKey | null, node: React.ReactNode) => {
    // Guide and Song Studio demo are openly accessible without login for immediate utility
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

  return (
    <ErrorBoundary>
      <div className="min-h-screen flex flex-col bg-[#FFF8EC] text-[#1A1A1A] dark:bg-[#0B1F17] dark:text-[#F1F5F2] pb-20 lg:pb-0">
        {/* 1. Sticky Top Header (Clean 3-zone contract, compact height) */}
        <header className="no-print sticky top-0 z-40 h-14 bg-[#FFF8EC]/95 dark:bg-[#0B1F17]/95 backdrop-blur-md border-b border-[#DCE6DE] dark:border-[#214738]">
          <div className="max-w-6xl h-full mx-auto px-3 sm:px-4 flex items-center justify-between gap-4">
            {/* Zone 1: Brand wordmark */}
            <button
              type="button"
              onClick={() => navigate('home')}
              className="flex items-center gap-2 font-extrabold text-lg text-[#006A4E] dark:text-[#19C37D] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <BallotLogo />
              <span>{BRAND_INFO.name}</span>
            </button>

            {/* Zone 2: Desktop concise single-line nav links */}
            <nav className="hidden lg:flex items-center gap-5 text-sm font-bold text-[#1A1A1A] dark:text-[#E7F0EA]">
              <button type="button" onClick={() => navigate('home')} className={`whitespace-nowrap hover:text-[#006A4E] cursor-pointer ${view === 'home' ? 'text-[#006A4E] dark:text-[#19C37D]' : ''}`}>হোম</button>
              <button
                type="button"
                onClick={() => {
                  navigate('home');
                  window.setTimeout(() => document.getElementById('video')?.scrollIntoView({ behavior: 'smooth' }), 80);
                }}
                className="whitespace-nowrap hover:text-[#006A4E] cursor-pointer"
              >
                প্রচার ভিডিও
              </button>
              <button type="button" onClick={() => navigate('slip')} className={`whitespace-nowrap hover:text-[#006A4E] cursor-pointer ${view === 'slip' ? 'text-[#006A4E] dark:text-[#19C37D]' : ''}`}>ভোটার স্লিপ</button>
              <button type="button" onClick={() => navigate('counter')} className={`whitespace-nowrap hover:text-[#006A4E] cursor-pointer ${view === 'counter' ? 'text-[#006A4E] dark:text-[#19C37D]' : ''}`}>ভোটার হিসাব</button>
              <button type="button" onClick={() => navigate('guide')} className={`whitespace-nowrap hover:text-[#006A4E] cursor-pointer ${view === 'guide' ? 'text-[#006A4E] dark:text-[#19C37D]' : ''}`}>ভোট কবে</button>
              <button type="button" onClick={() => navigate('tools')} className={`whitespace-nowrap hover:text-[#006A4E] cursor-pointer ${view === 'tools' ? 'text-[#006A4E] dark:text-[#19C37D]' : ''}`}>সব টুল</button>
            </nav>

            {/* Zone 3: Actions */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {!isInstalled && (isInstallable || isIOS) && (
                <button
                  type="button"
                  onClick={() => (isInstallable ? install() : setShowIOSPrompt(true))}
                  aria-label="অ্যাপ ইনস্টল করুন"
                  className="inline-flex items-center gap-1 rounded-full bg-[#F2A900] text-[#1A1A1A] text-xs font-extrabold px-2.5 sm:px-3 py-1.5 min-h-[34px] whitespace-nowrap cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">অ্যাপ ইনস্টল</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setDarkMode(!darkMode)}
                aria-label="থিম পরিবর্তন করুন"
                className="w-9 h-9 rounded-full border border-[#DCE6DE] dark:border-[#214738] flex items-center justify-center text-[#1A1A1A] dark:text-white cursor-pointer"
              >
                {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
              <a
                href={`https://wa.me/${BRAND_INFO.whatsappNumber}`}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="WhatsApp-এ যোগাযোগ করুন"
                className="rounded-full bg-[#006A4E] dark:bg-[#19C37D] text-white dark:text-[#0B1F17] text-xs font-bold px-3 py-2 min-h-[36px] inline-flex items-center gap-1 whitespace-nowrap"
              >
                <MessageCircle className="w-4 h-4" />
                <span className="hidden sm:inline">WhatsApp</span>
              </a>
              <button
                type="button"
                onClick={() =>
                  navigate(
                    isSuperAdmin && view !== 'admin'
                      ? 'admin'
                      : isCandidateAdmin && view !== 'admin_panel'
                        ? 'admin_panel'
                        : isWorker && view !== 'worker_dashboard'
                          ? 'worker_dashboard'
                          : 'account',
                  )
                }
                className="rounded-full border border-[#006A4E] dark:border-[#19C37D] text-[#006A4E] dark:text-[#19C37D] text-xs font-bold px-3 py-2 min-h-[36px] inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
              >
                {isSuperAdmin ? <Crown className="w-3.5 h-3.5" /> : <User className="w-3.5 h-3.5" />}
                <span>
                  {!authReady
                    ? '...'
                    : isSuperAdmin
                      ? 'সুপার অ্যাডমিন'
                      : isCandidateAdmin
                        ? 'প্রার্থী প্যানেল'
                        : isWorker
                          ? 'কর্মী প্যানেল'
                          : firebaseUser
                            ? 'অ্যাকাউন্ট'
                            : 'লগইন'}
                </span>
                {isSuperAdmin && superAdminPendingCount > 0 && (
                  <span
                    className="ml-0.5 inline-flex items-center justify-center rounded-full bg-[#D32F2F] text-white px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums leading-none"
                    aria-label={`${toBengaliDigits(superAdminPendingCount)}টি অপেক্ষমাণ নিবন্ধন`}
                  >
                    {toBengaliDigits(superAdminPendingCount)}
                  </span>
                )}
              </button>
            </div>
          </div>
        </header>

        {/* Worker duty-hours live location indicator */}
        <DeviceGate profile={profile} />{profile && <LiveSafety profile={profile} />}{profile?.role === 'worker' && <PosterStudio profile={profile} />} {profile?.role === 'worker' && profile.locationConsent && profile.onDuty && (
          <div className="no-print bg-[#E6F4EA] dark:bg-[#16372A] text-[#006A4E] dark:text-[#19C37D] text-xs font-bold text-center py-1 px-4">
            ডিউটি চালু — আপনার লাইভ অবস্থান শুধুমাত্র আপনার প্রার্থী অ্যাডমিন ও সুপার অ্যাডমিন দেখছেন
          </div>
        )}

        {/* Mobile PWA Install Banner (always visible on mobile when installable or iOS) */}
        {!isInstalled && !installDismissed && (isInstallable || isIOS) && (
          <div className="no-print sm:hidden bg-[#006A4E] text-white px-3 py-2 flex items-center justify-between gap-2 text-xs">
            <span className="font-bold">ভোটের মাঠ অ্যাপ ফোনে ইনস্টল করুন</span>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => (isInstallable ? install() : setShowIOSPrompt(true))}
                className="rounded-full bg-[#F2A900] text-[#1A1A1A] font-extrabold px-3 py-1 cursor-pointer inline-flex items-center gap-1"
              >
                <Download className="w-3 h-3" /> ইনস্টল করুন
              </button>
              <button
                type="button"
                onClick={() => setInstallDismissed(true)}
                aria-label="বন্ধ করুন"
                className="px-1.5 py-1 text-white/80 font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>
          </div>
        )}

        {/* Offline & Sync Queue indicator */}
        {(!isOnline || pendingSyncCount > 0 || justSyncedMsg) && (
          <div
            className={`no-print text-xs font-bold py-1.5 px-4 flex flex-wrap items-center justify-center gap-2 ${
              !isOnline
                ? 'bg-[#F2A900] text-[#1A1A1A]'
                : pendingSyncCount > 0
                  ? 'bg-[#FFF3CD] text-[#664D03]'
                  : 'bg-[#E6F4EA] text-[#006A4E]'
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
              {justSyncedMsg || formatSyncStatusBn({ isOnline, pendingCount: pendingSyncCount, syncing: syncingQueue })}
            </span>
            {isOnline && pendingSyncCount > 0 && !syncingQueue && (
              <button
                type="button"
                onClick={runSync}
                className="rounded-full bg-[#006A4E] text-white px-3 py-0.5 text-[11px] font-bold cursor-pointer"
              >
                এখনই সিঙ্ক করুন
              </button>
            )}
          </div>
        )}

        {/* Main Content */}
        <main className="flex-1">
          {view === 'home' && (
            <PublicHome
              samples={samples}
              onOpenSample={setActiveSample}
              onNavigate={navigate}
              selectedSampleCode={selectedSampleCode}
              selectedQuantity={selectedQuantity}
              onSelectQuantity={setSelectedQuantity}
              currentUid={firebaseUser?.uid}
            />
          )}

          {view !== 'home' && (
            <div className="max-w-6xl mx-auto px-4 py-6">
              {view === 'tools' && (
                <div className="space-y-5">
                  <div>
                    <h1 className="text-3xl font-extrabold text-[#1A1A1A] dark:text-white">সব টুল ও সুবিধা</h1>
                    <p className="text-sm text-[#555555] dark:text-[#B6C7BE] mt-1">
                      গাইড ও প্রচার গান স্টুডিও সবার জন্য খোলা। অন্যান্য টুল অ্যাডমিন অনুমোদনের পর চালু হবে।
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {TOOL_CARDS.map((t) => {
                      const unlocked = !t.feature || hasFeaturePermission(profile, t.feature);
                      return (
                        <button
                          key={t.view}
                          type="button"
                          onClick={() => navigate(t.view)}
                          className="rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] hover:border-[#006A4E] p-5 text-left transition cursor-pointer flex items-start gap-4"
                        >
                          <span className="w-12 h-12 rounded-2xl bg-[#E6F4EA] dark:bg-[#16372A] text-[#006A4E] dark:text-[#19C37D] flex items-center justify-center shrink-0">
                            <t.icon className="w-6 h-6" />
                          </span>
                          <div className="min-w-0">
                            <h2 className="font-extrabold text-lg text-[#1A1A1A] dark:text-white">{t.title}</h2>
                            <p className="text-xs text-[#555555] dark:text-[#B6C7BE] mt-0.5">{t.desc}</p>
                            <p className={`text-[11px] font-bold mt-2 ${unlocked ? 'text-[#006A4E] dark:text-[#19C37D]' : 'text-[#D32F2F] dark:text-[#EF5350]'}`}>
                              {unlocked ? 'চালু আছে' : 'অনুমোদন সাপেক্ষে চালু হবে'}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {view === 'account' && (
                <AccountPanel
                  isAuthenticated={Boolean(firebaseUser)}
                  authEmail={firebaseUser?.email}
                  emailVerified={emailVerifiedFlag}
                  onEmailVerified={handleEmailVerified}
                  profile={profile}
                  onGoogleLogin={async () => {
                    await signInWithGoogle();
                  }}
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
                  <><PosterStudio profile={profile} /><AdminPanel currentUser={profile} samples={samples} onSamplesChanged={loadSamples} /></>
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
                  <CandidateAdminPanel profile={profile} onNavigate={navigate} />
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
                        // Immediately publish off-duty/stopped state so admin map clears worker right away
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
            </div>
          )}
        </main>

        {/* Mobile Bottom Navigation (হোম, ভিডিও, হিসাব, গাইড, খাতা) */}
        <nav className="no-print lg:hidden fixed bottom-0 inset-x-0 z-40 h-16 bg-[#FFF8EC]/95 dark:bg-[#0B1F17]/95 backdrop-blur-md border-t border-[#DCE6DE] dark:border-[#214738] grid grid-cols-5 items-center">
          {[
            { id: 'home', label: 'হোম', icon: Home, onClick: () => navigate('home') },
            {
              id: 'video',
              label: 'ভিডিও',
              icon: Video,
              onClick: () => {
                navigate('home');
                window.setTimeout(() => document.getElementById('video')?.scrollIntoView({ behavior: 'smooth' }), 80);
              },
            },
            { id: 'counter', label: 'হিসাব', icon: Calculator, onClick: () => navigate('counter') },
            { id: 'guide', label: 'গাইড', icon: BookOpen, onClick: () => navigate('guide') },
            { id: 'khata', label: 'খাতা', icon: ClipboardList, onClick: () => navigate('khata') },
          ].map((item) => {
            const active = view === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={item.onClick}
                className={`flex flex-col items-center justify-center h-full text-[11px] font-bold cursor-pointer ${
                  active ? 'text-[#006A4E] dark:text-[#19C37D]' : 'text-[#555555] dark:text-[#B6C7BE]'
                }`}
              >
                <item.icon className="w-5 h-5" />
                <span className="mt-0.5">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Sample Video Full-screen Vertical Modal */}
        <SampleVideoModal
          sample={activeSample}
          onClose={() => setActiveSample(null)}
          onOrderSimilar={handleOrderSimilar}
        />

        {/* iOS Install Guide Modal */}
        {showIOSPrompt && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setShowIOSPrompt(false)}>
            <div className="max-w-sm w-full rounded-3xl bg-white dark:bg-[#122B21] p-6 space-y-3" onClick={(e) => e.stopPropagation()}>
              <h3 className="text-lg font-extrabold">iPhone/iPad-এ ইনস্টল করুন</h3>
              <p className="text-sm text-[#555555] dark:text-[#B6C7BE]">
                ১. Safari-এর নিচে <strong>Share</strong> বাটনে চাপ দিন।<br />
                ২. <strong>Add to Home Screen</strong> নির্বাচন করুন।
              </p>
              <button type="button" onClick={() => setShowIOSPrompt(false)} className="w-full rounded-full bg-[#006A4E] text-white font-bold py-2.5 cursor-pointer">
                বুঝেছি
              </button>
            </div>
          </div>
        )}
      </div>
    </ErrorBoundary>
  );
}
