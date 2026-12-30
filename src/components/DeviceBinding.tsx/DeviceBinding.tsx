import { useEffect, useRef, useState } from 'react';
import { addDoc, collection, doc, getDocs, onSnapshot, query, serverTimestamp, setDoc, updateDoc, where } from 'firebase/firestore';
import { auth, db } from '../../lib/firebase'; import { sendEmailVerification, signOut } from 'firebase/auth';
import { isMasterAdminEmail } from '../../utils/electionMath';
import type { UserProfile } from '../../types/app';

type DeviceDoc = Record<string, any> & { id: string };

function getDeviceId(): string {
  const key = 'vm-device-id';
  let id = localStorage.getItem(key);
  if (!id) { id = (crypto as any).randomUUID ? crypto.randomUUID() : `dev-${Date.now()}-${Math.random().toString(36).slice(2)}`; localStorage.setItem(key, id); }
  return id;
}
function deviceInfo(profile: UserProfile) {
  return {
    uid: profile.uid, name: profile.displayName || '', email: profile.email || '', mobile: profile.mobile || '',
    role: profile.role, candidateId: profile.candidateId || (profile.role==='admin' ? profile.uid : ''), deviceId: getDeviceId(),
    userAgent: navigator.userAgent, platform: (navigator as any).platform || '',
    screen: `${window.screen.width}x${window.screen.height}`, language: navigator.language,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || '',
  };
}
async function audit(profile: UserProfile, action: string, targetUid: string) {
  try { await addDoc(collection(db, 'activityLogs'), { actorUid: profile.uid, actorEmail: profile.email, action, targetUid, candidateId: profile.candidateId || '', createdAt: serverTimestamp() }); } catch { /* audit best-effort */ }
}
const box: React.CSSProperties = { background: '#06281d', color: '#fff', border: '2px solid #d4af37', borderRadius: 16, padding: 16, margin: '12px auto', maxWidth: 980 };
const btn: React.CSSProperties = { background: '#d4af37', color: '#06281d', border: 0, borderRadius: 10, padding: '10px 16px', fontWeight: 700, marginRight: 8, minHeight: 44 };

// Overlay gate: Super Admin exempt; candidate Admin/worker need approved bound device.
export function DeviceGate({ profile }: { profile: UserProfile | null }) {
  const [status, setStatus] = useState<string>('loading');
  const recorded = useRef(false);
  useEffect(() => {
    if (!profile || (profile.role !== 'admin' && profile.role !== 'worker' && !isMasterAdminEmail(profile.email))) { setStatus('exempt'); return; }
    const info = deviceInfo(profile);
    const ref = doc(db, 'deviceSessions', `${profile.uid}_${info.deviceId}`);
    const unsub = onSnapshot(ref, async (snap) => {
      const now = new Date().toISOString();
      if (isMasterAdminEmail(profile.email)) {
        if (!recorded.current) { recorded.current = true; try { await setDoc(ref, { ...info, status: 'approved', firstLoginAt: snap.exists() ? (snap.data().firstLoginAt || now) : now, lastLoginAt: now }, { merge: true }); } catch { /* ignore */ } }
        setStatus('approved'); return;
      }
      if (!snap.exists()) {
        try { await setDoc(ref, { ...info, status: 'pending', firstLoginAt: now, lastLoginAt: now, requestedAt: now }); } catch { /* rules may deny unverified */ }
        setStatus('pending'); return;
      }
      const data = snap.data();
      setStatus(data.status || 'pending');
      if (data.status === 'approved' && !recorded.current) {
        recorded.current = true;
        try { await updateDoc(ref, { lastLoginAt: now, userAgent: info.userAgent, platform: info.platform, screen: info.screen, language: info.language, timezone: info.timezone }); } catch { /* ignore */ }
      }
      if (data.status === 'reset') { try { await updateDoc(ref, { ...info, status: 'pending', requestedAt: now, lastLoginAt: now }); } catch { /* ignore */ } }
    }, () => setStatus('error'));
    return unsub;
  }, [profile?.uid, profile?.role, profile?.email]);
  if (!profile || status === 'approved' || status === 'exempt' || status === 'loading') return null;
  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 9999, background: 'rgba(3,20,14,0.97)', overflowY: 'auto', padding: 16 }}>
      <div style={{ ...box, marginTop: 60, textAlign: 'center' }}>
        <h2>📱 ✅ নিবন্ধন অনুমোদিত — ডিভাইস অনুমোদনের অপেক্ষায়</h2>
        <p>{profile.role === 'worker' ? 'আপনার প্রার্থী অ্যাডমিন এই ডিভাইসটি অনুমোদন করলে প্রবেশ খুলবে।' : 'সুপার অ্যাডমিন এই ডিভাইসটি অনুমোদন করলে প্রবেশ খুলবে।'}</p>
        <p>এই ডিভাইসটি এখনো অনুমোদিত/বাঁধা নয়, তাই প্যানেলে প্রবেশ বন্ধ আছে। ডিভাইস বদলালে নতুন করে অনুমোদন লাগবে।</p>
        <p style={{ opacity: 0.85 }}>{profile.displayName} · {profile.email} · {profile.mobile || ''}</p>
        <p style={{ fontSize: 13, opacity: 0.75 }}>নোট: ওয়েবসাইট থেকে IMEI/SIM নম্বর পাওয়া যায় না; ডিভাইস/ব্রাউজারের তথ্য দিয়ে যাচাই করা হয়।</p>
        {status === 'rejected' && <p>❌ এই ডিভাইসটি প্রত্যাখ্যান করা হয়েছে। অনুমোদনকারীর সঙ্গে যোগাযোগ করুন।</p>}
        <button style={btn} onClick={() => signOut(auth)}>লগআউট / অন্য অ্যাকাউন্ট</button>{status === 'error' && <p>⚠️ ডিভাইসের তথ্য লোড হয়নি। ইমেইল যাচাই করা আছে কিনা দেখে আবার লগইন করুন।</p>}{auth.currentUser && !auth.currentUser.emailVerified && <div><p>আপনার নিবন্ধন অনুমোদিত হয়েছে। এখন ইমেইল যাচাই করুন, তারপর আবার লগইন করলে ডিভাইস অনুমোদনের অনুরোধ সুপার অ্যাডমিনের কাছে যাবে।</p><button style={btn} onClick={async()=>{try{await sendEmailVerification, signOut(auth.currentUser!); alert('যাচাই ইমেইল পাঠানো হয়েছে। ইনবক্স/স্প্যাম দেখুন।');}catch(e:any){alert(e.message);}}}>যাচাই ইমেইল আবার পাঠান</button></div>}
      </div>
    </div>
  );
}

