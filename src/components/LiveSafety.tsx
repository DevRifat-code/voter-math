import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  MapPin,
  ShieldAlert,
  Camera,
  CameraOff,
  Download,
  ExternalLink,
  CheckCircle2,
  AlertTriangle,
  Radio,
} from 'lucide-react';
import {
  addDoc,
  collection,
  doc,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { isMasterAdminEmail, toBengaliDigits } from '../utils/electionMath';
import type { AppUserProfile } from '../types/app';
import { EASE_CIVIC } from './MotionPrimitives';

type Row = Record<string, any> & { id: string };

export function LiveSafety({
  profile,
  defaultOpen = false,
}: {
  profile: AppUserProfile;
  defaultOpen?: boolean;
}) {
  const isSuper = isMasterAdminEmail(profile.email) || profile.role === 'super_admin';
  const isCandidate = profile.role === 'admin';

  const [open, setOpen] = useState(defaultOpen);
  const [sharing, setSharing] = useState(false);
  const [duty, setDuty] = useState(false);
  const [locations, setLocations] = useState<Row[]>([]);
  const [incidents, setIncidents] = useState<Row[]>([]);
  const [centre, setCentre] = useState('');
  const [note, setNote] = useState('');
  const [msg, setMsg] = useState('');

  const wakeRef = useRef<{ release?: () => Promise<void> } | null>(null);
  const watchId = useRef<number | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const snapTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const incidentId = useRef<string>('');

  useEffect(() => {
    if (!isSuper && !isCandidate) return;
    const lq = isSuper
      ? collection(db, 'liveLocations')
      : query(collection(db, 'liveLocations'), where('candidateId', '==', profile.candidateId || profile.uid));
    const iq = isSuper
      ? collection(db, 'incidents')
      : query(collection(db, 'incidents'), where('candidateId', '==', profile.candidateId || profile.uid));

    const u1 = onSnapshot(lq, (s) => setLocations(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => {});
    const u2 = onSnapshot(
      iq,
      (s) =>
        setIncidents(
          s.docs
            .map((d) => ({ id: d.id, ...d.data() }))
            .sort((a: Row, b: Row) => String(b.createdAt || '').localeCompare(String(a.createdAt || ''))),
        ),
      () => {},
    );
    return () => {
      u1();
      u2();
    };
  }, [isSuper, isCandidate, profile.candidateId, profile.uid]);

  useEffect(() => {
    return () => {
      if (watchId.current !== null) navigator.geolocation?.clearWatch(watchId.current);
      if (snapTimer.current) clearInterval(snapTimer.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  function toggleLocation() {
    if (sharing) {
      if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current);
      watchId.current = null;
      setSharing(false);
      setDoc(
        doc(db, 'liveLocations', profile.uid),
        { uid: profile.uid, sharing: false, updatedAt: new Date().toISOString() },
        { merge: true },
      ).catch(() => {});
      setMsg('লাইভ লোকেশন শেয়ার বন্ধ করা হয়েছে।');
      return;
    }

    if (!navigator.geolocation) {
      setMsg('এই ব্রাউজারে লোকেশন সুবিধা নেই।');
      return;
    }

    watchId.current = navigator.geolocation.watchPosition(
      (p) => {
        setDoc(
          doc(db, 'liveLocations', profile.uid),
          {
            uid: profile.uid,
            name: profile.name,
            email: profile.email || '',
            phone: profile.phone || '',
            role: profile.role,
            candidateId: profile.candidateId || profile.uid,
            lat: p.coords.latitude,
            lng: p.coords.longitude,
            accuracy: p.coords.accuracy,
            sharing: true,
            updatedAt: new Date().toISOString(),
          },
          { merge: true },
        ).catch(() => {});
      },
      () => setMsg('লোকেশন অনুমতি দেওয়া হয়নি।'),
      { enableHighAccuracy: true },
    );
    setSharing(true);
    setMsg('লাইভ লোকেশন শেয়ার চালু (অ্যাপ খোলা থাকলেই কাজ করে)।');
  }

  function stopCamera() {
    if (snapTimer.current) clearInterval(snapTimer.current);
    snapTimer.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setMsg('লাইভ ক্যামেরা বন্ধ করা হয়েছে।');
  }

  async function toggleDuty() {
    if (duty) {
      setDuty(false);
      stopCamera();
      if (sharing) toggleLocation();
      try {
        await wakeRef.current?.release?.();
      } catch {
        // ignore wakeLock release errors
      }
      wakeRef.current = null;
      setDoc(
        doc(db, 'liveLocations', profile.uid),
        { uid: profile.uid, duty: false, sharing: false, updatedAt: new Date().toISOString() },
        { merge: true },
      ).catch(() => {});
      setMsg('ডিউটি মোড বন্ধ করা হয়েছে।');
      return;
    }

    try {
      wakeRef.current = await (navigator as Navigator & { wakeLock?: { request: (type: string) => Promise<{ release?: () => Promise<void> }> } }).wakeLock?.request('screen') ?? null;
    } catch {
      // ignore unsupported wakeLock
    }
    if (!sharing) toggleLocation();
    setDuty(true);
    setMsg('ডিউটি মোড চালু — লাইভ লোকেশন ও ক্যামেরা স্ন্যাপশট শেয়ার হচ্ছে।');

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      const snap = async () => {
        const v = videoRef.current;
        if (!v) return;
        const c = document.createElement('canvas');
        c.width = 640;
        c.height = 480;
        c.getContext('2d')!.drawImage(v, 0, 0, 640, 480);
        await setDoc(
          doc(db, 'liveLocations', profile.uid),
          {
            uid: profile.uid,
            name: profile.name,
            candidateId: profile.candidateId || profile.uid,
            duty: true,
            sharing: true,
            photoDataUrl: c.toDataURL('image/jpeg', 0.65),
            updatedAt: new Date().toISOString(),
          },
          { merge: true },
        ).catch(() => {});
      };
      await snap();
      snapTimer.current = setInterval(snap, 3000);
    } catch {
      setMsg('ক্যামেরা অনুমতি দেওয়া হয়নি; শুধু ডিউটি লোকেশন চালু আছে।');
    }
  }

  async function sendEmergency() {
    setMsg('জরুরি রিপোর্ট পাঠানো হচ্ছে...');
    const pos = await new Promise<GeolocationPosition | null>((res) =>
      navigator.geolocation
        ? navigator.geolocation.getCurrentPosition(res, () => res(null), {
            enableHighAccuracy: true,
            timeout: 8000,
          })
        : res(null),
    );
    try {
      const ref = await addDoc(collection(db, 'incidents'), {
        reporterUid: profile.uid,
        reporterName: profile.name,
        reporterEmail: profile.email || '',
        phone: profile.phone || '',
        candidateId: profile.candidateId || profile.uid,
        centre: centre.trim(),
        note: note.trim(),
        lat: pos?.coords?.latitude ?? null,
        lng: pos?.coords?.longitude ?? null,
        status: 'open',
        liveSnapshot: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
      incidentId.current = ref.id;
      setMsg('জরুরি রিপোর্ট পাঠানো হয়েছে। এখন ক্যামেরা অনুমতি দিন।');
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
          audio: false,
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        const snap = async () => {
          const v = videoRef.current;
          if (!v || !incidentId.current) return;
          const c = document.createElement('canvas');
          c.width = 640;
          c.height = 480;
          c.getContext('2d')!.drawImage(v, 0, 0, 640, 480);
          await updateDoc(doc(db, 'incidents', incidentId.current), {
            photoDataUrl: c.toDataURL('image/jpeg', 0.65),
            updatedAt: new Date().toISOString(),
          }).catch(() => {});
        };
        await snap();
        snapTimer.current = setInterval(snap, 3000);
      } catch {
        setMsg('ক্যামেরা অনুমতি দেওয়া হয়নি; লোকেশনসহ রিপোর্ট পাঠানো হয়েছে।');
      }
    } catch {
      setMsg('জরুরি রিপোর্ট পাঠানো যায়নি। ইন্টারনেট সংযোগ পরীক্ষা করুন।');
    }
  }

  function exportIncident(i: Row) {
    const text = `ভোটের মাঠ — জরুরি ঘটনা রিপোর্ট\nসময়: ${i.createdAt}\nরিপোর্টার: ${i.reporterName} (${i.reporterEmail || ''}, ${i.phone || i.mobile || ''})\nকেন্দ্র: ${i.centre || ''}\nবিবরণ: ${i.note || ''}\nলোকেশন: ${i.lat}, ${i.lng} https://maps.google.com/?q=${i.lat},${i.lng}\nহস্তান্তর: উপজেলা নির্বাচন কর্মকর্তা / UNO ও নিকটস্থ থানা`;
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'incident-report.txt';
    a.click();
    if (i.photoDataUrl) {
      const b = document.createElement('a');
      b.href = i.photoDataUrl;
      b.download = 'incident-photo.jpg';
      b.click();
    }
  }

  const openIncidentsCount = incidents.filter((i) => i.status === 'open').length;
  const inputCls =
    'w-full min-h-[42px] rounded-xl bg-[#FAF8F4] dark:bg-[#0B1B15] border border-[#E0E7E2] dark:border-[#1D3B2E] px-3.5 py-2 text-sm text-[#132019] dark:text-[#EFF5F1] focus:outline-none focus:ring-2 focus:ring-[#C62828]/30';

  return (
    <section className="rounded-2xl bg-white dark:bg-[#0F241C] border border-[#E0E7E2] dark:border-[#1D3B2E] overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-[#FAF8F4] dark:hover:bg-[#142F25] transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-[#C62828]/10 text-[#C62828] dark:text-[#EF5350] flex items-center justify-center shrink-0">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h3 className="font-extrabold text-sm sm:text-base truncate">
              লাইভ লোকেশন ও জরুরি নিরাপত্তা
            </h3>
            <p className="text-[11px] text-[#51665A] dark:text-[#9CB5A8] truncate">
              শুধু আপনার সম্মতিতে ডিউটি মোড ও জরুরি রিপোর্ট চালু হয়।
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {openIncidentsCount > 0 && (
            <span className="rounded-lg bg-[#C62828] text-white text-[11px] font-extrabold px-2.5 py-1 tabular-nums">
              {toBengaliDigits(openIncidentsCount)} জরুরি
            </span>
          )}
          <span className="text-xs font-bold text-[#006A4E] dark:text-[#18C37D]">
            {open ? 'সংকুচিত' : 'খুলুন'}
          </span>
        </div>
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.25, ease: EASE_CIVIC }}
            className="overflow-hidden border-t border-[#E0E7E2] dark:border-[#1D3B2E]"
          >
            <div className="p-5 space-y-5">
              <div className="rounded-xl bg-[#FAF8F4] dark:bg-[#142F25] border border-[#E0E7E2] dark:border-[#1D3B2E] p-3.5 text-xs text-[#51665A] dark:text-[#9CB5A8] leading-relaxed">
                গোপনীয়তা নোট: লোকেশন ও ক্যামেরা শুধু আপনার স্পষ্ট ট্যাপে চালু হয় এবং সাইট খোলা থাকলেই কাজ করে। গোপন ব্যালট এলাকার ভেতরে কোনো ছবি বা ভিডিও তুলবেন না।
              </div>

              {msg && (
                <div className="rounded-xl bg-[#E8F4EE] dark:bg-[#16372A] px-3.5 py-2.5 text-xs font-bold text-[#006A4E] dark:text-[#18C37D]">
                  {msg}
                </div>
              )}

              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={toggleDuty}
                  className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 min-h-[44px] text-xs font-bold cursor-pointer transition-colors ${
                    duty
                      ? 'bg-[#006A4E] text-white'
                      : 'bg-[#132019] dark:bg-[#EFF5F1] text-white dark:text-[#081711]'
                  }`}
                >
                  <Radio className="w-4 h-4" />
                  {duty ? 'ডিউটি মোড বন্ধ করুন' : 'ডিউটি মোড চালু করুন'}
                </button>
                <button
                  type="button"
                  onClick={toggleLocation}
                  className="inline-flex items-center gap-2 rounded-xl border border-[#E0E7E2] dark:border-[#1D3B2E] hover:bg-[#F2F5F2] dark:hover:bg-[#142F25] px-4 py-2.5 min-h-[44px] text-xs font-bold cursor-pointer transition-colors"
                >
                  <MapPin className="w-4 h-4 text-[#006A4E] dark:text-[#18C37D]" />
                  {sharing ? 'লোকেশন শেয়ার বন্ধ করুন' : 'লোকেশন শেয়ার চালু করুন'}
                </button>
                {streamRef.current && (
                  <button
                    type="button"
                    onClick={stopCamera}
                    className="inline-flex items-center gap-2 rounded-xl border border-[#C62828]/30 text-[#C62828] dark:text-[#EF5350] px-4 py-2.5 min-h-[44px] text-xs font-bold cursor-pointer"
                  >
                    <CameraOff className="w-4 h-4" /> ক্যামেরা বন্ধ
                  </button>
                )}
              </div>

              {/* Emergency Report Form */}
              <div className="rounded-xl border border-[#C62828]/25 bg-[#C62828]/[0.03] dark:bg-[#C62828]/[0.08] p-4 space-y-3">
                <h4 className="font-extrabold text-sm text-[#C62828] dark:text-[#EF5350] flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4" /> জরুরি অনিয়ম রিপোর্ট
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    value={centre}
                    onChange={(e) => setCentre(e.target.value)}
                    placeholder="ভোটকেন্দ্রের নাম"
                    className={inputCls}
                  />
                  <input
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="অনিয়মের সংক্ষিপ্ত বিবরণ"
                    className={inputCls}
                  />
                </div>
                <button
                  type="button"
                  onClick={sendEmergency}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#C62828] hover:bg-[#A61E1E] text-white font-bold px-5 py-2.5 min-h-[44px] text-sm cursor-pointer transition-colors"
                >
                  <Camera className="w-4 h-4" /> জরুরি রিপোর্ট পাঠান
                </button>
              </div>

              <video
                ref={videoRef}
                playsInline
                muted
                className="w-full max-w-sm rounded-xl border border-[#E0E7E2] dark:border-[#1D3B2E] empty:hidden"
              />

              {(isSuper || isCandidate) && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 pt-2 border-t border-[#E0E7E2] dark:border-[#1D3B2E]">
                  <div className="space-y-3">
                    <h4 className="font-extrabold text-sm">
                      লাইভ লোকেশন ({isSuper ? 'সবাই' : 'আমার কর্মীরা'}) · {toBengaliDigits(locations.length)}
                    </h4>
                    <div className="space-y-2.5">
                      {locations.map((l) => (
                        <div
                          key={l.id}
                          className="rounded-xl bg-[#FAF8F4] dark:bg-[#142F25] border border-[#E0E7E2] dark:border-[#1D3B2E] p-3.5 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-sm">{l.name || 'কর্মী'}</span>
                            <span
                              className={`text-[11px] font-extrabold ${
                                l.duty || l.sharing
                                  ? 'text-[#006A4E] dark:text-[#18C37D]'
                                  : 'text-[#51665A] dark:text-[#9CB5A8]'
                              }`}
                            >
                              {l.duty ? 'ডিউটি চালু' : l.sharing ? 'শেয়ারিং চালু' : 'বন্ধ'}
                            </span>
                          </div>
                          {l.photoDataUrl && (
                            <img
                              src={l.photoDataUrl}
                              alt="লাইভ স্ন্যাপশট"
                              className="w-full max-h-48 object-cover rounded-lg"
                            />
                          )}
                          {l.lat != null && l.lng != null && (
                            <a
                              href={`https://maps.google.com/?q=${l.lat},${l.lng}`}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-xs font-bold text-[#006A4E] dark:text-[#18C37D] hover:underline"
                            >
                              <ExternalLink className="w-3.5 h-3.5" /> মানচিত্রে দেখুন
                            </a>
                          )}
                        </div>
                      ))}
                      {locations.length === 0 && (
                        <p className="text-xs text-[#51665A] dark:text-[#9CB5A8]">
                          বর্তমানে কোনো লাইভ লোকেশন নেই।
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="space-y-3">
                    <h4 className="font-extrabold text-sm">
                      জরুরি ঘটনা · {toBengaliDigits(incidents.length)}
                    </h4>
                    <div className="space-y-2.5">
                      {incidents.map((i) => (
                        <div
                          key={i.id}
                          className="rounded-xl bg-[#FAF8F4] dark:bg-[#142F25] border border-[#E0E7E2] dark:border-[#1D3B2E] p-3.5 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-sm">{i.reporterName || 'রিপোর্টার'}</span>
                            <span
                              className={`text-[11px] font-extrabold ${
                                i.status === 'open'
                                  ? 'text-[#C62828] dark:text-[#EF5350]'
                                  : 'text-[#006A4E] dark:text-[#18C37D]'
                              }`}
                            >
                              {i.status === 'open' ? 'খোলা' : 'নিষ্পন্ন'}
                            </span>
                          </div>
                          <p className="text-xs text-[#51665A] dark:text-[#9CB5A8]">
                            {[i.centre, i.note].filter(Boolean).join(' · ') || 'বিবরণ নেই'}
                          </p>
                          {i.photoDataUrl && (
                            <img
                              src={i.photoDataUrl}
                              alt="ঘটনার ছবি"
                              className="w-full max-h-48 object-cover rounded-lg"
                            />
                          )}
                          <div className="flex flex-wrap gap-2 pt-1">
                            {i.lat != null && i.lng != null && (
                              <a
                                href={`https://maps.google.com/?q=${i.lat},${i.lng}`}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 rounded-lg border border-[#E0E7E2] dark:border-[#1D3B2E] text-[11px] font-bold px-2.5 py-1.5"
                              >
                                <MapPin className="w-3 h-3" /> ম্যাপ
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={() => exportIncident(i)}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#006A4E] text-white text-[11px] font-bold px-2.5 py-1.5 cursor-pointer"
                            >
                              <Download className="w-3 h-3" /> রিপোর্ট ডাউনলোড
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                updateDoc(doc(db, 'incidents', i.id), {
                                  status: i.status === 'open' ? 'closed' : 'open',
                                })
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-[#E0E7E2] dark:border-[#1D3B2E] text-[11px] font-bold px-2.5 py-1.5 cursor-pointer"
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              {i.status === 'open' ? 'বন্ধ করুন' : 'খুলুন'}
                            </button>
                          </div>
                        </div>
                      ))}
                      {incidents.length === 0 && (
                        <p className="text-xs text-[#51665A] dark:text-[#9CB5A8]">
                          কোনো জরুরি ঘটনার রিপোর্ট নেই।
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Duty Mode Fullscreen Overlay */}
      <AnimatePresence>
        {duty && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[95] bg-[#081711]/95 backdrop-blur-md text-[#EFF5F1] flex flex-col items-center justify-center gap-5 p-6 text-center"
          >
            <div className="w-16 h-16 rounded-2xl bg-[#18C37D]/20 text-[#18C37D] flex items-center justify-center">
              <Radio className="w-8 h-8" />
            </div>
            <div className="space-y-2 max-w-sm">
              <h3 className="text-2xl font-extrabold">ডিউটি মোড চালু আছে</h3>
              <p className="text-sm text-[#9CB5A8] leading-relaxed">
                লাইভ লোকেশন ও ক্যামেরা স্ন্যাপশট আপনার প্রার্থী অ্যাডমিন এবং সুপার অ্যাডমিন দেখতে পাচ্ছেন।
              </p>
            </div>
            <button
              type="button"
              onClick={toggleDuty}
              className="rounded-xl bg-[#C62828] hover:bg-[#A61E1E] text-white font-bold px-7 py-3 min-h-[48px] text-sm cursor-pointer transition-colors"
            >
              ডিউটি মোড বন্ধ করুন
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
