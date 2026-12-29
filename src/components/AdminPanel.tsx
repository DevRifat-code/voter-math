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
} from 'lucide-react';
import {
  FEATURE_LIST,
  type ActivityLogRecord,
  type AppUserProfile,
  type FeatureKey,
  type OrderStatus,
  type SampleVideoItem,
  type ScheduledPostRecord,
  type VideoOrder,
  type WorkerLocationRecord,
} from '../types/app';
import {
  adminDeleteDoc,
  adminFetchActivityLogs,
  adminFetchAllOrders,
  adminFetchAllPosts,
  adminFetchAllUsers,
  adminFetchWorkerLocations,
  adminUpdateOrderStatus,
  adminUpdateUser,
  saveSampleVideoAdmin,
  updateScheduledPostStatus,
} from '../lib/db';
import { ALL_PERMISSIONS, EMPTY_PERMISSIONS, toBengaliDigits } from '../utils/electionMath';

type AdminTab = 'users' | 'orders' | 'posts' | 'locations' | 'samples' | 'logs';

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
  return `${toBengaliDigits(hrs)} ঘণ্টা আগে`;
}

export function AdminPanel({
  samples,
  onSamplesChanged,
}: {
  samples: SampleVideoItem[];
  onSamplesChanged: () => void;
}) {
  const [tab, setTab] = useState<AdminTab>('users');
  const [users, setUsers] = useState<AppUserProfile[]>([]);
  const [orders, setOrders] = useState<VideoOrder[]>([]);
  const [posts, setPosts] = useState<ScheduledPostRecord[]>([]);
  const [locations, setLocations] = useState<WorkerLocationRecord[]>([]);
  const [logs, setLogs] = useState<ActivityLogRecord[]>([]);
  const [search, setSearch] = useState('');
  const [selectedWorker, setSelectedWorker] = useState<WorkerLocationRecord | null>(null);
  const [editingSample, setEditingSample] = useState<SampleVideoItem | null>(null);
  const [busyMsg, setBusyMsg] = useState<string | null>(null);

  const mapElRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);

  const loadAll = async () => {
    const [u, o, p, l, lg] = await Promise.all([
      adminFetchAllUsers(),
      adminFetchAllOrders(),
      adminFetchAllPosts(),
      adminFetchWorkerLocations(),
      adminFetchActivityLogs(),
    ]);
    setUsers(u);
    setOrders(o);
    setPosts(p);
    setLocations(l);
    setLogs(lg);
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
      const color = loc.sharing ? '#006A4E' : '#94A3B8';
      L.circleMarker([loc.lat, loc.lng], {
        radius: 10,
        color: '#FFFFFF',
        weight: 2,
        fillColor: color,
        fillOpacity: 0.95,
      })
        .bindPopup(`<strong>${loc.name}</strong><br/>${loc.area || ''} · ${loc.sharing ? 'লাইভ' : 'শেয়ার বন্ধ'}`)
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

  const pendingUsersCount = users.filter((u) => u.status === 'pending').length;
  const filteredUsers = users.filter((u) => {
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      u.name.toLowerCase().includes(q) ||
      (u.phone || '').includes(q) ||
      (u.union || '').toLowerCase().includes(q)
    );
  });

  const handleApprove = async (uid: string, status: AppUserProfile['status']) => {
    await adminUpdateUser(uid, { status });
    setBusyMsg('অ্যাকাউন্টের অবস্থা আপডেট হয়েছে।');
    loadAll();
  };

  const handleRoleChange = async (uid: string, role: AppUserProfile['role']) => {
    await adminUpdateUser(uid, { role });
    setBusyMsg('রোল আপডেট হয়েছে।');
    loadAll();
  };

  const handleTogglePermission = async (u: AppUserProfile, key: FeatureKey) => {
    const next = { ...u.permissions, [key]: !u.permissions?.[key] };
    await adminUpdateUser(u.uid, { permissions: next });
    setUsers((prev) => prev.map((x) => (x.uid === u.uid ? { ...x, permissions: next } : x)));
  };

  const handleBulkPerms = async (u: AppUserProfile, enableAll: boolean) => {
    const next = enableAll ? { ...ALL_PERMISSIONS } : { ...EMPTY_PERMISSIONS };
    await adminUpdateUser(u.uid, { permissions: next });
    setUsers((prev) => prev.map((x) => (x.uid === u.uid ? { ...x, permissions: next } : x)));
  };

  const handleDeleteUser = async (uid: string, name: string) => {
    await adminDeleteDoc('users', uid);
    setBusyMsg(`${name} মুছে ফেলা হয়েছে।`);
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

  return (
    <div className="space-y-6">
      <div className="rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#D32F2F] text-white px-3.5 py-1 text-xs font-extrabold">
            <Crown className="w-4 h-4" /> মাস্টার অ্যাডমিন
          </span>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-[#1A1A1A] dark:text-white">পরিচালনা প্যানেল</h2>
        </div>
        <button type="button" onClick={loadAll} className="rounded-full bg-[#E6F4EA] dark:bg-[#16372A] text-[#006A4E] dark:text-[#19C37D] font-bold px-4 py-2.5 min-h-[44px] inline-flex items-center gap-2 cursor-pointer">
          <RefreshCw className="w-4 h-4" /> রিফ্রেশ
        </button>
      </div>

      {/* 2x2 Stats grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-4">
          <p className="text-xs font-semibold text-[#555555] dark:text-[#B6C7BE]">মোট ইউজার</p>
          <p className="text-3xl font-extrabold tabular-nums text-[#006A4E] dark:text-[#19C37D] mt-1">{toBengaliDigits(users.length)}</p>
        </div>
        <div className="rounded-2xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-4">
          <p className="text-xs font-semibold text-[#555555] dark:text-[#B6C7BE]">অনুমোদনের অপেক্ষায়</p>
          <p className="text-3xl font-extrabold tabular-nums text-[#D32F2F] dark:text-[#EF5350] mt-1">{toBengaliDigits(pendingUsersCount)}</p>
        </div>
        <div className="rounded-2xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-4">
          <p className="text-xs font-semibold text-[#555555] dark:text-[#B6C7BE]">মোট অর্ডার</p>
          <p className="text-3xl font-extrabold tabular-nums text-[#9A6B00] dark:text-[#F5B82E] mt-1">{toBengaliDigits(orders.length)}</p>
        </div>
        <div className="rounded-2xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-4">
          <p className="text-xs font-semibold text-[#555555] dark:text-[#B6C7BE]">অনুমোদনের অপেক্ষায় পোস্ট</p>
          <p className="text-3xl font-extrabold tabular-nums text-[#006A4E] dark:text-[#19C37D] mt-1">
            {toBengaliDigits(posts.filter((p) => p.status === 'pending').length)}
          </p>
        </div>
      </div>

      {busyMsg && (
        <div className="rounded-2xl bg-[#E6F4EA] dark:bg-[#16372A] px-4 py-2.5 text-sm font-bold text-[#006A4E] dark:text-[#19C37D]">
          {busyMsg}
        </div>
      )}

      {/* Admin Tabs */}
      <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
        {[
          { id: 'users', label: 'অ্যাকাউন্ট', icon: Users },
          { id: 'orders', label: 'অর্ডার', icon: Video },
          { id: 'posts', label: 'পোস্ট অনুমোদন', icon: CheckCircle2 },
          { id: 'locations', label: 'কর্মীদের লাইভ লোকেশন', icon: MapPin },
          { id: 'samples', label: 'নমুনা ভিডিও', icon: Video },
          { id: 'logs', label: 'সাম্প্রতিক কাজ', icon: RefreshCw },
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

      {/* USERS TAB */}
      {tab === 'users' && (
        <div className="space-y-4">
          <div className="relative max-w-md">
            <Search className="w-4 h-4 absolute left-3.5 top-3.5 text-[#7A847D]" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="নাম, মোবাইল বা ইউনিয়ন খুঁজুন..." className={`${inputCls} pl-10`} />
          </div>

          {filteredUsers.map((u) => (
            <div key={u.uid} className="rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="text-lg font-extrabold flex flex-wrap items-center gap-2">
                    <span>{u.name}</span>
                    <span className="text-xs font-bold text-[#006A4E] dark:text-[#19C37D]">
                      · {u.role === 'admin' ? 'মাস্টার অ্যাডমিন' : u.role === 'worker' ? 'কর্মী' : 'প্রার্থী/ব্যবহারকারী'}
                    </span>
                    <span className={`text-xs font-bold ${u.status === 'approved' ? 'text-[#006A4E]' : u.status === 'pending' ? 'text-[#D32F2F]' : 'text-slate-500'}`}>
                      · {u.status === 'approved' ? 'চালু' : u.status === 'pending' ? 'অপেক্ষায়' : 'বন্ধ'}
                    </span>
                  </h3>
                  <p className="text-xs text-[#555555] dark:text-[#B6C7BE] tabular-nums mt-0.5">
                    {u.phone || 'মোবাইল নেই'} · {u.email || ''} · {u.post || ''} {u.union || ''} {u.ward || ''}
                  </p>
                </div>

                {u.role !== 'admin' && (
                  <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={() => handleApprove(u.uid, 'approved')} className="rounded-full bg-[#006A4E] text-white text-xs font-bold px-3.5 py-2 cursor-pointer">
                      অনুমোদন দিন
                    </button>
                    <button type="button" onClick={() => handleApprove(u.uid, 'suspended')} className="rounded-full bg-[#F2A900]/20 text-[#8C6200] text-xs font-bold px-3.5 py-2 cursor-pointer">
                      বন্ধ করুন
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRoleChange(u.uid, u.role === 'worker' ? 'user' : 'worker')}
                      className="rounded-full border border-[#006A4E] text-[#006A4E] dark:text-[#19C37D] text-xs font-bold px-3.5 py-2 cursor-pointer"
                    >
                      {u.role === 'worker' ? 'সাধারণ ইউজার করুন' : 'কর্মী চিহ্নিত করুন'}
                    </button>
                    <button type="button" onClick={() => handleDeleteUser(u.uid, u.name)} className="rounded-full bg-[#D32F2F]/12 text-[#D32F2F] text-xs font-bold px-3 py-2 inline-flex items-center gap-1 cursor-pointer">
                      <Trash2 className="w-3.5 h-3.5" /> মুছুন
                    </button>
                  </div>
                )}
              </div>

              {u.role !== 'admin' && (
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
          ))}
        </div>
      )}

      {/* ORDERS TAB */}
      {tab === 'orders' && (
        <div className="space-y-3">
          {orders.map((o) => (
            <div key={o.id} className="rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-5 space-y-2.5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="text-lg font-extrabold">{o.candidateName} <span className="text-sm font-semibold text-[#006A4E]">({o.post})</span></h3>
                  <p className="text-xs text-[#555555] dark:text-[#B6C7BE] tabular-nums">
                    {o.union} {o.ward ? `, ${o.ward}` : ''} · মার্কা: {o.symbolName || o.hasSymbol || '—'} · নমুনা: {o.sampleCode || '—'} · {o.quantity}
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
                      {st === 'new' ? 'নতুন' : st === 'in_progress' ? 'কাজ চলছে' : st === 'delivered' ? 'ডেলিভারি' : 'বাতিল'}
                    </button>
                  ))}
                  <button type="button" onClick={() => handleDeleteOrder(o.id)} className="rounded-full bg-[#D32F2F]/12 text-[#D32F2F] p-2 cursor-pointer" aria-label="অর্ডার মুছুন">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
              {(o.messageProblems || o.messagePromises || o.slogan) && (
                <p className="text-xs bg-[#FFF8EC] dark:bg-[#0B1F17] p-3 rounded-xl">
                  {o.slogan ? `স্লোগান: ${o.slogan} | ` : ''}
                  {o.messageProblems ? `সমস্যা: ${o.messageProblems} | ` : ''}
                  {o.messagePromises ? `প্রতিশ্রুতি: ${o.messagePromises}` : ''}
                </p>
              )}
            </div>
          ))}
          {orders.length === 0 && <p className="text-center py-8 text-[#555555]">এখনো কোনো অর্ডার আসেনি।</p>}
        </div>
      )}

      {/* POSTS APPROVAL TAB */}
      {tab === 'posts' && (
        <div className="space-y-3">
          {posts.map((p) => (
            <div key={p.id} className="rounded-2xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-4 space-y-2.5">
              <div className="flex flex-wrap justify-between gap-2 text-xs font-bold">
                <span>{p.ownerName || 'ব্যবহারকারী'} · {p.platform} · {p.scheduledFor.replace('T', ' ')}</span>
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

      {/* WORKER LIVE LOCATIONS TAB (ADMIN ONLY; ADMIN NEVER TRACKED) */}
      {tab === 'locations' && (
        <div className="space-y-4">
          <p className="text-xs rounded-xl bg-[#E6F4EA] dark:bg-[#16372A] px-4 py-2.5 text-[#1A1A1A] dark:text-[#E7F0EA]">
            নিরাপত্তা ও সীমাবদ্ধতা নোট: অ্যাডমিনের লোকেশন কখনো সংগ্রহ বা দেখানো হয় না। শুধু সম্মতি দেওয়া কর্মীদের অ্যাপ খোলা + নেট + GPS চালু থাকলে লাইভ অবস্থান দেখা যায়, নাহলে শেষ অবস্থান দেখানো হয়।
          </p>
          <div className="rounded-3xl overflow-hidden border border-[#DCE6DE] dark:border-[#214738] bg-white">
            <div ref={mapElRef} className="w-full h-[360px]" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {locations.map((loc) => (
              <button
                key={loc.uid}
                type="button"
                onClick={() => setSelectedWorker(loc)}
                className="rounded-2xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-4 text-left hover:border-[#006A4E] cursor-pointer"
              >
                <p className="font-bold text-base">{loc.name}</p>
                <p className="text-xs text-[#555555] dark:text-[#B6C7BE]">
                  {loc.sharing ? 'লাইভ' : 'শেয়ার বন্ধ'} · শেষ দেখা: {formatMinutesAgo(loc.updatedAt)} · {loc.area || loc.placeLabel || 'অজানা'}
                </p>
              </button>
            ))}
            {locations.length === 0 && (
              <p className="sm:col-span-2 text-center py-6 text-sm text-[#555555]">
                এখনো কোনো কর্মী লোকেশন শেয়ার করেননি (সম্মতি দেয়নি বা অ্যাপ বন্ধ)।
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
