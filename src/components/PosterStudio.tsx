import { useEffect, useRef, useState } from 'react';
import {
  ImagePlus,
  LayoutTemplate,
  Sparkles,
  Camera,
  Video,
  Package,
  ShieldCheck,
  HelpCircle,
  Download,
  Share2,
  Trash2,
  Eye,
  EyeOff,
  Wand2,
  Plus,
  Check,
  ExternalLink,
} from 'lucide-react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { submitPosterOrder } from '../lib/db';
import { isMasterAdminEmail, toBengaliDigits } from '../utils/electionMath';
import type { AppUserProfile } from '../types/app';
import { TabPanel } from './MotionPrimitives';

type Box = {
  id: string;
  field: string;
  x: number;
  y: number;
  w: number;
  h: number;
  font: string;
  size: number;
  color: string;
  align: string;
};

type Row = Record<string, any> & { id: string };

const FONTS = ['Hind Siliguri', 'Baloo Da 2', 'Noto Sans Bengali', 'sans-serif'];

const FIELDS: Record<string, string> = {
  name: 'প্রার্থীর নাম',
  symbol: 'প্রতীক ছবি',
  candidatePhoto: 'প্রার্থীর ছবি',
  programmePhoto: 'প্রোগ্রামের ছবি',
  post: 'পদবি',
  unionWard: 'ইউনিয়ন / ওয়ার্ড',
  appeal: 'ভোটের আবেদন',
  date: 'তারিখ',
  freeText: 'মুক্ত লেখা',
};

const BUILTINS: Row[] = [
  {
    id: 'builtin1',
    name: 'টেমপ্লেট ১ (ক্লাসিক)',
    imageUrl: '/templates/poster-card-template-empty.png',
    assignedCandidateId: 'all',
    boxes: [],
  },
  {
    id: 'builtin2',
    name: 'টেমপ্লেট ২ (এলিগ্যান্ট)',
    imageUrl: '/templates/poster-card-template-style2.png',
    assignedCandidateId: 'all',
    boxes: [],
  },
  {
    id: 'builtin3',
    name: 'টেমপ্লেট ৩ (মডার্ন)',
    imageUrl: '/templates/poster-card-template-style3.png',
    assignedCandidateId: 'all',
    boxes: [],
  },
];

const defaultBoxes = (): Box[] => [
  { id: 'b1', field: 'programmePhoto', x: 0, y: 0.16, w: 1, h: 0.58, font: FONTS[0], size: 40, color: '#ffffff', align: 'center' },
  { id: 'b2', field: 'symbol', x: 0.04, y: 0.02, w: 0.2, h: 0.13, font: FONTS[0], size: 40, color: '#ffffff', align: 'center' },
  { id: 'b3', field: 'candidatePhoto', x: 0.62, y: 0.52, w: 0.38, h: 0.34, font: FONTS[0], size: 40, color: '#ffffff', align: 'center' },
  { id: 'b4', field: 'unionWard', x: 0.25, y: 0.03, w: 0.7, h: 0.07, font: FONTS[0], size: 44, color: '#ffffff', align: 'center' },
  { id: 'b5', field: 'name', x: 0.03, y: 0.82, w: 0.94, h: 0.08, font: FONTS[1], size: 72, color: '#ffffff', align: 'center' },
  { id: 'b6', field: 'post', x: 0.03, y: 0.9, w: 0.94, h: 0.05, font: FONTS[0], size: 40, color: '#ffd54f', align: 'center' },
  { id: 'b7', field: 'appeal', x: 0.03, y: 0.95, w: 0.94, h: 0.04, font: FONTS[0], size: 34, color: '#ffffff', align: 'center' },
];

function compressImage(file: File, max = 1080): Promise<string> {
  return new Promise((res, rej) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const s = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * s);
      c.height = Math.round(img.height * s);
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(objectUrl);
      res(c.toDataURL(file.type === 'image/png' ? 'image/png' : 'image/jpeg', 0.82));
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(objectUrl);
      rej(err);
    };
    img.src = objectUrl;
  });
}

function loadImg(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const i = new Image();
    i.crossOrigin = 'anonymous';
    i.onload = () => res(i);
    i.onerror = rej;
    i.src = src;
  });
}

async function shareOrDownload(dataUrl: string, name: string) {
  try {
    const blob = await (await fetch(dataUrl)).blob();
    const f = new File([blob], name, { type: blob.type });
    if (navigator.canShare?.({ files: [f] })) {
      await navigator.share({ files: [f], title: name });
      return;
    }
  } catch {
    // Fallback to direct download
  }
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = name;
  a.click();
}

type StudioTab = 'maker' | 'templates' | 'photos' | 'videos' | 'myposters' | 'orders' | 'perm' | 'help';

