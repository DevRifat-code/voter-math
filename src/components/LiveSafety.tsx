import { useEffect, useRef, useState } from 'react';
import { addDoc, collection, doc, onSnapshot, query, setDoc, updateDoc, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { isMasterAdminEmail } from '../utils/electionMath';
import type { UserProfile } from '../types/app';
type Row = Record<string, any> & { id: string };
const card: React.CSSProperties = { background: '#3b0a0a', color: '#fff', border: '2px solid #ef4444', borderRadius: 16, padding: 16, margin: '12px auto', maxWidth: 980 };
const btn: React.CSSProperties = { background: '#dc2626', color: '#fff', border: 0, borderRadius: 10, padding: '12px 16px', fontWeight: 800, margin: '4px 6px 4px 0', minHeight: 48 };
const inp: React.CSSProperties = { display: 'block', width: '100%', padding: 10, borderRadius: 8, margin: '6px 0', boxSizing: 'border-box' };

export function LiveSafety({ profile }: { profile: UserProfile }) {
  const isSuper = isMasterAdminEmail(profile.email) || profile.role === 'super_admin';
  const isCandidate = profile.role === 'admin';
  const [open, setOpen] = useState(true);
  const [sharing, setSharing] = useState(false); const [duty, setDuty] = useState(false); const wakeRef = useRef<any>(null);
  const [locations, setLocations] = useState<Row[]>([]);
  const [incidents, setIncidents] = useState<Row[]>([]);
  const [centre, setCentre] = useState(''); const [note, setNote] = useState(''); const [msg, setMsg] = useState('');
  const watchId = useRef<number | null>(null); const streamRef = useRef<MediaStream | null>(null); const videoRef = useRef<HTMLVideoElement | null>(null); const snapTimer = useRef<any>(null); const incidentId = useRef<string>('');
  useEffect(() => {
    if (!isSuper && !isCandidate) return;
    const lq = isSuper ? collection(db, 'liveLocations') : query(collection(db, 'liveLocations'), where('candidateId', '==', profile.candidateId || '__none__'));
    const iq = isSuper ? collection(db, 'incidents') : query(collection(db, 'incidents'), where('candidateId', '==', profile.candidateId || '__none__'));
    const u1 = onSnapshot(lq as any, (s) => setLocations(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => {});
    const u2 = onSnapshot(iq as any, (s) => setIncidents(s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a: any, b: any) => String(b.createdAt).localeCompare(String(a.createdAt)))), () => {});
    return () => { u1(); u2(); };
  }, [isSuper, isCandidate, profile.candidateId]);
  function toggleLocation() {
    if (sharing) { if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current); watchId.current = null; setSharing(false); setDoc(doc(db, 'liveLocations', profile.uid), { uid: profile.uid, candidateId: profile.candidateId || profile.uid, name: profile.name || profile.email || 'User', sharing: false, updatedAt: new Date().toISOString() }, { merge: true }).catch((e: any) => setMsg('লাইভ আপডেট পাঠানো যায়নি: ' + (e?.code || e?.message || e))); return; }
    if (!navigator.geolocation) return setMsg('এই ব্রাউজারে লোকেশন নেই');
    watchId.current = navigator.geolocation.watchPosition((p) => { setDoc(doc(db, 'liveLocations', profile.uid), { uid: profile.uid, name: profile.displayName, email: profile.email, mobile: profile.mobile || '', role: profile.role, candidateId: profile.candidateId || profile.uid, lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy, sharing: true, updatedAt: new Date().toISOString() }, { merge: true }).catch((e: any) => setMsg('লাইভ আপডেট পাঠানো যায়নি: ' + (e?.code || e?.message || e))); }, () => setMsg('লোকেশন অনুমতি দেওয়া হয়নি'), { enableHighAccuracy: true });
    setSharing(true); setMsg('লাইভ লোকেশন শেয়ার চালু (সাইট খোলা থাকলেই)');
  }
  async function toggleDuty() { if (duty) { setDuty(false); stopEmergency(); if (sharing) toggleLocation(); try { await wakeRef.current?.release(); } catch {} wakeRef.current = null; setDoc(doc(db, 'liveLocations', profile.uid), { uid: profile.uid, candidateId: profile.candidateId || profile.uid, name: profile.displayName || profile.name || profile.email || 'User', duty: false, sharing: false, updatedAt: new Date().toISOString() }, { merge: true }).catch((e: any) => setMsg('লাইভ আপডেট পাঠানো যায়নি: ' + (e?.code || e?.message || e))); setMsg('ডিউটি মোড বন্ধ'); return; } try { wakeRef.current = await (navigator as any).wakeLock?.request('screen'); } catch {} if (!sharing) toggleLocation(); setDuty(true); setMsg('🟢 ডিউটি মোড ON — লাইভ লোকেশন + ক্যামেরা শেয়ার হচ্ছে'); try { const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false }); streamRef.current = stream; if (videoRef.current) { videoRef.current.srcObject = stream; await videoRef.current.play(); } const snap = async () => { const v = videoRef.current; if (!v) return; const c = document.createElement('canvas'); c.width = 640; c.height = 480; c.getContext('2d')!.drawImage(v, 0, 0, 640, 480); await setDoc(doc(db, 'liveLocations', profile.uid), { uid: profile.uid, name: profile.displayName || profile.name || profile.email || 'User', candidateId: profile.candidateId || profile.uid, duty: true, sharing: true, photoDataUrl: c.toDataURL('image/jpeg', 0.65), updatedAt: new Date().toISOString() }, { merge: true }).catch((e: any) => setMsg('লাইভ আপডেট পাঠানো যায়নি: ' + (e?.code || e?.message || e))); }; await snap(); setMsg('✅ ডিউটি ON — লাইভ স্ন্যাপশট পাঠানো হচ্ছে, সুপার অ্যাডমিন লাইভ লোকেশন (সবাই)-তে দেখতে পাবেন'); snapTimer.current = setInterval(snap, 3000); } catch { setMsg('ক্যামেরা অনুমতি দেওয়া হয়নি; ডিউটি লোকেশন চালু আছে'); } } async function emergency() {
    setMsg('জরুরি রিপোর্ট পাঠানো হচ্ছে…');
    const pos: any = await new Promise((res) => navigator.geolocation ? navigator.geolocation.getCurrentPosition(res, () => res(null), { enableHighAccuracy: true, timeout: 8000 }) : res(null));
    const ref = await addDoc(collection(db, 'incidents'), { reporterUid: profile.uid, reporterName: profile.displayName, reporterEmail: profile.email, mobile: profile.mobile || '', candidateId: profile.candidateId || profile.uid, centre, note, lat: pos?.coords?.latitude ?? null, lng: pos?.coords?.longitude ?? null, status: 'open', liveSnapshot: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
    incidentId.current = ref.id; setMsg('জরুরি রিপোর্ট পাঠানো হয়েছে 🚨 এখন ক্যামেরা অনুমতি দিন');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
      streamRef.current = stream; if (videoRef.current) { videoRef.current.srcObject = stream; await videoRef.current.play(); }
      const snap = async () => { const v = videoRef.current; if (!v || !incidentId.current) return; const c = document.createElement('canvas'); c.width = 640; c.height = 480; c.getContext('2d')!.drawImage(v, 0, 0, 640, 480); await updateDoc(doc(db, 'incidents', incidentId.current), { photoDataUrl: c.toDataURL('image/jpeg', 0.65), updatedAt: new Date().toISOString() }).catch((e: any) => setMsg('লাইভ আপডেট পাঠানো যায়নি: ' + (e?.code || e?.message || e))); };
      await snap(); setMsg('✅ ডিউটি ON — লাইভ স্ন্যাপশট পাঠানো হচ্ছে, সুপার অ্যাডমিন লাইভ লোকেশন (সবাই)-তে দেখতে পাবেন'); snapTimer.current = setInterval(snap, 3000);
    } catch { setMsg('ক্যামেরা অনুমতি দেওয়া হয়নি; লোকেশনসহ রিপোর্ট পাঠানো হয়েছে'); }
  }
  function stopEmergency() { if (snapTimer.current) clearInterval(snapTimer.current); streamRef.current?.getTracks().forEach((t) => t.stop()); streamRef.current = null; setMsg('লাইভ ক্যামেরা বন্ধ'); }
  function exportIncident(i: Row) {
    const text = `ভোটের মাঠ — জরুরি ঘটনা রিপোর্ট\nসময়: ${i.createdAt}\nরিপোর্টার: ${i.reporterName} (${i.reporterEmail}, ${i.mobile || ''})\nকেন্দ্র: ${i.centre || ''}\nবিবরণ: ${i.note || ''}\nলোকেশন: ${i.lat}, ${i.lng} https://maps.google.com/?q=${i.lat},${i.lng}\nহস্তান্তর: উপজেলা নির্বাচন কর্মকর্তা / UNO ও নিকটস্থ থানা`;
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'incident-report.txt'; a.click();
    if (i.photoDataUrl) { const b = document.createElement('a'); b.href = i.photoDataUrl; b.download = 'incident-photo.jpg'; b.click(); }
  }
  return <section style={card}>
    <button style={btn} onClick={() => setOpen(!open)}>📍 লাইভ লোকেশন ও 🚨 জরুরি {incidents.filter((i) => i.status === 'open').length ? `(${incidents.filter((i) => i.status === 'open').length})` : ''}</button>
    {open && <div>
      <p>গোপনীয়তা: লোকেশন/ক্যামেরা শুধু আপনার অনুমতি ও ট্যাপে চালু হয়, সাইট/PWA খোলা থাকলেই কাজ করে — ব্যাকগ্রাউন্ড ট্র্যাকিং হয় না। গোপন ব্যালট এলাকার ভিতরে ছবি/ভিডিও করবেন না। লাইভ ক্যামেরা = প্রতি ৩ সেকেন্ডে লাইভ ছবি (snapshot); পূর্ণ WebRTC লাইভ ভিডিও এই সংস্করণে নেই।</p>
      {msg && <p>{msg}</p>}
      <button style={{ ...btn, background: duty ? '#16a34a' : '#dc2626' }} onClick={toggleDuty}>{duty ? '🟢 ডিউটি মোড ON — বন্ধ করুন' : 'ডিউটি মোড চালু করুন'}</button><button style={btn} onClick={toggleLocation}>{sharing ? 'লাইভ লোকেশন বন্ধ করুন (ON)' : 'লাইভ লোকেশন চালু করুন (OFF)'}</button>
      <input style={inp} placeholder='ভোটকেন্দ্রের নাম' value={centre} onChange={(e) => setCentre(e.target.value)} />
      <input style={inp} placeholder='অনিয়মের বিবরণ' value={note} onChange={(e) => setNote(e.target.value)} />
      <button style={{ ...btn, fontSize: 18 }} onClick={emergency}>🚨 জরুরি — লোকেশন + ক্যামেরা পাঠান</button>
      <button style={btn} onClick={stopEmergency}>ক্যামেরা বন্ধ করুন</button>
      <video ref={videoRef} playsInline muted style={{ width: '100%', maxWidth: 420, display: 'block', borderRadius: 12 }} />
      {(isSuper || isCandidate) && <div><h3>লাইভ লোকেশন ({isSuper ? 'সবাই' : 'আমার কর্মীরা'})</h3>{locations.length === 0 && <p>এখনো কোনো লাইভ ক্যামেরা/লোকেশন আসেনি — কর্মীকে ডিউটি মোড চালু করে ক্যামেরা ও লোকেশন অনুমতি দিতে বলুন। স্ন্যাপশট প্রতি ৩ সেকেন্ডে এখানে আসবে।</p>}{locations.map((l) => <div key={l.id} style={{ marginBottom: 8 }}><strong>{l.name}</strong> · {l.duty ? '🟢 ডিউটি ON' : l.sharing ? 'ON' : 'OFF'}{l.photoDataUrl && <img src={l.photoDataUrl} style={{width:'100%',maxWidth:420,display:'block',borderRadius:10}} />} · শেষ আপডেট {l.updatedAt}<br /><a style={{ color: '#ffd54f' }} href={`https://maps.google.com/?q=${l.lat},${l.lng}`} target='_blank' rel='noreferrer'>মানচিত্রে দেখুন ({l.lat}, {l.lng})</a></div>)}
      <h3>জরুরি ঘটনা</h3>{incidents.map((i) => <div key={i.id} style={{ marginBottom: 12, background: 'rgba(255,255,255,.06)', padding: 10, borderRadius: 10 }}><strong>{i.reporterName}</strong> · {i.centre} · {i.createdAt}<br />{i.note}<br />{i.photoDataUrl && <img src={i.photoDataUrl} style={{ width: '100%', maxWidth: 420, borderRadius: 10 }} />}<br /><a style={{ color: '#ffd54f' }} href={`https://maps.google.com/?q=${i.lat},${i.lng}`} target='_blank' rel='noreferrer'>লোকেশন</a> <button style={btn} onClick={() => exportIncident(i)}>রিপোর্ট হস্তান্তর (ডাউনলোড)</button><button style={btn} onClick={() => updateDoc(doc(db, 'incidents', i.id), { status: i.status === 'open' ? 'closed' : 'open' })}>{i.status === 'open' ? 'বন্ধ করুন' : 'খুলুন'}</button></div>)}</div>}
    </div>}
  {duty && <div style={{position:'fixed',left:0,right:0,bottom:64,padding:12,zIndex:9998,background:'rgba(0,0,0,0.92)',color:'#9ca3af',display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',gap:16,textAlign:'center',padding:20}}><div style={{fontSize:22}}>🟢 ডিউটি মোড ON</div><div>লাইভ ক্যামেরা + লাইভ লোকেশন শেয়ার হচ্ছে<br />প্রার্থী অ্যাডমিন ও সুপার অ্যাডমিন দেখতে পাচ্ছেন</div><button style={{...btn,background:'#16a34a',fontSize:18}} onClick={toggleDuty}>ডিউটি বন্ধ করুন</button></div>}</section>;
}
