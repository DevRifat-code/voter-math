import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Camera,
  MapPin,
  ExternalLink,
  ChevronRight,
  ArrowLeft,
  Radio,
  Maximize2,
  X,
  User,
} from 'lucide-react';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { useLanguage } from '../lib/i18n';
import type { AppUserProfile, WorkerLocationRecord } from '../types/app';
import { EASE_CIVIC } from './MotionPrimitives';

interface LiveLocationDoc {
  id: string;
  uid?: string;
  name?: string;
  role?: string;
  candidateId?: string;
  lat?: number | null;
  lng?: number | null;
  accuracy?: number | null;
  sharing?: boolean;
  duty?: boolean;
  photoDataUrl?: string;
  updatedAt?: string;
}

interface WorkerMonitorItem {
  uid: string;
  name: string;
  lat: number | null;
  lng: number | null;
  accuracy: number | null;
  sharing: boolean;
  duty: boolean;
  photoDataUrl: string | null;
  updatedAt: string | null;
}

function isRecentUpdate(iso: string | null, withinSeconds = 45): boolean {
  if (!iso) return false;
  const ms = new Date(iso).getTime();
  if (!Number.isFinite(ms)) return false;
  return Date.now() - ms <= withinSeconds * 1000;
}

function WorkerMapBox({
  lat,
  lng,
  name,
}: {
  lat: number;
  lng: number;
  name: string;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.CircleMarker | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    if (!mapRef.current) {
      mapRef.current = L.map(el, {
        center: [lat, lng],
        zoom: 15,
        zoomControl: true,
        attributionControl: false,
      });
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
      }).addTo(mapRef.current);
    } else {
      mapRef.current.setView([lat, lng], mapRef.current.getZoom(), { animate: true });
    }

    if (!markerRef.current) {
      markerRef.current = L.circleMarker([lat, lng], {
        radius: 10,
        color: '#FFFFFF',
        weight: 3,
        fillColor: '#006A4E',
        fillOpacity: 0.95,
      })
        .addTo(mapRef.current)
        .bindPopup(name);
    } else {
      markerRef.current.setLatLng([lat, lng]).setPopupContent(name);
    }

    const timer = window.setTimeout(() => {
      mapRef.current?.invalidateSize();
    }, 120);

    return () => {
      window.clearTimeout(timer);
    };
  }, [lat, lng, name]);

  useEffect(() => {
    return () => {
      mapRef.current?.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className="w-full h-60 sm:h-72 rounded-xl overflow-hidden border border-[#E0E7E2] dark:border-[#1D3B2E] z-10"
    />
  );
}

export function WorkerLiveMonitor({
  profile,
  workers = [],
  fallbackLocations = [],
  isSuperAdminView = false,
  title = 'কর্মী লাইভ লোকেশন ও ক্যামেরা',
  titleEn = 'Worker Live Location & Camera',
}: {
  profile: AppUserProfile;
  workers?: AppUserProfile[];
  fallbackLocations?: WorkerLocationRecord[];
  isSuperAdminView?: boolean;
  title?: string;
  titleEn?: string;
}) {
  const { t, n } = useLanguage();
  const candidateId = profile.role === 'admin' ? profile.uid : (profile.candidateId || profile.uid);

  const [liveDocs, setLiveDocs] = useState<LiveLocationDoc[]>([]);
  const [loadError, setLoadError] = useState('');
  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [fullscreenPhoto, setFullscreenPhoto] = useState<string | null>(null);

  useEffect(() => {
    if (!auth.currentUser) return;
    if (!isSuperAdminView && !candidateId) return;
    setLoadError('');
    const q = isSuperAdminView
      ? query(collection(db, 'liveLocations'), limit(200))
      : query(collection(db, 'liveLocations'), where('candidateId', '==', candidateId), limit(200));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const rows = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LiveLocationDoc, 'id'>) }));
        setLiveDocs(rows);
      },
      (err) => {
        const code = (err as { code?: string })?.code || 'unknown';
        console.error('WorkerLiveMonitor snapshot error:', err);
        setLoadError(
          t(
            `লাইভ তথ্য লোড করা যায়নি (${code})। দয়া করে পুনরায় চেষ্টা করুন।`,
            `Could not load live data (${code}). Please try again.`,
          ),
        );
      },
    );
    return () => unsub();
  }, [isSuperAdminView, candidateId, profile.uid, t]);

  const items = useMemo<WorkerMonitorItem[]>(() => {
    const map = new Map<string, WorkerMonitorItem>();

    // Seed with all workers created under this candidate (names always visible)
    for (const w of workers) {
      if (!w.uid || w.uid === profile.uid) continue;
      map.set(w.uid, {
        uid: w.uid,
        name: w.name || t('নামহীন কর্মী', 'Unnamed Worker'),
        lat: null,
        lng: null,
        accuracy: null,
        sharing: false,
        duty: false,
        photoDataUrl: null,
        updatedAt: null,
      });
    }

    // Merge fallback workerLocations if present
    for (const fl of fallbackLocations) {
      const uid = fl.uid;
      if (!uid || uid === profile.uid) continue;
      const existing = map.get(uid);
      const hasCoords = typeof fl.lat === 'number' && typeof fl.lng === 'number';
      if (existing) {
        map.set(uid, {
          ...existing,
          lat: hasCoords ? fl.lat : existing.lat,
          lng: hasCoords ? fl.lng : existing.lng,
          sharing: existing.sharing || Boolean(fl.sharing),
          duty: existing.duty || Boolean(fl.onDuty),
          updatedAt: existing.updatedAt || (typeof fl.updatedAt === 'string' ? fl.updatedAt : null),
        });
      } else {
        map.set(uid, {
          uid,
          name: fl.name || t('নামহীন কর্মী', 'Unnamed Worker'),
          lat: hasCoords ? fl.lat : null,
          lng: hasCoords ? fl.lng : null,
          accuracy: null,
          sharing: Boolean(fl.sharing),
          duty: Boolean(fl.onDuty),
          photoDataUrl: null,
          updatedAt: typeof fl.updatedAt === 'string' ? fl.updatedAt : null,
        });
      }
    }

    // Overlay real-time liveLocations (location + camera snapshots)
    for (const ld of liveDocs) {
      const uid = ld.uid || ld.id;
      if (!uid || uid === profile.uid) continue;
      if (ld.role === 'admin' || ld.role === 'super_admin') continue;
      const existing = map.get(uid);
      const hasCoords = typeof ld.lat === 'number' && typeof ld.lng === 'number';
      map.set(uid, {
        uid,
        name: ld.name || existing?.name || t('নামহীন কর্মী', 'Unnamed Worker'),
        lat: hasCoords ? (ld.lat as number) : (existing?.lat ?? null),
        lng: hasCoords ? (ld.lng as number) : (existing?.lng ?? null),
        accuracy: typeof ld.accuracy === 'number' ? ld.accuracy : (existing?.accuracy ?? null),
        sharing: Boolean(ld.sharing),
        duty: Boolean(ld.duty),
        photoDataUrl: ld.photoDataUrl || existing?.photoDataUrl || null,
        updatedAt: ld.updatedAt || existing?.updatedAt || null,
      });
    }

    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name, 'bn'));
  }, [workers, fallbackLocations, liveDocs, profile.uid, t]);

  const selected = useMemo(
    () => items.find((item) => item.uid === selectedUid) || null,
    [items, selectedUid],
  );

  const liveCameraActive = Boolean(
    selected && selected.photoDataUrl && (selected.duty || isRecentUpdate(selected.updatedAt, 60)),
  );
  const hasLocation = Boolean(selected && selected.lat !== null && selected.lng !== null);

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg sm:text-xl font-extrabold text-[#132019] dark:text-[#EFF5F1]">
            {t(title, titleEn)}
          </h2>
          <p className="text-xs text-[#51665A] dark:text-[#9CB5A8]">
            {t(
              'যেকোনো কর্মীর নামের ওপর ক্লিক করলে তার লাইভ লোকেশন ও লাইভ ক্যামেরা দেখতে পাবেন।',
              'Click any worker name to view their live location and live camera.',
            )}
          </p>
        </div>
        <span className="text-xs font-extrabold text-[#006A4E] dark:text-[#18C37D] bg-[#E8F4EE] dark:bg-[#16372A] px-2.5 py-1 rounded-lg tabular-nums">
          {n(items.length)} {t('জন কর্মী', 'workers')}
        </span>
      </div>

      {loadError && (
        <div className="rounded-xl border border-[#C62828]/30 bg-[#C62828]/10 text-[#C62828] dark:text-[#EF5350] px-4 py-3 text-xs font-bold">
          {loadError}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[270px_minmax(0,1fr)] gap-4 items-start">
        {/* LEFT: Clean names-only list */}
        <div
          className={`rounded-2xl bg-white dark:bg-[#0F241C] border border-[#E0E7E2] dark:border-[#1D3B2E] overflow-hidden ${
            selected ? 'hidden lg:block' : 'block'
          }`}
        >
          {items.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <User className="w-8 h-8 mx-auto text-[#6B7E74] dark:text-[#849E91]" />
              <p className="text-sm font-bold text-[#51665A] dark:text-[#9CB5A8]">
                {t('এখনো কোনো কর্মী যোগ করা হয়নি।', 'No workers found yet.')}
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-[#E0E7E2] dark:divide-[#1D3B2E]">
              {items.map((worker) => {
                const active = selectedUid === worker.uid;
                return (
                  <li key={worker.uid}>
                    <button
                      type="button"
                      onClick={() => setSelectedUid(worker.uid)}
                      className={`w-full px-4 py-3.5 min-h-[50px] flex items-center justify-between gap-3 text-left font-bold text-sm transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#006A4E] text-white dark:bg-[#18C37D] dark:text-[#081711]'
                          : 'text-[#132019] dark:text-[#EFF5F1] hover:bg-[#FAF8F4] dark:hover:bg-[#142F25]'
                      }`}
                    >
                      <span className="truncate">{worker.name}</span>
                      <ChevronRight className={`w-4 h-4 shrink-0 ${active ? 'opacity-100' : 'opacity-45'}`} />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* RIGHT: Selected worker's Live Camera + Live Location */}
        <div className={`${selected ? 'block' : 'hidden lg:block'}`}>
          {!selected ? (
            <div className="rounded-2xl bg-white dark:bg-[#0F241C] border border-[#E0E7E2] dark:border-[#1D3B2E] p-10 text-center space-y-2">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-[#E8F4EE] dark:bg-[#16372A] text-[#006A4E] dark:text-[#18C37D] flex items-center justify-center">
                <Camera className="w-6 h-6" />
              </div>
              <p className="font-extrabold text-base text-[#132019] dark:text-[#EFF5F1]">
                {t('একজন কর্মীর নাম নির্বাচন করুন', 'Select a worker name')}
              </p>
              <p className="text-xs text-[#51665A] dark:text-[#9CB5A8]">
                {t(
                  'বাম পাশের তালিকা থেকে নাম ক্লিক করলে লাইভ লোকেশন ও লাইভ ক্যামেরা এখানে দেখা যাবে।',
                  'Click a name from the list to view their live location and live camera here.',
                )}
              </p>
            </div>
          ) : (
            <motion.div
              key={selected.uid}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22, ease: EASE_CIVIC }}
              className="space-y-4"
            >
              {/* Selected worker header */}
              <div className="rounded-2xl bg-white dark:bg-[#0F241C] border border-[#E0E7E2] dark:border-[#1D3B2E] px-4 py-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => setSelectedUid(null)}
                    aria-label={t('তালিকায় ফিরুন', 'Back to list')}
                    className="lg:hidden w-9 h-9 rounded-xl border border-[#E0E7E2] dark:border-[#1D3B2E] flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  <div className="min-w-0">
                    <h3 className="font-extrabold text-base text-[#132019] dark:text-[#EFF5F1] truncate">
                      {selected.name}
                    </h3>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-extrabold ${
                      selected.duty || selected.sharing
                        ? 'bg-[#E8F4EE] dark:bg-[#16372A] text-[#006A4E] dark:text-[#18C37D]'
                        : 'bg-[#F2F5F2] dark:bg-[#142F25] text-[#51665A] dark:text-[#9CB5A8]'
                    }`}
                  >
                    {selected.duty || selected.sharing ? (
                      <Radio className="w-3 h-3 animate-pulse" />
                    ) : null}
                    {selected.duty
                      ? t('ডিউটি চালু', 'On Duty')
                      : selected.sharing
                        ? t('লোকেশন চালু', 'Live')
                        : t('বন্ধ', 'Offline')}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                {/* LIVE CAMERA */}
                <div className="rounded-2xl bg-white dark:bg-[#0F241C] border border-[#E0E7E2] dark:border-[#1D3B2E] p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="font-extrabold text-sm text-[#132019] dark:text-[#EFF5F1] inline-flex items-center gap-2">
                      <Camera className="w-4 h-4 text-[#006A4E] dark:text-[#18C37D]" />
                      {t('লাইভ ক্যামেরা', 'Live Camera')}
                    </h4>
                    {liveCameraActive && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-[#C62828] text-white px-2 py-0.5 text-[10px] font-extrabold tracking-wide">
                        <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                        LIVE
                      </span>
                    )}
                  </div>

                  {selected.photoDataUrl ? (
                    <div className="relative rounded-xl overflow-hidden bg-[#081711] border border-[#E0E7E2] dark:border-[#1D3B2E]">
                      <img
                        src={selected.photoDataUrl}
                        alt={t(`${selected.name}-এর লাইভ ক্যামেরা`, `${selected.name} live camera`)}
                        className="w-full h-60 sm:h-72 object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => setFullscreenPhoto(selected.photoDataUrl)}
                        aria-label={t('বড় করে দেখুন', 'Expand view')}
                        className="absolute top-2.5 right-2.5 w-8 h-8 rounded-lg bg-black/60 hover:bg-black/80 text-white flex items-center justify-center cursor-pointer transition-colors"
                      >
                        <Maximize2 className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <div className="h-60 sm:h-72 rounded-xl bg-[#FAF8F4] dark:bg-[#0B1B15] border border-dashed border-[#C5D3C9] dark:border-[#2B5442] flex flex-col items-center justify-center gap-2 p-6 text-center">
                      <Camera className="w-8 h-8 text-[#6B7E74] dark:text-[#849E91]" />
                      <p className="text-sm font-bold text-[#51665A] dark:text-[#9CB5A8]">
                        {t('লাইভ ক্যামেরা এখনো চালু নেই', 'Live camera is currently off')}
                      </p>
                      <p className="text-[11px] text-[#6B7E74] dark:text-[#849E91] max-w-xs">
                        {t(
                          'কর্মী তার প্যানেল থেকে ডিউটি মোড চালু করলে এখানে লাইভ ক্যামেরা দেখা যাবে।',
                          'Once the worker turns on Duty Mode, their live camera feed will appear here.',
                        )}
                      </p>
                    </div>
                  )}
                </div>

                {/* LIVE LOCATION */}
                <div className="rounded-2xl bg-white dark:bg-[#0F241C] border border-[#E0E7E2] dark:border-[#1D3B2E] p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="font-extrabold text-sm text-[#132019] dark:text-[#EFF5F1] inline-flex items-center gap-2">
                      <MapPin className="w-4 h-4 text-[#006A4E] dark:text-[#18C37D]" />
                      {t('লাইভ লোকেশন', 'Live Location')}
                    </h4>
                    {hasLocation && (
                      <a
                        href={`https://maps.google.com/?q=${selected.lat},${selected.lng}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-bold text-[#006A4E] dark:text-[#18C37D] hover:underline"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        {t('ম্যাপে খুলুন', 'Open Map')}
                      </a>
                    )}
                  </div>

                  {hasLocation && selected.lat !== null && selected.lng !== null ? (
                    <WorkerMapBox lat={selected.lat} lng={selected.lng} name={selected.name} />
                  ) : (
                    <div className="h-60 sm:h-72 rounded-xl bg-[#FAF8F4] dark:bg-[#0B1B15] border border-dashed border-[#C5D3C9] dark:border-[#2B5442] flex flex-col items-center justify-center gap-2 p-6 text-center">
                      <MapPin className="w-8 h-8 text-[#6B7E74] dark:text-[#849E91]" />
                      <p className="text-sm font-bold text-[#51665A] dark:text-[#9CB5A8]">
                        {t('লাইভ লোকেশন এখনো চালু নেই', 'Live location is currently off')}
                      </p>
                      <p className="text-[11px] text-[#6B7E74] dark:text-[#849E91] max-w-xs">
                        {t(
                          'কর্মী লোকেশন শেয়ার চালু করলে এখানে তার অবস্থান ম্যাপে দেখা যাবে।',
                          'Once the worker enables location sharing, their pin will appear on the map here.',
                        )}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          )}
        </div>
      </div>

      {/* Fullscreen Camera Preview Modal */}
      <AnimatePresence>
        {fullscreenPhoto && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setFullscreenPhoto(null)}
            className="fixed inset-0 z-[70] bg-black/90 flex items-center justify-center p-4"
          >
            <button
              type="button"
              onClick={() => setFullscreenPhoto(null)}
              aria-label={t('বন্ধ করুন', 'Close')}
              className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <img
              src={fullscreenPhoto}
              alt={t('লাইভ ক্যামেরা', 'Live camera')}
              onClick={(e) => e.stopPropagation()}
              className="max-w-full max-h-[88vh] rounded-2xl object-contain"
            />
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