// Approvals panel: Super Admin sees all; candidate Admin sees only own workers.
export function DeviceApprovalsPanel({ profile }: { profile: UserProfile }) {
  const [rows, setRows] = useState<DeviceDoc[]>([]);
  const [error, setError] = useState('');
  const isSuper = isMasterAdminEmail(profile.email) || profile.role === 'super_admin';
  useEffect(() => {
    const q = isSuper ? collection(db, 'deviceSessions') : query(collection(db, 'deviceSessions'), where('candidateId', '==', profile.candidateId || '__none__'));
    return onSnapshot(q as any, (snap) => {
      let list = snap.docs.map((d) => ({ id: d.id, ...d.data() })) as DeviceDoc[];
      if (!isSuper) list = list.filter((r) => r.role === 'worker');
      list.sort((a, b) => (a.status === 'pending' ? 0 : 1) - (b.status === 'pending' ? 0 : 1) || String(b.lastLoginAt || '').localeCompare(String(a.lastLoginAt || '')));
      setRows(list);
    }, (e) => setError(e.message));
  }, [isSuper, profile.candidateId]);
  const pending = rows.filter((r) => r.status === 'pending').length;
  async function act(row: DeviceDoc, status: string) {
    try {
      if (status === 'approved') {
        const others = await getDocs(query(collection(db, 'deviceSessions'), where('uid', '==', row.uid)));
        for (const d of others.docs) if (d.id !== row.id && d.data().status === 'approved') await updateDoc(d.ref, { status: 'revoked' });
      }
      await updateDoc(doc(db, 'deviceSessions', row.id), { status, approvedBy: profile.email, approvedAt: new Date().toISOString() });
      await audit(profile, `device_${status}`, row.uid);
    } catch (e: any) { setError(e.message); }
  }
  return (
    <section style={box}>
      <h2>📱 ডিভাইস অনুমোদন {pending > 0 && <span style={{ background: '#dc2626', color: '#fff', borderRadius: 999, padding: '2px 10px', fontSize: 14 }}>{pending}</span>}</h2>
      <p style={{ opacity: 0.85 }}>{isSuper ? 'সব প্রার্থী অ্যাডমিন ও কর্মীর ডিভাইস/লগইন তথ্য' : 'আপনার কর্মীদের ডিভাইস/লগইন তথ্য'} · IMEI/SIM ওয়েবসাইট থেকে পাওয়া যায় না।</p>
      {error && <p>⚠️ {error}</p>}
      {rows.length === 0 && <p>কোনো ডিভাইস রেকর্ড নেই।</p>}
      {rows.map((r) => (
        <div key={r.id} style={{ background: 'rgba(255,255,255,0.06)', borderRadius: 12, padding: 12, marginBottom: 10 }}>
          <strong>{r.name || '—'}</strong> · {r.role} · <b>{r.status === 'pending' ? 'অপেক্ষমাণ' : r.status === 'approved' ? 'অনুমোদিত ✅' : r.status}</b><br />
          {r.email} · {r.mobile || ''}<br />
          <small>প্রথম লগইন: {r.firstLoginAt || '—'} · শেষ লগইন: {r.lastLoginAt || '—'}<br />{r.platform} · {r.screen} · {r.language} · {r.timezone}<br />{r.userAgent}</small>
          <div style={{ marginTop: 8 }}>
            {r.status !== 'approved' && <button style={btn} onClick={() => act(r, 'approved')}>অনুমোদন করুন</button>}
            {r.status === 'pending' && <button style={{ ...btn, background: '#fff' }} onClick={() => act(r, 'rejected')}>প্রত্যাখ্যান</button>}
            {r.status === 'approved' && <button style={{ ...btn, background: '#fff' }} onClick={() => act(r, 'reset')}>ডিভাইস রিসেট</button>}
          </div>
        </div>
      ))}
    </section>
  );
}