export function PosterStudio({
  profile,
  initialTab,
}: {
  profile: AppUserProfile;
  initialTab?: StudioTab;
}) {
  const isSuper = isMasterAdminEmail(profile.email) || profile.role === 'super_admin';
  const isCandidate = profile.role === 'admin';
  const isWorker = profile.role === 'worker';
  const candidateId = profile.candidateId || profile.uid;

  const defaultTab: StudioTab = initialTab ?? (isWorker ? 'myposters' : isSuper ? 'templates' : 'maker');
  const [tab, setTab] = useState<StudioTab>(defaultTab);
  const [permitted, setPermitted] = useState(isSuper);
  const [templates, setTemplates] = useState<Row[]>(BUILTINS);
  const [photos, setPhotos] = useState<Row[]>([]);
  const [posters, setPosters] = useState<Row[]>([]);
  const [videos, setVideos] = useState<Row[]>([]);
  const [orders, setOrders] = useState<Row[]>([]);
  const [candidates, setCandidates] = useState<Row[]>([]);
  const [perms, setPerms] = useState<Record<string, boolean>>({});
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  // Template editor state (Super Admin)
  const [tplName, setTplName] = useState('');
  const [assign, setAssign] = useState('all');
  const [tplImg, setTplImg] = useState('');
  const [editTpl, setEditTpl] = useState<Row | null>(null);
  const [boxes, setBoxes] = useState<Box[]>(defaultBoxes());
  const [selBox, setSelBox] = useState('');
  const drag = useRef<{
    id: string;
    mode: 'move' | 'resize';
    cx: number;
    cy: number;
    x: number;
    y: number;
    w: number;
    h: number;
  } | null>(null);

  // Programme photo form
  const [photoMeta, setPhotoMeta] = useState({ place: '', date: '', caption: '' });

  // Video & order forms
  const [videoForm, setVideoForm] = useState({ title: '', url: '', candidateId: 'all' });
  const [orderForm, setOrderForm] = useState({ sizeType: 'পোস্টার (১০৮০×১৩৫০)', quantity: '100', notes: '' });

  // Poster maker state
  const [selTpl, setSelTpl] = useState('builtin1');
  const [progImg, setProgImg] = useState('');
  const [candImg, setCandImg] = useState('');
  const [symImg, setSymImg] = useState('');
  const [texts, setTexts] = useState({
    name: profile.name || '',
    post: profile.post || 'সাধারণ সদস্য প্রার্থী',
    unionWard: `${profile.union || ''}${profile.ward ? ` · ওয়ার্ড ${profile.ward}` : ''}`.trim(),
    appeal: 'আপনার মূল্যবান ভোট দিন',
    date: '',
    freeText: '',
  });
  const [font, setFont] = useState(FONTS[0]);
  const [bw, setBw] = useState(false);
  const [posterUrl, setPosterUrl] = useState('');

  // Permission listener for Candidate Admin
  useEffect(() => {
    if (isSuper) {
      setPermitted(true);
      return;
    }
    if (!isCandidate) return;
    const unsub = onSnapshot(
      doc(db, 'posterPermissions', candidateId),
      (snap) => setPermitted(Boolean(snap.data()?.posterAccess)),
      () => setPermitted(false),
    );
    return () => unsub();
  }, [isSuper, isCandidate, candidateId]);

  // Unified data listener with full cleanup (zero leaks, rule-compliant filters)
  useEffect(() => {
    if (!isSuper && !isWorker && !(isCandidate && permitted)) return;

    const unsubs: Array<() => void> = [];
    const safeErr = () => {};

    if (isSuper || isCandidate) {
      unsubs.push(
        onSnapshot(
          collection(db, 'posterTemplates'),
          (s) => setTemplates([...BUILTINS, ...s.docs.map((d) => ({ id: d.id, ...d.data() }))]),
          safeErr,
        ),
      );
      unsubs.push(
        onSnapshot(
          isSuper
            ? collection(db, 'posterOrders')
            : query(collection(db, 'posterOrders'), where('candidateId', '==', candidateId)),
          (s) =>
            setOrders(
              s.docs
                .map((d) => ({ id: d.id, ...d.data() }))
                .sort((a: Row, b: Row) => String(b.createdAt || '').localeCompare(String(a.createdAt || ''))),
            ),
          safeErr,
        ),
      );
    }

    // Programme photos — workers must filter visible == true for Firestore list rule compliance
    const pq = isSuper
      ? collection(db, 'programmePhotos')
      : isWorker
        ? query(
            collection(db, 'programmePhotos'),
            where('candidateId', '==', candidateId),
            where('visible', '==', true),
          )
        : query(collection(db, 'programmePhotos'), where('candidateId', '==', candidateId));
    unsubs.push(
      onSnapshot(
        pq,
        (s) =>
          setPhotos(
            s.docs
              .map((d) => ({ id: d.id, ...d.data() }))
              .sort((a: Row, b: Row) => String(b.createdAt || '').localeCompare(String(a.createdAt || ''))),
          ),
        safeErr,
      ),
    );

    // Generated posters — workers must filter visible == true
    const gq = isSuper
      ? collection(db, 'generatedPosters')
      : isWorker
        ? query(
            collection(db, 'generatedPosters'),
            where('candidateId', '==', candidateId),
            where('visible', '==', true),
          )
        : query(collection(db, 'generatedPosters'), where('candidateId', '==', candidateId));
    unsubs.push(
      onSnapshot(
        gq,
        (s) =>
          setPosters(
            s.docs
              .map((d) => ({ id: d.id, ...d.data() }))
              .sort((a: Row, b: Row) => String(b.createdAt || '').localeCompare(String(a.createdAt || ''))),
          ),
        safeErr,
      ),
    );

    // Studio videos — match rules for super/candidate/worker
    const vq = isSuper
      ? collection(db, 'videos')
      : isWorker
        ? query(
            collection(db, 'videos'),
            where('visible', '==', true),
            where('candidateId', 'in', ['all', candidateId]),
          )
        : query(collection(db, 'videos'), where('candidateId', 'in', ['all', candidateId]));
    unsubs.push(
      onSnapshot(
        vq,
        (s) => setVideos(s.docs.map((d) => ({ id: d.id, ...d.data() }))),
        safeErr,
      ),
    );

    if (isSuper) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'users'), where('role', '==', 'admin')),
          (s) => setCandidates(s.docs.map((d) => ({ id: d.id, ...d.data() }))),
          safeErr,
        ),
      );
      unsubs.push(
        onSnapshot(
          collection(db, 'posterPermissions'),
          (s) => {
            const map: Record<string, boolean> = {};
            s.docs.forEach((d) => {
              map[d.id] = Boolean(d.data().posterAccess);
            });
            setPerms(map);
          },
          safeErr,
        ),
      );
    }

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [isSuper, isCandidate, isWorker, permitted, candidateId]);

  if (!isSuper && !isCandidate && !isWorker) return null;

  // Candidate without permission sees a clean, helpful status card instead of silent null
  if (isCandidate && !permitted) {
    return (
      <div className="rounded-2xl bg-white dark:bg-[#0F241C] border border-[#E0E7E2] dark:border-[#1D3B2E] p-8 text-center space-y-2.5 max-w-xl mx-auto">
        <div className="w-12 h-12 rounded-xl bg-[#D99400]/12 text-[#A97100] dark:text-[#F5B82E] flex items-center justify-center mx-auto">
          <ShieldCheck className="w-6 h-6" />
        </div>
        <h3 className="text-base font-extrabold">পোস্টার স্টুডিও অনুমতি অপেক্ষমাণ</h3>
        <p className="text-xs text-[#51665A] dark:text-[#9CB5A8] leading-relaxed">
          সুপার অ্যাডমিন আপনার অ্যাকাউন্টের জন্য পোস্টার স্টুডিও চালু করলে এখান থেকেই টেমপ্লেট দিয়ে পোস্টার তৈরি ও কর্মীদের সাথে শেয়ার করতে পারবেন।
        </p>
      </div>
    );
  }

  const myTemplates = templates.filter(
    (t) => isSuper || t.assignedCandidateId === 'all' || t.assignedCandidateId === candidateId,
  );

  const visiblePhotos = isWorker ? photos.filter((p) => p.visible) : photos;
  const visiblePosters = isWorker ? posters.filter((p) => p.visible) : posters;

  async function uploadTemplate() {
    if (!tplImg) {
      setFeedback({ kind: 'err', text: 'আগে টেমপ্লেট ছবি নির্বাচন করুন।' });
      return;
    }
    setBusy(true);
    try {
      await addDoc(collection(db, 'posterTemplates'), {
        name: tplName.trim() || 'নতুন টেমপ্লেট',
        imageDataUrl: tplImg,
        assignedCandidateId: assign,
        boxes,
        createdBy: profile.email || '',
        createdAt: new Date().toISOString(),
      });
      setTplName('');
      setTplImg('');
      setFeedback({ kind: 'ok', text: 'টেমপ্লেট সফলভাবে সংরক্ষিত হয়েছে।' });
    } catch {
      setFeedback({ kind: 'err', text: 'টেমপ্লেট সংরক্ষণ করা যায়নি।' });
    } finally {
      setBusy(false);
    }
  }

  async function saveBoxes() {
    if (!editTpl) {
      setFeedback({ kind: 'err', text: 'আগে একটি টেমপ্লেট নির্বাচন করুন।' });
      return;
    }
    setBusy(true);
    try {
      if (String(editTpl.id).startsWith('builtin')) {
        const ref = await addDoc(collection(db, 'posterTemplates'), {
          name: `${editTpl.name} (কাস্টম)`,
          imageUrl: editTpl.imageUrl,
          assignedCandidateId: 'all',
          boxes,
          createdBy: profile.email || '',
          createdAt: new Date().toISOString(),
        });
        setEditTpl({ ...editTpl, id: ref.id });
        setFeedback({ kind: 'ok', text: 'বিল্ট-ইন টেমপ্লেট কপি করে বক্স লেআউট সেভ হয়েছে।' });
      } else {
        await updateDoc(doc(db, 'posterTemplates', editTpl.id), { boxes });
        setFeedback({ kind: 'ok', text: 'বক্স লেআউট সেভ হয়েছে।' });
      }
    } catch {
      setFeedback({ kind: 'err', text: 'বক্স লেআউট সেভ করা যায়নি।' });
    } finally {
      setBusy(false);
    }
  }

  async function uploadPhoto(file: File) {
    setBusy(true);
    try {
      const data = await compressImage(file);
      await addDoc(collection(db, 'programmePhotos'), {
        candidateId,
        ownerUid: profile.uid,
        ownerName: profile.name,
        imageDataUrl: data,
        ...photoMeta,
        visible: true,
        createdAt: new Date().toISOString(),
      });
      setPhotoMeta({ place: '', date: '', caption: '' });
      setFeedback({ kind: 'ok', text: 'প্রোগ্রামের ছবি আপলোড হয়েছে।' });
    } catch {
      setFeedback({ kind: 'err', text: 'ছবি আপলোড করা যায়নি।' });
    } finally {
      setBusy(false);
    }
  }

  async function removeBg() {
    if (!candImg) {
      setFeedback({ kind: 'err', text: 'আগে প্রার্থীর ছবি নির্বাচন করুন।' });
      return;
    }
    try {
      const img = await loadImg(candImg);
      const c = document.createElement('canvas');
      c.width = img.width;
      c.height = img.height;
      const x = c.getContext('2d')!;
      x.drawImage(img, 0, 0);
      const d = x.getImageData(0, 0, c.width, c.height);
      const r0 = d.data[0];
      const g0 = d.data[1];
      const b0 = d.data[2];
      for (let i = 0; i < d.data.length; i += 4) {
        const dist = Math.abs(d.data[i] - r0) + Math.abs(d.data[i + 1] - g0) + Math.abs(d.data[i + 2] - b0);
        if (dist < 90) d.data[i + 3] = 0;
        else if (dist < 150) d.data[i + 3] = Math.round((255 * (dist - 90)) / 60);
      }
      x.putImageData(d, 0, 0);
      setCandImg(c.toDataURL('image/png'));
      setFeedback({
        kind: 'ok',
        text: 'ব্যাকগ্রাউন্ড সরানো হয়েছে। একরঙা পটভূমিতে সবচেয়ে ভালো কাজ করে।',
      });
    } catch {
      setFeedback({ kind: 'err', text: 'ব্যাকগ্রাউন্ড সরানো যায়নি।' });
    }
  }

  async function renderPoster() {
    setBusy(true);
    try {
      const W = 1080;
      const H = 1350;
      const c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      const x = c.getContext('2d')!;
      const tpl = myTemplates.find((t) => t.id === selTpl) || BUILTINS[0];
      const bx: Box[] = tpl.boxes?.length ? tpl.boxes : defaultBoxes();

      const grad = x.createLinearGradient(0, 0, W, H);
      grad.addColorStop(0, '#00513B');
      grad.addColorStop(1, '#0F241C');
      x.fillStyle = grad;
      x.fillRect(0, 0, W, H);

      const drawCover = async (src: string, b: Box) => {
        if (!src) return;
        const i = await loadImg(src);
        const dx = b.x * W;
        const dy = b.y * H;
        const dw = b.w * W;
        const dh = b.h * H;
        const s = Math.max(dw / i.width, dh / i.height);
        x.save();
        x.beginPath();
        x.rect(dx, dy, dw, dh);
        x.clip();
        if (bw) x.filter = 'grayscale(1)';
        x.drawImage(i, dx + (dw - i.width * s) / 2, dy + (dh - i.height * s) / 2, i.width * s, i.height * s);
        x.restore();
        x.filter = 'none';
      };

      const progBox = bx.find((b) => b.field === 'programmePhoto');
      if (progBox) await drawCover(progImg, progBox);

      const tplSrc = tpl.imageDataUrl || tpl.imageUrl;
      if (tplSrc) {
        try {
          const ti = await loadImg(tplSrc);
          x.drawImage(ti, 0, 0, W, H);
        } catch {
          // ignore broken image
        }
      }

      for (const b of bx) {
        if (b.field === 'candidatePhoto') await drawCover(candImg, b);
        else if (b.field === 'symbol') await drawCover(symImg, b);
        else if (b.field !== 'programmePhoto') {
          const text = (texts as Record<string, string>)[b.field] || '';
          if (!text) continue;
          let size = b.size || 40;
          x.fillStyle = b.color || '#ffffff';
          x.textAlign = (b.align as CanvasTextAlign) || 'center';
          x.textBaseline = 'middle';
          const maxW = b.w * W - 16;
          do {
            x.font = `700 ${size}px "${b.font || font}", sans-serif`;
            size -= 2;
          } while (x.measureText(text).width > maxW && size > 12);
          const tx =
            b.align === 'left'
              ? b.x * W + 8
              : b.align === 'right'
                ? (b.x + b.w) * W - 8
                : (b.x + b.w / 2) * W;
          x.fillText(text, tx, (b.y + b.h / 2) * H, maxW);
        }
      }

      x.fillStyle = 'rgba(255,255,255,0.86)';
      x.font = `600 26px "${font}", sans-serif`;
      x.textAlign = 'center';
      x.fillText('ভোটের মাঠ', W / 2, H - 18);
      setPosterUrl(c.toDataURL('image/png'));
      setFeedback({ kind: 'ok', text: 'পোস্টার তৈরি হয়েছে। এখন ডাউনলোড বা শেয়ার করুন।' });
    } catch {
      setFeedback({ kind: 'err', text: 'পোস্টার রেন্ডার করা যায়নি।' });
    } finally {
      setBusy(false);
    }
  }

  async function savePosterForWorkers() {
    if (!posterUrl) return;
    setBusy(true);
    try {
      const img = await loadImg(posterUrl);
      let w = 720;
      let q = 0.72;
      let small = '';
      do {
        const c = document.createElement('canvas');
        c.width = w;
        c.height = Math.round(w * 1.25);
        c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
        small = c.toDataURL('image/jpeg', q);
        w -= 120;
        q -= 0.1;
      } while (small.length > 650000 && w > 300);

      await addDoc(collection(db, 'generatedPosters'), {
        candidateId,
        ownerUid: profile.uid,
        ownerName: profile.name,
        imageDataUrl: small,
        visible: true,
        createdAt: new Date().toISOString(),
      });
      setFeedback({ kind: 'ok', text: 'পোস্টার সেভ হয়েছে — মাঠ কর্মীরা দেখতে ও শেয়ার করতে পারবে।' });
    } catch {
      setFeedback({ kind: 'err', text: 'পোস্টার সেভ করা যায়নি।' });
    } finally {
      setBusy(false);
    }
  }

  const tabs: Array<{ id: StudioTab; label: string; icon: typeof Sparkles }> = isSuper
    ? [
        { id: 'templates', label: 'টেমপ্লেট গ্যালারি', icon: LayoutTemplate },
        { id: 'maker', label: 'পোস্টার মেকার', icon: Sparkles },
        { id: 'photos', label: 'প্রোগ্রামের ছবি', icon: Camera },
        { id: 'videos', label: 'স্টুডিও ভিডিও', icon: Video },
        { id: 'orders', label: 'অর্ডার', icon: Package },
        { id: 'perm', label: 'পোস্টার অনুমতি', icon: ShieldCheck },
        { id: 'help', label: 'সাহায্য', icon: HelpCircle },
      ]
    : isCandidate
      ? [
          { id: 'maker', label: 'পোস্টার মেকার', icon: Sparkles },
          { id: 'myposters', label: 'আমার পোস্টার', icon: ImagePlus },
          { id: 'photos', label: 'প্রোগ্রামের ছবি', icon: Camera },
          { id: 'videos', label: 'স্টুডিও ভিডিও', icon: Video },
          { id: 'orders', label: 'অর্ডার', icon: Package },
          { id: 'help', label: 'সাহায্য', icon: HelpCircle },
        ]
      : [
          { id: 'myposters', label: 'প্রার্থীর পোস্টার', icon: ImagePlus },
          { id: 'photos', label: 'প্রোগ্রামের ছবি', icon: Camera },
          { id: 'videos', label: 'শেয়ারকৃত ভিডিও', icon: Video },
        ];

  const inputCls =
    'w-full min-h-[42px] rounded-xl bg-[#FAF8F4] dark:bg-[#0B1B15] border border-[#E0E7E2] dark:border-[#1D3B2E] px-3.5 py-2 text-sm text-[#132019] dark:text-[#EFF5F1] focus:outline-none focus:ring-2 focus:ring-[#006A4E]/35 dark:focus:ring-[#18C37D]/35';

  const sel = boxes.find((b) => b.id === selBox);

  return (
    <div className="space-y-5">
      {/* Sub-navigation bar */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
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
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 min-h-[40px] text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors border ${
                active
                  ? 'bg-[#006A4E] text-white border-[#006A4E]'
                  : 'bg-white dark:bg-[#0F241C] text-[#51665A] dark:text-[#9CB5A8] border-[#E0E7E2] dark:border-[#1D3B2E] hover:border-[#006A4E]/40 hover:text-[#132019] dark:hover:text-[#EFF5F1]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {feedback && (
        <div
          className={`rounded-xl px-4 py-2.5 text-xs font-bold border ${
            feedback.kind === 'ok'
              ? 'bg-[#E8F4EE] dark:bg-[#16372A] border-[#006A4E]/20 text-[#006A4E] dark:text-[#18C37D]'
              : 'bg-[#C62828]/10 border-[#C62828]/25 text-[#C62828] dark:text-[#EF5350]'
          }`}
        >
          {feedback.text}
        </div>
      )}

      <TabPanel tabKey={tab}>
        {/* SUPER ADMIN: POSTER PERMISSIONS */}
        {isSuper && tab === 'perm' && (
          <div className="space-y-3">
            <p className="text-xs text-[#51665A] dark:text-[#9CB5A8]">
              কোন প্রার্থী পোস্টার স্টুডিও ব্যবহার করে পোস্টার তৈরি ও কর্মীদের শেয়ার করতে পারবেন তা এখান থেকে নিয়ন্ত্রণ করুন।
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {candidates.map((cd) => {
                const cid = cd.candidateId || cd.id;
                const enabled = Boolean(perms[cid]);
                return (
                  <div
                    key={cd.id}
                    className="rounded-2xl bg-white dark:bg-[#0F241C] border border-[#E0E7E2] dark:border-[#1D3B2E] p-4 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="font-extrabold text-sm truncate">{cd.name || 'প্রার্থী'}</p>
                      <p className="text-[11px] text-[#51665A] dark:text-[#9CB5A8] truncate">
                        {cd.email || cd.phone || ''} · {cd.post || 'প্রার্থী'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await setDoc(doc(db, 'posterPermissions', cid), {
                          candidateId: cid,
                          posterAccess: !enabled,
                          updatedBy: profile.email || '',
                          updatedAt: new Date().toISOString(),
                        });
                        setFeedback({
                          kind: 'ok',
                          text: `${cd.name || 'প্রার্থী'}-এর পোস্টার স্টুডিও ${!enabled ? 'চালু' : 'বন্ধ'} করা হয়েছে।`,
                        });
                      }}
                      className={`rounded-xl px-3.5 py-2 min-h-[38px] text-xs font-bold shrink-0 cursor-pointer transition-colors ${
                        enabled
                          ? 'bg-[#006A4E] text-white'
                          : 'bg-[#F2F5F2] dark:bg-[#142F25] text-[#51665A] dark:text-[#9CB5A8] border border-[#E0E7E2] dark:border-[#1D3B2E]'
                      }`}
                    >
                      {enabled ? 'চালু আছে' : 'চালু করুন'}
                    </button>
                  </div>
                );
              })}
              {candidates.length === 0 && (
                <p className="text-sm text-[#51665A] dark:text-[#9CB5A8] col-span-full py-6 text-center">
                  কোনো প্রার্থী অ্যাকাউন্ট পাওয়া যায়নি।
                </p>
              )}
            </div>
          </div>
        )}

        {/* SUPER ADMIN: TEMPLATES */}
        {isSuper && tab === 'templates' && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5">
              {myTemplates.map((t) => (
                <div
                  key={t.id}
                  className="rounded-2xl bg-white dark:bg-[#0F241C] border border-[#E0E7E2] dark:border-[#1D3B2E] overflow-hidden"
                >
                  <div className="aspect-[4/5] bg-[#F2F5F2] dark:bg-[#142F25]">
                    <img
                      src={t.imageDataUrl || t.imageUrl}
                      alt={t.name}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-3">
                    <p className="font-bold text-xs truncate">{t.name}</p>
                    <p className="text-[11px] text-[#51665A] dark:text-[#9CB5A8]">
                      {t.assignedCandidateId === 'all' ? 'সব প্রার্থী' : 'নির্দিষ্ট প্রার্থী'}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="rounded-2xl bg-white dark:bg-[#0F241C] border border-[#E0E7E2] dark:border-[#1D3B2E] p-5 space-y-3">
                <h4 className="font-extrabold text-sm">নতুন টেমপ্লেট আপলোড (১০৮০×১৩৫০ PNG)</h4>
                <input
                  value={tplName}
                  onChange={(e) => setTplName(e.target.value)}
                  placeholder="টেমপ্লেটের নাম"
                  className={inputCls}
                />
                <select value={assign} onChange={(e) => setAssign(e.target.value)} className={inputCls}>
                  <option value="all">সব প্রার্থীকে পাঠান</option>
                  {candidates.map((cd) => (
                    <option key={cd.id} value={cd.candidateId || cd.id}>
                      {cd.name || cd.email}
                    </option>
                  ))}
                </select>
                <input
                  type="file"
                  accept="image/png,image/jpeg"
                  onChange={async (e) => {
                    if (e.target.files?.[0]) setTplImg(await compressImage(e.target.files[0], 1350));
                  }}
                  className={inputCls}
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={uploadTemplate}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#006A4E] hover:bg-[#00513B] text-white font-bold px-5 py-2.5 min-h-[42px] text-xs cursor-pointer disabled:opacity-60"
                >
                  <Plus className="w-4 h-4" /> টেমপ্লেট সংরক্ষণ করুন
                </button>
              </div>

              <div className="rounded-2xl bg-white dark:bg-[#0F241C] border border-[#E0E7E2] dark:border-[#1D3B2E] p-5 space-y-3">
                <h4 className="font-extrabold text-sm">প্লেসহোল্ডার বক্স বসান (টেনে সরান)</h4>
                <select
                  value={editTpl?.id || ''}
                  onChange={(e) => {
                    const t = templates.find((y) => y.id === e.target.value);
                    setEditTpl(t || null);
                    setBoxes(t?.boxes?.length ? t.boxes : defaultBoxes());
                  }}
                  className={inputCls}
                >
                  <option value="">টেমপ্লেট বেছে নিন</option>
                  {templates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
                <div
                  className="relative w-full max-w-[320px] aspect-[4/5] bg-[#132019] rounded-xl overflow-hidden mx-auto touch-none"
                  onPointerMove={(e) => {
                    if (!drag.current) return;
                    const r = e.currentTarget.getBoundingClientRect();
                    const dx = (e.clientX - drag.current.cx) / r.width;
                    const dy = (e.clientY - drag.current.cy) / r.height;
                    setBoxes((bs) =>
                      bs.map((b) =>
                        b.id !== drag.current?.id
                          ? b
                          : drag.current.mode === 'move'
                            ? {
                                ...b,
                                x: Math.max(0, Math.min(1 - b.w, drag.current.x + dx)),
                                y: Math.max(0, Math.min(1 - b.h, drag.current.y + dy)),
                              }
                            : {
                                ...b,
                                w: Math.max(0.05, Math.min(1 - b.x, drag.current.w + dx)),
                                h: Math.max(0.03, Math.min(1 - b.y, drag.current.h + dy)),
                              },
                      ),
                    );
                  }}
                  onPointerUp={() => {
                    drag.current = null;
                  }}
                >
                  {(editTpl?.imageDataUrl || editTpl?.imageUrl) && (
                    <img
                      src={editTpl.imageDataUrl || editTpl.imageUrl}
                      alt=""
                      className="w-full h-full object-cover"
                    />
                  )}
                  {boxes.map((b) => (
                    <div
                      key={b.id}
                      onPointerDown={(e) => {
                        setSelBox(b.id);
                        drag.current = {
                          id: b.id,
                          mode: 'move',
                          cx: e.clientX,
                          cy: e.clientY,
                          x: b.x,
                          y: b.y,
                          w: b.w,
                          h: b.h,
                        };
                      }}
                      style={{
                        left: `${b.x * 100}%`,
                        top: `${b.y * 100}%`,
                        width: `${b.w * 100}%`,
                        height: `${b.h * 100}%`,
                      }}
                      className={`absolute border-2 text-[10px] font-bold text-white p-0.5 overflow-hidden select-none cursor-move ${
                        selBox === b.id
                          ? 'border-[#F5B82E] bg-[#F5B82E]/20'
                          : 'border-[#18C37D] bg-[#18C37D]/20'
                      }`}
                    >
                      {FIELDS[b.field]}
                      <span
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          setSelBox(b.id);
                          drag.current = {
                            id: b.id,
                            mode: 'resize',
                            cx: e.clientX,
                            cy: e.clientY,
                            x: b.x,
                            y: b.y,
                            w: b.w,
                            h: b.h,
                          };
                        }}
                        className="absolute right-0 bottom-0 w-4 h-4 bg-[#F5B82E] cursor-nwse-resize"
                      />
                    </div>
                  ))}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {Object.keys(FIELDS).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() =>
                        setBoxes([
                          ...boxes,
                          {
                            id: `b${Date.now()}`,
                            field: f,
                            x: 0.1,
                            y: 0.1,
                            w: 0.4,
                            h: 0.08,
                            font: FONTS[0],
                            size: 44,
                            color: '#ffffff',
                            align: 'center',
                          },
                        ])
                      }
                      className="rounded-lg bg-[#F2F5F2] dark:bg-[#142F25] border border-[#E0E7E2] dark:border-[#1D3B2E] px-2.5 py-1 text-[11px] font-bold cursor-pointer"
                    >
                      + {FIELDS[f]}
                    </button>
                  ))}
                </div>
                {sel && (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-2 border-t border-[#E0E7E2] dark:border-[#1D3B2E]">
                    <select
                      value={sel.font}
                      onChange={(e) => setBoxes(boxes.map((b) => (b.id === sel.id ? { ...b, font: e.target.value } : b)))}
                      className={inputCls}
                    >
                      {FONTS.map((f) => (
                        <option key={f}>{f}</option>
                      ))}
                    </select>
                    <input
                      type="number"
                      value={sel.size}
                      onChange={(e) => setBoxes(boxes.map((b) => (b.id === sel.id ? { ...b, size: Number(e.target.value) } : b)))}
                      className={inputCls}
                    />
                    <input
                      type="color"
                      value={sel.color}
                      onChange={(e) => setBoxes(boxes.map((b) => (b.id === sel.id ? { ...b, color: e.target.value } : b)))}
                      className={`${inputCls} p-1`}
                    />
                    <button
                      type="button"
                      onClick={() => setBoxes(boxes.filter((b) => b.id !== sel.id))}
                      className="rounded-xl bg-[#C62828]/10 text-[#C62828] dark:text-[#EF5350] text-xs font-bold px-3 py-2 cursor-pointer"
                    >
                      বক্স মুছুন
                    </button>
                  </div>
                )}
                <button
                  type="button"
                  disabled={busy}
                  onClick={saveBoxes}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#006A4E] text-white font-bold px-5 py-2.5 min-h-[42px] text-xs cursor-pointer"
                >
                  <Check className="w-4 h-4" /> লেআউট সেভ করুন
                </button>
              </div>
            </div>
          </div>
        )}

        {/* POSTER MAKER */}
        {tab === 'maker' && (isSuper || isCandidate) && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 space-y-4">
              <div className="rounded-2xl bg-white dark:bg-[#0F241C] border border-[#E0E7E2] dark:border-[#1D3B2E] p-4 sm:p-5 space-y-3">
                <h4 className="font-extrabold text-sm">১. টেমপ্লেট বেছে নিন</h4>
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
                  {myTemplates.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setSelTpl(t.id)}
                      className={`rounded-xl overflow-hidden border-2 text-left cursor-pointer transition-all ${
                        selTpl === t.id
                          ? 'border-[#006A4E] dark:border-[#18C37D] ring-2 ring-[#006A4E]/20'
                          : 'border-[#E0E7E2] dark:border-[#1D3B2E] hover:border-[#006A4E]/40'
                      }`}
                    >
                      <img
                        src={t.imageDataUrl || t.imageUrl}
                        alt={t.name}
                        className="w-full aspect-[4/5] object-cover bg-[#F2F5F2]"
                      />
                      <span className="block p-1.5 text-[10px] font-bold truncate">{t.name}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl bg-white dark:bg-[#0F241C] border border-[#E0E7E2] dark:border-[#1D3B2E] p-4 sm:p-5 space-y-3.5">
                <h4 className="font-extrabold text-sm">২. ছবি ও লেখা দিন</h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <label className="space-y-1 font-bold">
                    প্রোগ্রামের ছবি
                    <input
                      type="file"
                      accept="image/*"
                      onChange={async (e) => {
                        if (e.target.files?.[0]) setProgImg(await compressImage(e.target.files[0]));
                      }}
                      className={inputCls}
                    />
                  </label>
                  <label className="space-y-1 font-bold">
                    প্রার্থীর ছবি
                    <input
                      type="file"
                      accept="image/*"
                      onChange={async (e) => {
                        if (e.target.files?.[0]) setCandImg(await compressImage(e.target.files[0]));
                      }}
                      className={inputCls}
                    />
                  </label>
                  <label className="space-y-1 font-bold">
                    প্রতীকের ছবি
                    <input
                      type="file"
                      accept="image/*"
                      onChange={async (e) => {
                        if (e.target.files?.[0]) setSymImg(await compressImage(e.target.files[0], 600));
                      }}
                      className={inputCls}
                    />
                  </label>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={removeBg}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#E8F4EE] dark:bg-[#16372A] text-[#006A4E] dark:text-[#18C37D] text-xs font-bold px-3.5 py-2 min-h-[38px] cursor-pointer"
                  >
                    <Wand2 className="w-3.5 h-3.5" /> ব্যাকগ্রাউন্ড সরান
                  </button>
                  <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={bw}
                      onChange={(e) => setBw(e.target.checked)}
                      className="rounded accent-[#006A4E]"
                    />
                    সাদা-কালো ছবি
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {(['name', 'post', 'unionWard', 'appeal', 'date', 'freeText'] as const).map((k) => (
                    <input
                      key={k}
                      placeholder={FIELDS[k]}
                      value={texts[k]}
                      onChange={(e) => setTexts({ ...texts, [k]: e.target.value })}
                      className={inputCls}
                    />
                  ))}
                  <select value={font} onChange={(e) => setFont(e.target.value)} className={inputCls}>
                    {FONTS.map((f) => (
                      <option key={f}>{f}</option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  disabled={busy}
                  onClick={renderPoster}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#006A4E] hover:bg-[#00513B] text-white font-bold px-6 py-2.5 min-h-[44px] text-sm cursor-pointer disabled:opacity-60 transition-colors"
                >
                  <Sparkles className="w-4 h-4" />
                  {busy ? 'তৈরি হচ্ছে...' : 'পোস্টার তৈরি করুন'}
                </button>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="rounded-2xl bg-white dark:bg-[#0F241C] border border-[#E0E7E2] dark:border-[#1D3B2E] p-4 sm:p-5 space-y-4 lg:sticky lg:top-20">
                <h4 className="font-extrabold text-sm">প্রিভিউ ও ডাউনলোড</h4>
                <div className="aspect-[4/5] rounded-xl bg-[#F2F5F2] dark:bg-[#142F25] border border-[#E0E7E2] dark:border-[#1D3B2E] overflow-hidden flex items-center justify-center">
                  {posterUrl ? (
                    <img src={posterUrl} alt="তৈরি পোস্টার" className="w-full h-full object-contain" />
                  ) : (
                    <p className="text-xs text-[#51665A] dark:text-[#9CB5A8] text-center px-6">
                      তথ্য দিয়ে ‘পোস্টার তৈরি করুন’ বাটনে চাপ দিলে এখানে পোস্টারের পূর্ণ প্রিভিউ দেখা যাবে।
                    </p>
                  )}
                </div>
                {posterUrl && (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => shareOrDownload(posterUrl, 'poster.png')}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#006A4E] text-white text-xs font-bold px-3 py-2.5 min-h-[40px] cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" /> PNG
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const i = await loadImg(posterUrl);
                        const c = document.createElement('canvas');
                        c.width = i.width;
                        c.height = i.height;
                        c.getContext('2d')!.drawImage(i, 0, 0);
                        shareOrDownload(c.toDataURL('image/jpeg', 0.9), 'poster.jpg');
                      }}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#F2F5F2] dark:bg-[#142F25] border border-[#E0E7E2] dark:border-[#1D3B2E] text-xs font-bold px-3 py-2.5 min-h-[40px] cursor-pointer"
                    >
                      <Share2 className="w-3.5 h-3.5" /> JPG
                    </button>
                    {isCandidate && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={savePosterForWorkers}
                        className="col-span-2 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#D99400] hover:bg-[#B87D00] text-white text-xs font-bold px-4 py-2.5 min-h-[42px] cursor-pointer"
                      >
                        <Check className="w-4 h-4" /> কর্মীদের জন্য সেভ (ON)
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* PROGRAMME PHOTOS */}
        {tab === 'photos' && (
          <div className="space-y-5">
            {isCandidate && (
              <div className="rounded-2xl bg-white dark:bg-[#0F241C] border border-[#E0E7E2] dark:border-[#1D3B2E] p-4 sm:p-5 space-y-3">
                <h4 className="font-extrabold text-sm">নতুন প্রোগ্রামের ছবি আপলোড</h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    placeholder="জায়গার নাম"
                    value={photoMeta.place}
                    onChange={(e) => setPhotoMeta({ ...photoMeta, place: e.target.value })}
                    className={inputCls}
                  />
                  <input
                    type="date"
                    value={photoMeta.date}
                    onChange={(e) => setPhotoMeta({ ...photoMeta, date: e.target.value })}
                    className={inputCls}
                  />
                  <input
                    placeholder="সংক্ষিপ্ত ক্যাপশন"
                    value={photoMeta.caption}
                    onChange={(e) => setPhotoMeta({ ...photoMeta, caption: e.target.value })}
                    className={inputCls}
                  />
                </div>
                <label className="inline-flex items-center gap-2 rounded-xl bg-[#006A4E] text-white text-xs font-bold px-4 py-2.5 min-h-[42px] cursor-pointer">
                  <Camera className="w-4 h-4" /> ছবি বেছে আপলোড করুন
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      if (e.target.files?.[0]) uploadPhoto(e.target.files[0]);
                    }}
                    className="hidden"
                  />
                </label>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {visiblePhotos.map((p) => (
                <div
                  key={p.id}
                  className="rounded-2xl bg-white dark:bg-[#0F241C] border border-[#E0E7E2] dark:border-[#1D3B2E] overflow-hidden flex flex-col"
                >
                  <img
                    src={p.imageDataUrl}
                    alt={p.caption || 'প্রোগ্রামের ছবি'}
                    className="w-full aspect-[4/3] object-cover bg-[#F2F5F2] dark:bg-[#142F25]"
                  />
                  <div className="p-3.5 space-y-2.5 flex-1 flex flex-col justify-between">
                    <div>
                      <p className="font-bold text-sm">{p.caption || p.place || 'প্রোগ্রামের ছবি'}</p>
                      <p className="text-[11px] text-[#51665A] dark:text-[#9CB5A8] tabular-nums">
                        {[p.place, p.date, p.visible ? 'চালু' : 'বন্ধ'].filter(Boolean).join(' · ')}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => shareOrDownload(p.imageDataUrl, 'programme.jpg')}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#E8F4EE] dark:bg-[#16372A] text-[#006A4E] dark:text-[#18C37D] text-xs font-bold px-3 py-1.5 cursor-pointer"
                      >
                        <Share2 className="w-3.5 h-3.5" /> শেয়ার
                      </button>
                      {(isCandidate || isSuper) && (
                        <>
                          <button
                            type="button"
                            onClick={() => updateDoc(doc(db, 'programmePhotos', p.id), { visible: !p.visible })}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#E0E7E2] dark:border-[#1D3B2E] text-xs font-bold px-2.5 py-1.5 cursor-pointer"
                          >
                            {p.visible ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                            {p.visible ? 'OFF' : 'ON'}
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteDoc(doc(db, 'programmePhotos', p.id))}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#C62828]/10 text-[#C62828] dark:text-[#EF5350] text-xs font-bold px-2.5 py-1.5 cursor-pointer ml-auto"
                            aria-label="মুছুন"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              ))}
              {visiblePhotos.length === 0 && (
                <p className="col-span-full rounded-2xl bg-white dark:bg-[#0F241C] border border-[#E0E7E2] dark:border-[#1D3B2E] p-8 text-center text-sm text-[#51665A] dark:text-[#9CB5A8]">
                  এখনো কোনো প্রোগ্রামের ছবি নেই।
                </p>
              )}
            </div>
          </div>
        )}

        {/* GENERATED POSTERS */}
        {tab === 'myposters' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {visiblePosters.map((p) => (
              <div
                key={p.id}
                className="rounded-2xl bg-white dark:bg-[#0F241C] border border-[#E0E7E2] dark:border-[#1D3B2E] overflow-hidden"
              >
                <img
                  src={p.imageDataUrl}
                  alt="সংরক্ষিত পোস্টার"
                  className="w-full aspect-[4/5] object-cover bg-[#F2F5F2] dark:bg-[#142F25]"
                />
                <div className="p-3.5 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-[#51665A] dark:text-[#9CB5A8]">
                    {p.ownerName || 'প্রার্থী'} · {p.visible ? 'চালু' : 'বন্ধ'}
                  </span>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => shareOrDownload(p.imageDataUrl, 'poster.png')}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#006A4E] text-white text-xs font-bold px-3 py-1.5 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" /> শেয়ার
                    </button>
                    {isCandidate && (
                      <button
                        type="button"
                        onClick={() => updateDoc(doc(db, 'generatedPosters', p.id), { visible: !p.visible })}
                        className="rounded-lg border border-[#E0E7E2] dark:border-[#1D3B2E] text-xs font-bold px-2.5 py-1.5 cursor-pointer"
                      >
                        {p.visible ? 'OFF' : 'ON'}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
            {visiblePosters.length === 0 && (
              <p className="col-span-full rounded-2xl bg-white dark:bg-[#0F241C] border border-[#E0E7E2] dark:border-[#1D3B2E] p-8 text-center text-sm text-[#51665A] dark:text-[#9CB5A8]">
                এখনো কোনো শেয়ারযোগ্য পোস্টার নেই।
              </p>
            )}
          </div>
        )}

        {/* STUDIO VIDEOS */}
        {tab === 'videos' && (
          <div className="space-y-5">
            {isSuper && (
              <div className="rounded-2xl bg-white dark:bg-[#0F241C] border border-[#E0E7E2] dark:border-[#1D3B2E] p-4 sm:p-5 space-y-3">
                <h4 className="font-extrabold text-sm">নতুন ভিডিও যুক্ত করুন</h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    placeholder="ভিডিওর শিরোনাম"
                    value={videoForm.title}
                    onChange={(e) => setVideoForm({ ...videoForm, title: e.target.value })}
                    className={inputCls}
                  />
                  <input
                    placeholder="ভিডিও লিংক (YouTube / Drive / MP4)"
                    value={videoForm.url}
                    onChange={(e) => setVideoForm({ ...videoForm, url: e.target.value })}
                    className={inputCls}
                  />
                  <select
                    value={videoForm.candidateId}
                    onChange={(e) => setVideoForm({ ...videoForm, candidateId: e.target.value })}
                    className={inputCls}
                  >
                    <option value="all">সব প্রার্থীকে পাঠান</option>
                    {candidates.map((cd) => (
                      <option key={cd.id} value={cd.candidateId || cd.id}>
                        {cd.name || cd.email}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    if (!videoForm.title.trim() || !videoForm.url.trim()) {
                      setFeedback({ kind: 'err', text: 'শিরোনাম ও ভিডিও লিংক দিন।' });
                      return;
                    }
                    await addDoc(collection(db, 'videos'), {
                      title: videoForm.title.trim(),
                      url: videoForm.url.trim(),
                      candidateId: videoForm.candidateId,
                      visible: true,
                      createdBy: profile.email || '',
                      createdAt: new Date().toISOString(),
                    });
                    setVideoForm({ title: '', url: '', candidateId: 'all' });
                    setFeedback({ kind: 'ok', text: 'ভিডিও সেভ হয়েছে।' });
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#006A4E] text-white text-xs font-bold px-4 py-2.5 min-h-[40px] cursor-pointer"
                >
                  <Plus className="w-4 h-4" /> ভিডিও সেভ করুন
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {videos.map((v) => (
                <div
                  key={v.id}
                  className="rounded-2xl bg-white dark:bg-[#0F241C] border border-[#E0E7E2] dark:border-[#1D3B2E] p-4 flex flex-col justify-between gap-3"
                >
                  <div>
                    <p className="font-extrabold text-sm">{v.title}</p>
                    <p className="text-[11px] text-[#51665A] dark:text-[#9CB5A8]">
                      {v.candidateId === 'all' ? 'সব প্রার্থী' : 'নির্দিষ্ট প্রার্থী'} ·{' '}
                      {v.visible ? 'চালু' : 'বন্ধ'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href={v.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#E8F4EE] dark:bg-[#16372A] text-[#006A4E] dark:text-[#18C37D] text-xs font-bold px-3 py-1.5"
                    >
                      <ExternalLink className="w-3.5 h-3.5" /> ভিডিও দেখুন
                    </a>
                    {(isSuper || isCandidate) && (
                      <button
                        type="button"
                        onClick={() => updateDoc(doc(db, 'videos', v.id), { visible: !v.visible })}
                        className="rounded-xl border border-[#E0E7E2] dark:border-[#1D3B2E] text-xs font-bold px-3 py-1.5 cursor-pointer"
                      >
                        {v.visible ? 'OFF করুন' : 'ON করুন'}
                      </button>
                    )}
                    {isCandidate && (
                      <button
                        type="button"
                        onClick={async () => {
                          await submitPosterOrder({
                            candidateId,
                            candidateName: profile.name,
                            quantity: '1',
                            sizeType: 'ভিডিও অর্ডার',
                            notes: v.title,
                            contactPhone: profile.phone || '01751430136',
                          });
                          setFeedback({ kind: 'ok', text: 'ভিডিও অর্ডার পাঠানো হয়েছে।' });
                        }}
                        className="rounded-xl bg-[#006A4E] text-white text-xs font-bold px-3 py-1.5 cursor-pointer"
                      >
                        অর্ডার করুন
                      </button>
                    )}
                  </div>
                </div>
              ))}
              {videos.length === 0 && (
                <p className="col-span-full rounded-2xl bg-white dark:bg-[#0F241C] border border-[#E0E7E2] dark:border-[#1D3B2E] p-8 text-center text-sm text-[#51665A] dark:text-[#9CB5A8]">
                  এখনো কোনো ভিডিও যুক্ত করা হয়নি।
                </p>
              )}
            </div>
          </div>
        )}

        {/* ORDERS */}
        {tab === 'orders' && (isSuper || isCandidate) && (
          <div className="space-y-5">
            {isCandidate && (
              <div className="rounded-2xl bg-white dark:bg-[#0F241C] border border-[#E0E7E2] dark:border-[#1D3B2E] p-4 sm:p-5 space-y-3">
                <h4 className="font-extrabold text-sm">নতুন পোস্টার / ডিজাইন অর্ডার</h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <select
                    value={orderForm.sizeType}
                    onChange={(e) => setOrderForm({ ...orderForm, sizeType: e.target.value })}
                    className={inputCls}
                  >
                    <option>পোস্টার (১০৮০×১৩৫০)</option>
                    <option>ব্যানার</option>
                    <option>লিফলেট</option>
                    <option>ফেস্টুন</option>
                  </select>
                  <input
                    placeholder="পরিমাণ (যেমন: ১০০)"
                    value={orderForm.quantity}
                    onChange={(e) => setOrderForm({ ...orderForm, quantity: e.target.value })}
                    className={`${inputCls} tabular-nums`}
                  />
                  <input
                    placeholder="বিবরণ / নোট"
                    value={orderForm.notes}
                    onChange={(e) => setOrderForm({ ...orderForm, notes: e.target.value })}
                    className={inputCls}
                  />
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await submitPosterOrder({
                        candidateId,
                        candidateName: profile.name,
                        quantity: orderForm.quantity || '1',
                        sizeType: orderForm.sizeType,
                        notes: orderForm.notes,
                        contactPhone: profile.phone || '01751430136',
                      });
                      setOrderForm({ sizeType: 'পোস্টার (১০৮০×১৩৫০)', quantity: '100', notes: '' });
                      setFeedback({ kind: 'ok', text: 'অর্ডার সফলভাবে পাঠানো হয়েছে।' });
                    } catch {
                      setFeedback({ kind: 'err', text: 'অর্ডার পাঠানো যায়নি।' });
                    }
                  }}
                  className="rounded-xl bg-[#006A4E] text-white text-xs font-bold px-5 py-2.5 min-h-[42px] cursor-pointer"
                >
                  অর্ডার পাঠান
                </button>
              </div>
            )}

            <div className="space-y-2.5">
              {orders.map((o) => (
                <div
                  key={o.id}
                  className="rounded-2xl bg-white dark:bg-[#0F241C] border border-[#E0E7E2] dark:border-[#1D3B2E] p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                >
                  <div>
                    <p className="font-extrabold text-sm">
                      {o.candidateName || 'প্রার্থী'} · {o.sizeType || o.type}
                    </p>
                    <p className="text-xs text-[#51665A] dark:text-[#9CB5A8] tabular-nums">
                      পরিমাণ: {toBengaliDigits(o.quantity || o.qty || 1)} · {o.notes || o.note || 'কোনো নোট নেই'}
                    </p>
                  </div>
                  <span className="text-xs font-bold text-[#006A4E] dark:text-[#18C37D] shrink-0">
                    {o.status === 'delivered'
                      ? 'ডেলিভারি সম্পন্ন'
                      : o.status === 'in_progress'
                        ? 'চলমান'
                        : o.status === 'cancelled'
                          ? 'বাতিল'
                          : 'অপেক্ষমাণ'}
                  </span>
                </div>
              ))}
              {orders.length === 0 && (
                <p className="rounded-2xl bg-white dark:bg-[#0F241C] border border-[#E0E7E2] dark:border-[#1D3B2E] p-8 text-center text-sm text-[#51665A] dark:text-[#9CB5A8]">
                  এখনো কোনো অর্ডার নেই।
                </p>
              )}
            </div>
          </div>
        )}

        {/* HELP */}
        {tab === 'help' && (
          <div className="rounded-2xl bg-white dark:bg-[#0F241C] border border-[#E0E7E2] dark:border-[#1D3B2E] p-5 sm:p-6 space-y-3">
            <h4 className="font-extrabold text-base">পোস্টার স্টুডিও ব্যবহারের নিয়ম</h4>
            <ol className="list-decimal list-inside text-sm text-[#51665A] dark:text-[#9CB5A8] space-y-2 leading-relaxed">
              <li>প্রথমে সুপার অ্যাডমিনের অনুমোদন নিশ্চিত করুন (অ্যাকাউন্ট, ডিভাইস এবং পোস্টার অনুমতি)।</li>
              <li>‘পোস্টার মেকার’ ট্যাব থেকে পছন্দের টেমপ্লেট বেছে প্রোগ্রাম, প্রার্থী ও প্রতীকের ছবি দিন।</li>
              <li>একরঙা ব্যাকগ্রাউন্ড হলে ‘ব্যাকগ্রাউন্ড সরান’ বাটনে চাপ দিন অথবা স্বচ্ছ PNG ব্যবহার করুন।</li>
              <li>তৈরি পোস্টার PNG/JPG হিসেবে ডাউনলোড করুন বা ‘কর্মীদের জন্য সেভ (ON)’ করুন।</li>
              <li>প্রোগ্রামের ছবি ON থাকলে আপনার মাঠ কর্মীরা সহজেই দেখতে ও শেয়ার করতে পারবে।</li>
            </ol>
          </div>
        )}
      </TabPanel>
    </div>
  );
}
