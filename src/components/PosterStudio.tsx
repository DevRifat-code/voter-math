import { useEffect, useRef, useState } from 'react';
import { addDoc, collection, deleteDoc, doc, onSnapshot, query, setDoc, updateDoc, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { isMasterAdminEmail } from '../utils/electionMath';
import type { UserProfile } from '../types/app';

type Box = { id: string; field: string; x: number; y: number; w: number; h: number; font: string; size: number; color: string; align: string };
type Row = Record<string, any> & { id: string };
const FONTS = ['Hind Siliguri', 'Baloo Da 2', 'Li Nahida Bornomala', 'Li Shohid Salam', 'sans-serif'];
const FIELDS: Record<string, string> = { name: 'নাম', symbol: 'প্রতীক ছবি', candidatePhoto: 'প্রার্থীর ছবি', programmePhoto: 'প্রোগ্রামের ছবি', post: 'পদ', unionWard: 'ইউনিয়ন/ওয়ার্ড', appeal: 'ভোটের আবেদন', date: 'তারিখ', freeText: 'মুক্ত লেখা' };
const BUILTINS: Row[] = [
  { id: 'builtin1', name: 'বিল্ট-ইন টেমপ্লেট ১', imageUrl: '/templates/poster-card-template-empty.png', assignedCandidateId: 'all', boxes: [] },
  { id: 'builtin2', name: 'বিল্ট-ইন টেমপ্লেট ২', imageUrl: '/templates/poster-card-template-style2.png', assignedCandidateId: 'all', boxes: [] },
  { id: 'builtin3', name: 'বিল্ট-ইন টেমপ্লেট ৩', imageUrl: '/templates/poster-card-template-style3.png', assignedCandidateId: 'all', boxes: [] },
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
const card: React.CSSProperties = { background: '#06281d', color: '#fff', border: '2px solid #d4af37', borderRadius: 16, padding: 16, margin: '12px auto', maxWidth: 980 };
const btn: React.CSSProperties = { background: '#d4af37', color: '#06281d', border: 0, borderRadius: 10, padding: '10px 14px', fontWeight: 700, margin: '4px 6px 4px 0', minHeight: 44 };
const inp: React.CSSProperties = { display: 'block', width: '100%', padding: 10, borderRadius: 8, margin: '6px 0', boxSizing: 'border-box' };
function compress(file: File, max = 1080): Promise<string> {
  return new Promise((res, rej) => { const img = new Image(); img.onload = () => { const s = Math.min(1, max / Math.max(img.width, img.height)); const c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s); c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height); res(c.toDataURL(file.type === 'image/png' ? 'image/png' : 'image/jpeg', 0.82)); }; img.onerror = rej; img.src = URL.createObjectURL(file); });
}
function loadImg(src: string): Promise<HTMLImageElement> { return new Promise((res, rej) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => res(i); i.onerror = rej; i.src = src; }); }
async function shareOrDownload(dataUrl: string, name: string) {
  try { const blob = await (await fetch(dataUrl)).blob(); const f = new File([blob], name, { type: blob.type }); if ((navigator as any).canShare?.({ files: [f] })) { await (navigator as any).share({ files: [f], title: name }); return; } } catch { /* download */ }
  const a = document.createElement('a'); a.href = dataUrl; a.download = name; a.click();
}

export function PosterStudio({ profile }: { profile: UserProfile }) {
  const isSuper = isMasterAdminEmail(profile.email) || profile.role === 'super_admin';
  const isCandidate = profile.role === 'admin';
  const isWorker = profile.role === 'worker';
  const [tab, setTab] = useState(isWorker ? 'photos' : 'maker');
  const [permitted, setPermitted] = useState(isSuper);
  const [templates, setTemplates] = useState<Row[]>(BUILTINS);
  const [photos, setPhotos] = useState<Row[]>([]);
  const [posters, setPosters] = useState<Row[]>([]);
  const [candidates, setCandidates] = useState<Row[]>([]);
  const [perms, setPerms] = useState<Record<string, boolean>>({});
  const [counts, setCounts] = useState({ reg: 0, dev: 0 });
  const [msg, setMsg] = useState('');
  const [tplName, setTplName] = useState(''); const [assign, setAssign] = useState('all'); const [tplImg, setTplImg] = useState('');
  const [editTpl, setEditTpl] = useState<Row | null>(null); const [boxes, setBoxes] = useState<Box[]>(defaultBoxes()); const [selBox, setSelBox] = useState('');
  const drag = useRef<any>(null);
  const [photoMeta, setPhotoMeta] = useState({ place: '', date: '', caption: '' });
  const [selTpl, setSelTpl] = useState('builtin1'); const [progImg, setProgImg] = useState(''); const [candImg, setCandImg] = useState(profile.photoUrl || ''); const [symImg, setSymImg] = useState('');
  const [texts, setTexts] = useState({ name: profile.displayName || '', post: profile.post || 'সাধারণ সদস্য প্রার্থী', unionWard: `${profile.union || ''} ${profile.ward ? 'ওয়ার্ড ' + profile.ward : ''}`.trim(), appeal: 'আপনার মূল্যবান ভোট দিন', date: '', freeText: '' });
  const [font, setFont] = useState(FONTS[0]); const [bw, setBw] = useState(false); const [posterUrl, setPosterUrl] = useState('');
  useEffect(() => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;600;700&family=Baloo+Da+2:wght@600;800&display=swap'; document.head.appendChild(l); }, []);
  useEffect(() => {
    if (isSuper) { setPermitted(true); } else if (isCandidate) return onSnapshot(doc(db, 'posterPermissions', profile.candidateId || profile.uid), (s) => setPermitted(!!s.data()?.posterAccess), () => setPermitted(false));
  }, [isSuper, isCandidate, profile.candidateId]);
  useEffect(() => {
    if (!isSuper && !permitted && !isWorker) return;
    const unsubs: any[] = [];
    unsubs.push(onSnapshot(collection(db, 'posterTemplates'), (s) => setTemplates([...BUILTINS, ...s.docs.map((d) => ({ id: d.id, ...d.data() }))]), () => {}));
    const pq = isSuper ? collection(db, 'programmePhotos') : query(collection(db, 'programmePhotos'), where('candidateId', '==', profile.candidateId || '__none__'));
    unsubs.push(onSnapshot(pq as any, (s) => setPhotos(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => {}));
    const gq = isSuper ? collection(db, 'generatedPosters') : query(collection(db, 'generatedPosters'), where('candidateId', '==', profile.candidateId || '__none__'));
    unsubs.push(onSnapshot(gq as any, (s) => setPosters(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => {}));
    if (isSuper) {
      unsubs.push(onSnapshot(query(collection(db, 'users'), where('role', '==', 'admin')), (s) => setCandidates(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => {}));
      unsubs.push(onSnapshot(collection(db, 'posterPermissions'), (s) => { const m: any = {}; s.docs.forEach((d) => m[d.id] = !!d.data().posterAccess); setPerms(m); }, () => {}));
      unsubs.push(onSnapshot(query(collection(db, 'registrationRequests'), where('status', '==', 'pending')), (s) => setCounts((c) => ({ ...c, reg: s.size })), () => {}));
      unsubs.push(onSnapshot(query(collection(db, 'deviceSessions'), where('status', '==', 'pending')), (s) => setCounts((c) => ({ ...c, dev: s.size })), () => {}));
    }
    return () => unsubs.forEach((u) => u());
  }, [isSuper, permitted, isWorker, profile.candidateId]);
  if (isCandidate && !permitted) return null;
  if (!isSuper && !isCandidate && !isWorker) return null;
  const myTemplates = templates.filter((t) => isSuper || t.assignedCandidateId === 'all' || t.assignedCandidateId === profile.candidateId);
  const visiblePhotos = isWorker ? photos.filter((p) => p.visible) : photos;
  const visiblePosters = isWorker ? posters.filter((p) => p.visible) : posters;
  async function uploadTemplate() { if (!tplImg) return setMsg('আগে টেমপ্লেট ছবি বেছে নিন'); await addDoc(collection(db, 'posterTemplates'), { name: tplName || 'টেমপ্লেট', imageDataUrl: tplImg, assignedCandidateId: assign, boxes, createdBy: profile.email, createdAt: new Date().toISOString() }); setMsg('টেমপ্লেট সেভ হয়েছে ✅'); }
  async function saveBoxes() { if (!editTpl) return setMsg('আগে টেমপ্লেট বেছে নিন'); if (String(editTpl.id).startsWith('builtin')) { const ref = await addDoc(collection(db, 'posterTemplates'), { name: editTpl.name + ' (কাস্টম)', imageUrl: editTpl.imageUrl, assignedCandidateId: 'all', boxes, createdBy: profile.email, createdAt: new Date().toISOString() }); setEditTpl({ ...editTpl, id: ref.id }); setMsg('বিল্ট-ইন টেমপ্লেট কপি করে বক্স সেভ হয়েছে ✅'); return; } await updateDoc(doc(db, 'posterTemplates', editTpl.id), { boxes }); setMsg('বক্স লেআউট সেভ হয়েছে ✅'); }
  async function uploadPhoto(file: File) { const data = await compress(file); await addDoc(collection(db, 'programmePhotos'), { candidateId: profile.candidateId || profile.uid, ownerUid: profile.uid, ownerName: profile.displayName, imageDataUrl: data, ...photoMeta, visible: true, createdAt: new Date().toISOString() }); setMsg('প্রোগ্রামের ছবি আপলোড হয়েছে ✅'); }
  async function removeBg() { if (!candImg) return setMsg('আগে প্রার্থীর ছবি বেছে নিন'); const img = await loadImg(candImg); const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const x = c.getContext('2d')!; x.drawImage(img, 0, 0); const d = x.getImageData(0, 0, c.width, c.height); const r0 = d.data[0], g0 = d.data[1], b0 = d.data[2]; for (let i = 0; i < d.data.length; i += 4) { const dist = Math.abs(d.data[i] - r0) + Math.abs(d.data[i + 1] - g0) + Math.abs(d.data[i + 2] - b0); if (dist < 90) d.data[i + 3] = 0; else if (dist < 150) d.data[i + 3] = Math.round(255 * (dist - 90) / 60); } x.putImageData(d, 0, 0); setCandImg(c.toDataURL('image/png')); setMsg('ব্যাকগ্রাউন্ড সরানো হয়েছে ✅ (সাদা/একরঙা ব্যাকগ্রাউন্ডে সবচেয়ে ভালো; জটিল ছবিতে স্বচ্ছ PNG ব্যবহার করুন)'); } async function renderPoster() {
    const W = 1080, H = 1350; const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d')!;
    const tpl = myTemplates.find((t) => t.id === selTpl) || BUILTINS[0]; const bx: Box[] = (tpl.boxes && tpl.boxes.length ? tpl.boxes : defaultBoxes());
    const grad = x.createLinearGradient(0, 0, W, H); grad.addColorStop(0, '#065f46'); grad.addColorStop(1, '#7f1d1d'); x.fillStyle = grad; x.fillRect(0, 0, W, H);
    const drawCover = async (src: string, b: Box) => { if (!src) return; const i = await loadImg(src); const dx = b.x * W, dy = b.y * H, dw = b.w * W, dh = b.h * H; const s = Math.max(dw / i.width, dh / i.height); x.save(); x.beginPath(); x.rect(dx, dy, dw, dh); x.clip(); if (bw) x.filter = 'grayscale(1)'; x.drawImage(i, dx + (dw - i.width * s) / 2, dy + (dh - i.height * s) / 2, i.width * s, i.height * s); x.restore(); x.filter = 'none'; };
    const progBox = bx.find((b) => b.field === 'programmePhoto'); if (progBox) await drawCover(progImg, progBox);
    const tplSrc = tpl.imageDataUrl || tpl.imageUrl; if (tplSrc) { try { const ti = await loadImg(tplSrc); x.drawImage(ti, 0, 0, W, H); } catch { /* builtin may be frame */ } }
    for (const b of bx) {
      if (b.field === 'candidatePhoto') await drawCover(candImg, b);
      else if (b.field === 'symbol') await drawCover(symImg, b);
      else if (b.field !== 'programmePhoto') {
        const text = (texts as any)[b.field] || ''; if (!text) continue;
        let size = b.size || 40; x.fillStyle = b.color || '#fff'; x.textAlign = (b.align as any) || 'center'; x.textBaseline = 'middle';
        const maxW = b.w * W - 16; do { x.font = `700 ${size}px "${b.font || font}", sans-serif`; size -= 2; } while (x.measureText(text).width > maxW && size > 12);
        const tx = b.align === 'left' ? b.x * W + 8 : b.align === 'right' ? (b.x + b.w) * W - 8 : (b.x + b.w / 2) * W;
        x.fillText(text, tx, (b.y + b.h / 2) * H, maxW);
      }
    }
    x.fillStyle = 'rgba(255,255,255,0.9)'; x.font = `600 28px "${font}", sans-serif`; x.textAlign = 'center'; x.fillText('ভোটের মাঠ', W / 2, H - 18);
    const url = c.toDataURL('image/png'); setPosterUrl(url); setMsg('পোস্টার তৈরি ✅');
  }
  async function savePoster() { if (!posterUrl) return; const img = await loadImg(posterUrl); let w = 720, q = 0.72, small = ''; do { const c = document.createElement('canvas'); c.width = w; c.height = Math.round(w * 1.25); c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height); small = c.toDataURL('image/jpeg', q); w -= 120; q -= 0.1; } while (small.length > 650000 && w > 300); await addDoc(collection(db, 'generatedPosters'), { candidateId: profile.candidateId || profile.uid, ownerUid: profile.uid, ownerName: profile.displayName, imageDataUrl: small, visible: true, createdAt: new Date().toISOString() }); setMsg('পোস্টার সেভ হয়েছে, কর্মীরা দেখতে পাবে ✅'); }
  const menu: [string, string, number?][] = isSuper ? [['dash', 'ড্যাশবোর্ড'], ['reg', 'নিবন্ধনের অনুরোধ', counts.reg], ['cand', 'প্রার্থী তালিকা'], ['dev', 'ডিভাইস অনুমোদন', counts.dev], ['templates', 'টেমপ্লেট'], ['maker', 'পোস্টার বানানো'], ['photos', 'প্রোগ্রামের ছবি'], ['orders', 'অর্ডার'], ['pay', 'পেমেন্ট'], ['perm', 'পোস্টার অনুমতি'], ['settings', 'সেটিংস']] : isCandidate ? [['dash', 'ড্যাশবোর্ড'], ['maker', 'পোস্টার বানানো'], ['photos', 'প্রোগ্রামের ছবি'], ['myposters', 'আমার পোস্টার'], ['orders', 'অর্ডার'], ['help', 'সাহায্য'], ['settings', 'সেটিংস']] : [['photos', 'প্রোগ্রামের ছবি'], ['myposters', 'পোস্টার']];
  const sel = boxes.find((b) => b.id === selBox);
  return (
    <section style={card}>
      <h2>{isSuper ? 'সুপার অ্যাডমিন প্যানেল' : isCandidate ? 'প্রার্থী অ্যাডমিন প্যানেল' : 'কর্মী প্যানেল'} — টেমপ্লেট ও পোস্টার</h2>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
        {menu.map(([k, label, n]) => <button key={k} style={{ ...btn, background: tab === k ? '#fff' : '#d4af37' }} onClick={() => setTab(['templates', 'maker', 'photos', 'perm', 'myposters', 'help'].includes(k) ? k : 'dash')}>{label}{n ? ` (${n})` : ''}</button>)}
      </div>
      {msg && <p>{msg}</p>}
      {tab === 'dash' && <p>উপরের মেনু থেকে টেমপ্লেট, পোস্টার বানানো, প্রোগ্রামের ছবি{isSuper ? ', পোস্টার অনুমতি' : ''} বেছে নিন। নিবন্ধন/ডিভাইস/অর্ডার/পেমেন্ট নিচের মূল প্যানেলে আছে।</p>}
      {isSuper && tab === 'perm' && <div><h3>পোস্টার অনুমতি (প্রার্থী অনুযায়ী)</h3>{candidates.map((cd) => { const cid = cd.candidateId || cd.id; return <div key={cd.id} style={{ padding: 10, background: 'rgba(255,255,255,.06)', borderRadius: 10, marginBottom: 8 }}><strong>{cd.displayName}</strong> · {cd.email} · {cd.post || ''}<br /><button style={btn} onClick={async () => { await setDoc(doc(db, 'posterPermissions', cid), { candidateId: cid, posterAccess: !perms[cid], updatedBy: profile.email, updatedAt: new Date().toISOString() }); }}>{perms[cid] ? 'অনুমতি বন্ধ করুন (ON)' : 'অনুমতি দিন (OFF)'}</button></div>; })}</div>}
      {isSuper && tab === 'templates' && <div>
        <h3>টেমপ্লেট আপলোড (স্বচ্ছ PNG ফ্রেম, 1080×1350)</h3>
        <input style={inp} placeholder='টেমপ্লেটের নাম' value={tplName} onChange={(e) => setTplName(e.target.value)} />
        <select style={inp} value={assign} onChange={(e) => setAssign(e.target.value)}><option value='all'>সব প্রার্থী</option>{candidates.map((cd) => <option key={cd.id} value={cd.candidateId || cd.id}>{cd.displayName}</option>)}</select>
        <input style={inp} type='file' accept='image/png,image/jpeg' onChange={async (e) => e.target.files?.[0] && setTplImg(await compress(e.target.files[0], 1350))} />
        <button style={btn} onClick={uploadTemplate}>টেমপ্লেট সেভ করুন</button>
        <h3>প্লেসহোল্ডার বক্স বসান (টেনে সরান, কোণা টেনে বড়/ছোট করুন)</h3>
        <select style={inp} value={editTpl?.id || ''} onChange={(e) => { const t = templates.find((y) => y.id === e.target.value); setEditTpl(t || null); setBoxes(t?.boxes?.length ? t.boxes : defaultBoxes()); }}><option value=''>টেমপ্লেট বেছে নিন</option>{templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
        <div style={{ position: 'relative', width: '100%', maxWidth: 420, aspectRatio: '1080/1350', background: '#111', margin: 'auto', touchAction: 'none' }} onPointerMove={(e) => { if (!drag.current) return; const r = (e.currentTarget as HTMLDivElement).getBoundingClientRect(); const dx = (e.clientX - drag.current.cx) / r.width, dy = (e.clientY - drag.current.cy) / r.height; setBoxes((bs) => bs.map((b) => b.id !== drag.current.id ? b : drag.current.mode === 'move' ? { ...b, x: Math.max(0, Math.min(1 - b.w, drag.current.x + dx)), y: Math.max(0, Math.min(1 - b.h, drag.current.y + dy)) } : { ...b, w: Math.max(0.05, drag.current.w + dx), h: Math.max(0.03, drag.current.h + dy) })); }} onPointerUp={() => drag.current = null}>
          {(editTpl?.imageDataUrl || editTpl?.imageUrl) && <img src={editTpl.imageDataUrl || editTpl.imageUrl} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />}
          {boxes.map((b) => <div key={b.id} onPointerDown={(e) => { setSelBox(b.id); drag.current = { id: b.id, mode: 'move', cx: e.clientX, cy: e.clientY, x: b.x, y: b.y, w: b.w, h: b.h }; }} style={{ position: 'absolute', left: `${b.x * 100}%`, top: `${b.y * 100}%`, width: `${b.w * 100}%`, height: `${b.h * 100}%`, border: `2px solid ${selBox === b.id ? '#ffd54f' : '#22c55e'}`, background: 'rgba(34,197,94,.18)', fontSize: 12, overflow: 'hidden' }}>{FIELDS[b.field]}<span onPointerDown={(e) => { e.stopPropagation(); setSelBox(b.id); drag.current = { id: b.id, mode: 'resize', cx: e.clientX, cy: e.clientY, x: b.x, y: b.y, w: b.w, h: b.h }; }} style={{ position: 'absolute', right: 0, bottom: 0, width: 22, height: 22, background: '#ffd54f' }} /></div>)}
        </div>
        <div>{Object.keys(FIELDS).map((f) => <button key={f} style={btn} onClick={() => setBoxes([...boxes, { id: 'b' + Date.now(), field: f, x: 0.1, y: 0.1, w: 0.4, h: 0.08, font: FONTS[0], size: 44, color: '#ffffff', align: 'center' }])}>+ {FIELDS[f]}</button>)}</div>
        {sel && <div><select style={inp} value={sel.field} onChange={(e) => setBoxes(boxes.map((b) => b.id === sel.id ? { ...b, field: e.target.value } : b))}>{Object.entries(FIELDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select><select style={inp} value={sel.font} onChange={(e) => setBoxes(boxes.map((b) => b.id === sel.id ? { ...b, font: e.target.value } : b))}>{FONTS.map((f) => <option key={f}>{f}</option>)}</select><input style={inp} type='number' value={sel.size} onChange={(e) => setBoxes(boxes.map((b) => b.id === sel.id ? { ...b, size: +e.target.value } : b))} /><input style={inp} type='color' value={sel.color} onChange={(e) => setBoxes(boxes.map((b) => b.id === sel.id ? { ...b, color: e.target.value } : b))} /><select style={inp} value={sel.align} onChange={(e) => setBoxes(boxes.map((b) => b.id === sel.id ? { ...b, align: e.target.value } : b))}><option value='center'>মাঝে</option><option value='left'>বামে</option><option value='right'>ডানে</option></select><button style={btn} onClick={() => setBoxes(boxes.filter((b) => b.id !== sel.id))}>বক্স মুছুন</button></div>}
        <button style={btn} onClick={saveBoxes}>বক্স লেআউট সেভ করুন</button>
      </div>}
      {tab === 'maker' && (isSuper || isCandidate) && <div>
        <h3>পোস্টার বানানো</h3>
        <select style={inp} value={selTpl} onChange={(e) => setSelTpl(e.target.value)}>{myTemplates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
        <label>প্রোগ্রামের ছবি<input style={inp} type='file' accept='image/*' onChange={async (e) => e.target.files?.[0] && setProgImg(await compress(e.target.files[0]))} /></label>
        <label>প্রার্থীর ছবি<input style={inp} type='file' accept='image/*' onChange={async (e) => e.target.files?.[0] && setCandImg(await compress(e.target.files[0]))} /></label>
        <button style={btn} onClick={removeBg}>ব্যাকগ্রাউন্ড সরান</button><p style={{fontSize:13,opacity:.85}}>সাদা/একরঙা ব্যাকগ্রাউন্ডের ছবিতে ভালো কাজ করে। জটিল ব্যাকগ্রাউন্ড হলে স্বচ্ছ (transparent) PNG ছবি আপলোড করুন।</p><label>প্রতীকের ছবি<input style={inp} type='file' accept='image/*' onChange={async (e) => e.target.files?.[0] && setSymImg(await compress(e.target.files[0], 600))} /></label>
        {(['name', 'post', 'unionWard', 'appeal', 'date', 'freeText'] as const).map((k) => <input key={k} style={inp} placeholder={FIELDS[k]} value={(texts as any)[k]} onChange={(e) => setTexts({ ...texts, [k]: e.target.value })} />)}
        <select style={inp} value={font} onChange={(e) => setFont(e.target.value)}>{FONTS.map((f) => <option key={f}>{f}</option>)}</select>
        <label><input type='checkbox' checked={bw} onChange={(e) => setBw(e.target.checked)} /> সাদা-কালো ছবি</label><br />
        <button style={btn} onClick={renderPoster}>পোস্টার তৈরি করুন</button>
        {posterUrl && <div><img src={posterUrl} style={{ width: '100%', maxWidth: 420, display: 'block', margin: 'auto' }} /><button style={btn} onClick={() => shareOrDownload(posterUrl, 'poster.png')}>PNG ডাউনলোড/শেয়ার</button><button style={btn} onClick={async () => { const i = await loadImg(posterUrl); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; c.getContext('2d')!.drawImage(i, 0, 0); shareOrDownload(c.toDataURL('image/jpeg', 0.9), 'poster.jpg'); }}>JPG ডাউনলোড/শেয়ার</button>{isCandidate && <button style={btn} onClick={savePoster}>কর্মীদের জন্য সেভ (ON)</button>}</div>}
      </div>}
      {tab === 'photos' && <div>
        <h3>প্রোগ্রামের ছবি</h3>
        {isCandidate && <div><input style={inp} placeholder='জায়গা' value={photoMeta.place} onChange={(e) => setPhotoMeta({ ...photoMeta, place: e.target.value })} /><input style={inp} type='date' value={photoMeta.date} onChange={(e) => setPhotoMeta({ ...photoMeta, date: e.target.value })} /><input style={inp} placeholder='ক্যাপশন' value={photoMeta.caption} onChange={(e) => setPhotoMeta({ ...photoMeta, caption: e.target.value })} /><input style={inp} type='file' accept='image/*' onChange={(e) => e.target.files?.[0] && uploadPhoto(e.target.files[0])} /></div>}
        {visiblePhotos.map((p) => <div key={p.id} style={{ marginBottom: 12 }}><img src={p.imageDataUrl} style={{ width: '100%', borderRadius: 12 }} /><p>{p.ownerName} · {p.place} · {p.date} · {p.caption} · {p.visible ? 'ON' : 'OFF'}</p><button style={btn} onClick={() => shareOrDownload(p.imageDataUrl, 'programme.jpg')}>ডাউনলোড/শেয়ার</button>{(isCandidate || isSuper) && <button style={btn} onClick={() => updateDoc(doc(db, 'programmePhotos', p.id), { visible: !p.visible })}>{p.visible ? 'OFF করুন' : 'ON করুন'}</button>}{(isCandidate || isSuper) && <button style={btn} onClick={() => deleteDoc(doc(db, 'programmePhotos', p.id))}>মুছুন</button>}</div>)}
      </div>}
      {tab === 'help' && <div><h3>সাহায্য — কীভাবে ব্যবহার করবেন</h3><ol style={{lineHeight:1.9}}><li>প্রথমে সুপার অ্যাডমিনের অনুমোদন লাগবে: নিবন্ধন অনুমোদন + ডিভাইস অনুমোদন + পোস্টার অনুমতি।</li><li>পোস্টার বানানো: টেমপ্লেট বেছে নিন, প্রোগ্রামের ছবি, নিজের ছবি ও প্রতীকের ছবি দিন।</li><li>নিজের ছবির ব্যাকগ্রাউন্ড সাদা/একরঙা হলে ‘ব্যাকগ্রাউন্ড সরান’ চাপুন; না হলে স্বচ্ছ PNG দিন।</li><li>নাম, পদ, ইউনিয়ন/ওয়ার্ড ঠিক আছে কিনা দেখে ‘পোস্টার তৈরি করুন’ চাপুন।</li><li>PNG/JPG ডাউনলোড করে Facebook/WhatsApp-এ শেয়ার করুন, অথবা কর্মীদের জন্য সেভ (ON) করুন।</li><li>প্রোগ্রামের ছবি: জায়গা, তারিখ, ক্যাপশন দিয়ে আপলোড করুন; ON থাকলে আপনার কর্মীরা দেখতে ও শেয়ার করতে পারবে, OFF থাকলে কেউ দেখবে না।</li><li>নতুন ডিভাইসে লগইন করলে আবার ডিভাইস অনুমোদন লাগবে। সমস্যা হলে সুপার অ্যাডমিনের সঙ্গে যোগাযোগ করুন।</li></ol></div>} {tab === 'myposters' && <div><h3>{isWorker ? 'পোস্টার' : 'আমার পোস্টার'}</h3>{visiblePosters.map((p) => <div key={p.id} style={{ marginBottom: 12 }}><img src={p.imageDataUrl} style={{ width: '100%', maxWidth: 420, display: 'block', margin: 'auto' }} /><p>{p.ownerName} · {p.visible ? 'ON' : 'OFF'}</p><button style={btn} onClick={() => shareOrDownload(p.imageDataUrl, 'poster.png')}>ডাউনলোড/শেয়ার</button>{isCandidate && <button style={btn} onClick={() => updateDoc(doc(db, 'generatedPosters', p.id), { visible: !p.visible })}>{p.visible ? 'OFF করুন' : 'ON করুন'}</button>}</div>)}</div>}
    </section>
  );
}
