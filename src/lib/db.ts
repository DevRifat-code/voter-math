import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  limit,
  serverTimestamp,
  orderBy,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  BRAND_INFO,
  type ActivityLogRecord,
  type AppUserProfile,
  type CampaignSettings,
  type LedgerRecord,
  type MapPinRecord,
  type MovementRecord,
  type OrderStatus,
  type PostStatus,
  type PromiseRecord,
  type SampleVideoItem,
  type ScheduledPostRecord,
  type VideoOrder,
  type VoterRecord,
  type WorkerCardRecord,
  type WorkerLocationRecord,
  type WorkerTrailPoint,
} from '../types/app';
import { ALL_PERMISSIONS, EMPTY_PERMISSIONS } from '../utils/electionMath';

function newDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now()}-${rand}`;
}

export const NO_DELETE_MESSAGE =
  'ডিলিট করার অনুমতি নেই — প্রয়োজনে অ্যাডমিনের সাথে যোগাযোগ করুন: 01751-430136';

export async function logActivity(actorUid: string, actorName: string, action: string, category: string) {
  const id = newDocId('log');
  try {
    await setDoc(doc(db, 'activityLogs', id), {
      actorUid: actorUid.slice(0, 128),
      actorName: actorName.slice(0, 120),
      action: action.slice(0, 240),
      category: category.slice(0, 40),
      createdAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking audit log
  }
}

export async function getUserProfile(uid: string): Promise<AppUserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    return snap.data() as AppUserProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function createOrBootstrapUserProfile(params: {
  uid: string;
  email: string;
  name: string;
  phone: string;
  post?: string;
  union?: string;
  ward?: string;
  upazila?: string;
  district?: string;
  symbol?: string;
}): Promise<AppUserProfile> {
  const isOwnerAdmin = params.email.toLowerCase() === BRAND_INFO.adminEmail.toLowerCase();
  const payload = {
    uid: params.uid,
    email: params.email.slice(0, 200),
    name: params.name.trim().slice(0, 120) || 'ব্যবহারকারী',
    phone: params.phone.trim().slice(0, 24),
    post: (params.post ?? '').slice(0, 60),
    union: (params.union ?? '').slice(0, 120),
    ward: (params.ward ?? '').slice(0, 30),
    upazila: (params.upazila ?? '').slice(0, 80),
    district: (params.district ?? '').slice(0, 80),
    symbol: (params.symbol ?? '').slice(0, 80),
    role: isOwnerAdmin ? ('admin' as const) : ('user' as const),
    status: isOwnerAdmin ? ('approved' as const) : ('pending' as const),
    locationConsent: false,
    permissions: isOwnerAdmin ? { ...ALL_PERMISSIONS } : { ...EMPTY_PERMISSIONS },
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'users', params.uid), payload);
    await logActivity(
      params.uid,
      payload.name,
      isOwnerAdmin ? 'মাস্টার অ্যাডমিন প্রোফাইল চালু হয়েছে' : 'নতুন অ্যাকাউন্ট অনুমোদনের অপেক্ষায় খোলা হয়েছে',
      'user',
    );
    return { ...payload, createdAt: new Date(), updatedAt: new Date() };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${params.uid}`);
  }
}

export async function updateOwnUserProfile(
  uid: string,
  patch: Partial<Pick<AppUserProfile, 'name' | 'phone' | 'post' | 'union' | 'ward' | 'upazila' | 'district' | 'symbol' | 'locationConsent'>>,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

// Public video order creation (no login required)
export async function submitVideoOrder(
  order: Omit<VideoOrder, 'id' | 'status' | 'createdAt' | 'updatedAt'>,
): Promise<string> {
  const id = newDocId('ord');
  const payload = {
    ownerUid: order.ownerUid ?? '',
    candidateName: order.candidateName.trim().slice(0, 120),
    post: order.post.trim().slice(0, 60),
    union: order.union.trim().slice(0, 120),
    ward: (order.ward ?? '').trim().slice(0, 30),
    upazila: (order.upazila ?? '').trim().slice(0, 80),
    district: (order.district ?? '').trim().slice(0, 80),
    hasSymbol: (order.hasSymbol ?? '').slice(0, 30),
    symbolName: (order.symbolName ?? '').trim().slice(0, 80),
    sampleCode: (order.sampleCode ?? '').slice(0, 20),
    videoType: (order.videoType ?? '').slice(0, 80),
    quantity: order.quantity.slice(0, 20),
    voiceType: (order.voiceType ?? '').slice(0, 60),
    narrationStyle: (order.narrationStyle ?? '').slice(0, 60),
    duration: (order.duration ?? '').slice(0, 30),
    messageFamily: (order.messageFamily ?? '').trim().slice(0, 500),
    messageEducation: (order.messageEducation ?? '').trim().slice(0, 500),
    messagePastWork: (order.messagePastWork ?? '').trim().slice(0, 500),
    messageProblems: (order.messageProblems ?? '').trim().slice(0, 600),
    messagePromises: (order.messagePromises ?? '').trim().slice(0, 800),
    slogan: (order.slogan ?? '').trim().slice(0, 200),
    photoChecklist: (order.photoChecklist ?? []).slice(0, 10),
    contactPhone: order.contactPhone.trim().slice(0, 24),
    orderedBy: (order.orderedBy ?? 'নিজে').slice(0, 40),
    status: 'new' as OrderStatus,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'orders', id), payload);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `orders/${id}`);
  }
}

export async function fetchSampleVideos(): Promise<SampleVideoItem[]> {
  try {
    const snap = await getDocs(query(collection(db, 'sampleVideos'), limit(60)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SampleVideoItem, 'id'>) }));
  } catch {
    return [];
  }
}

export async function saveSampleVideoAdmin(item: SampleVideoItem): Promise<void> {
  const safeId = item.id.replace(/[^a-zA-Z0-9_\-]/g, '-').slice(0, 64);
  try {
    await setDoc(doc(db, 'sampleVideos', safeId), {
      code: item.code.slice(0, 20),
      category: item.category,
      type: item.type.slice(0, 60),
      title: item.title.slice(0, 140),
      candidateDemo: item.candidateDemo.slice(0, 100),
      symbolDemo: item.symbolDemo.slice(0, 60),
      duration: item.duration.slice(0, 20),
      script: item.script.slice(0, 1200),
      thumbnailUrl: (item.thumbnailUrl ?? '').slice(0, 500),
      videoUrl: (item.videoUrl ?? '').slice(0, 500),
      audioUrl: (item.audioUrl ?? '').slice(0, 500),
      accent: (item.accent ?? '#006A4E').slice(0, 30),
      orderIndex: item.orderIndex ?? 0,
      voiceMode: item.voiceMode ?? 'male',
      promises: (item.promises ?? []).slice(0, 10),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `sampleVideos/${safeId}`);
  }
}

// Generic owner-scoped fetch helpers (bounded with limit)
export async function fetchMyCollection<T>(colName: string, ownerUid: string, maxItems = 200): Promise<T[]> {
  try {
    const q = query(collection(db, colName), where('ownerUid', '==', ownerUid), limit(maxItems));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as object) })) as T[];
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colName);
  }
}

export async function addVoter(ownerUid: string, v: Omit<VoterRecord, 'id' | 'ownerUid' | 'createdAt' | 'updatedAt'>): Promise<string> {
  const id = newDocId('v');
  try {
    await setDoc(doc(db, 'voters', id), {
      ownerUid,
      name: v.name.trim().slice(0, 120),
      guardian: (v.guardian ?? '').trim().slice(0, 120),
      voterNo: (v.voterNo ?? '').trim().slice(0, 60),
      para: (v.para.trim() || 'সাধারণ পাড়া').slice(0, 100),
      house: (v.house ?? '').trim().slice(0, 100),
      center: (v.center ?? '').trim().slice(0, 140),
      ward: (v.ward ?? '').trim().slice(0, 30),
      phone: (v.phone ?? '').trim().slice(0, 24),
      stance: v.stance,
      voted: Boolean(v.voted),
      note: (v.note ?? '').trim().slice(0, 300),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `voters/${id}`);
  }
}

export async function updateVoter(id: string, patch: Partial<Pick<VoterRecord, 'name' | 'guardian' | 'voterNo' | 'para' | 'house' | 'center' | 'ward' | 'phone' | 'stance' | 'voted' | 'note'>>): Promise<void> {
  try {
    await updateDoc(doc(db, 'voters', id), { ...patch, updatedAt: serverTimestamp() });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `voters/${id}`);
  }
}

export async function addWorkerCard(ownerUid: string, w: Omit<WorkerCardRecord, 'id' | 'ownerUid' | 'createdAt' | 'updatedAt'>): Promise<string> {
  const id = newDocId('wc');
  try {
    await setDoc(doc(db, 'workers', id), {
      ownerUid,
      cardId: w.cardId.slice(0, 40),
      name: w.name.trim().slice(0, 120),
      role: w.role.trim().slice(0, 80),
      para: w.para.trim().slice(0, 100),
      phone: (w.phone ?? '').trim().slice(0, 24),
      bloodGroup: (w.bloodGroup ?? '').slice(0, 10),
      photoUrl: (w.photoUrl ?? '').slice(0, 180000),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `workers/${id}`);
  }
}

export async function addPromise(ownerUid: string, p: Omit<PromiseRecord, 'id' | 'ownerUid' | 'createdAt' | 'updatedAt'>): Promise<string> {
  const id = newDocId('pr');
  try {
    await setDoc(doc(db, 'promises', id), {
      ownerUid,
      title: p.title.trim().slice(0, 240),
      para: p.para.trim().slice(0, 100),
      location: (p.location ?? '').trim().slice(0, 140),
      audience: (p.audience ?? '').trim().slice(0, 120),
      date: (p.date ?? '').slice(0, 30),
      category: p.category,
      status: p.status,
      note: (p.note ?? '').trim().slice(0, 400),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `promises/${id}`);
  }
}

export async function updatePromiseStatus(id: string, status: PromiseRecord['status']): Promise<void> {
  try {
    await updateDoc(doc(db, 'promises', id), { status, updatedAt: serverTimestamp() });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `promises/${id}`);
  }
}

export async function addMapPin(ownerUid: string, pin: Omit<MapPinRecord, 'id' | 'ownerUid' | 'createdAt' | 'updatedAt'>): Promise<string> {
  const id = newDocId('pin');
  try {
    await setDoc(doc(db, 'mapPins', id), {
      ownerUid,
      title: pin.title.trim().slice(0, 120),
      type: pin.type,
      status: (pin.status ?? 'given').slice(0, 30),
      lat: Number(pin.lat),
      lng: Number(pin.lng),
      para: (pin.para ?? '').trim().slice(0, 100),
      note: (pin.note ?? '').trim().slice(0, 300),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `mapPins/${id}`);
  }
}

export async function addMovement(ownerUid: string, m: Omit<MovementRecord, 'id' | 'ownerUid' | 'createdAt' | 'updatedAt'>): Promise<string> {
  const id = newDocId('mv');
  try {
    await setDoc(doc(db, 'movements', id), {
      ownerUid,
      date: m.date.slice(0, 30),
      place: m.place.trim().slice(0, 120),
      para: m.para.trim().slice(0, 100),
      metWith: (m.metWith ?? '').trim().slice(0, 160),
      result: (m.result ?? '').trim().slice(0, 300),
      nextStep: (m.nextStep ?? '').trim().slice(0, 300),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `movements/${id}`);
  }
}

export async function addLedgerEntry(ownerUid: string, e: Omit<LedgerRecord, 'id' | 'ownerUid' | 'createdAt' | 'updatedAt'>): Promise<string> {
  const id = newDocId('lg');
  try {
    await setDoc(doc(db, 'ledgers', id), {
      ownerUid,
      type: e.type,
      title: e.title.trim().slice(0, 160),
      subtitle: (e.subtitle ?? '').trim().slice(0, 160),
      phone: (e.phone ?? '').trim().slice(0, 24),
      para: (e.para ?? '').trim().slice(0, 100),
      amount: typeof e.amount === 'number' && Number.isFinite(e.amount) ? e.amount : 0,
      date: (e.date ?? '').slice(0, 30),
      status: (e.status ?? '').slice(0, 40),
      note: (e.note ?? '').trim().slice(0, 300),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `ledgers/${id}`);
  }
}

export async function addScheduledPost(
  ownerUid: string,
  ownerName: string,
  p: Omit<ScheduledPostRecord, 'id' | 'ownerUid' | 'ownerName' | 'createdAt' | 'updatedAt'>,
): Promise<string> {
  const id = newDocId('ps');
  try {
    await setDoc(doc(db, 'scheduledPosts', id), {
      ownerUid,
      ownerName: ownerName.slice(0, 120),
      platform: p.platform,
      templateType: (p.templateType ?? '').slice(0, 60),
      content: p.content.trim().slice(0, 2000),
      scheduledFor: p.scheduledFor.slice(0, 40),
      status: p.status === 'draft' ? 'draft' : 'pending',
      adminNote: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await logActivity(ownerUid, ownerName, `নতুন পোস্ট অনুমোদনের জন্য পাঠানো হয়েছে (${p.platform})`, 'post');
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `scheduledPosts/${id}`);
  }
}

export async function updateScheduledPostStatus(id: string, status: PostStatus, adminNote?: string): Promise<void> {
  const patch: Record<string, unknown> = { status, updatedAt: serverTimestamp() };
  if (adminNote !== undefined) patch.adminNote = adminNote.slice(0, 300);
  try {
    await updateDoc(doc(db, 'scheduledPosts', id), patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `scheduledPosts/${id}`);
  }
}

export async function saveCampaignSettings(ownerUid: string, data: Partial<CampaignSettings>): Promise<void> {
  try {
    await setDoc(
      doc(db, 'campaigns', ownerUid),
      {
        ownerUid,
        ...data,
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `campaigns/${ownerUid}`);
  }
}

export async function getCampaignSettings(ownerUid: string): Promise<CampaignSettings | null> {
  try {
    const snap = await getDoc(doc(db, 'campaigns', ownerUid));
    return snap.exists() ? (snap.data() as CampaignSettings) : null;
  } catch {
    return null;
  }
}

// Worker location (strictly non-admin opt-in)
export async function pushWorkerLocation(params: {
  uid: string;
  name: string;
  roleLabel?: string;
  area?: string;
  lat: number;
  lng: number;
  accuracy?: number;
  placeLabel?: string;
  sharing: boolean;
  existingTrail?: WorkerTrailPoint[];
}): Promise<void> {
  const nextTrail: WorkerTrailPoint[] = [
    ...(params.existingTrail ?? []).slice(-24),
    { lat: params.lat, lng: params.lng, ts: new Date().toISOString(), place: params.placeLabel ?? '' },
  ];
  try {
    await setDoc(doc(db, 'workerLocations', params.uid), {
      uid: params.uid,
      name: params.name.slice(0, 120),
      roleLabel: (params.roleLabel ?? '').slice(0, 100),
      area: (params.area ?? '').slice(0, 120),
      lat: params.lat,
      lng: params.lng,
      accuracy: params.accuracy ?? 0,
      placeLabel: (params.placeLabel ?? '').slice(0, 160),
      sharing: params.sharing,
      trail: nextTrail,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `workerLocations/${params.uid}`);
  }
}

// ===== MASTER ADMIN ONLY =====
export async function adminFetchAllUsers(): Promise<AppUserProfile[]> {
  try {
    const snap = await getDocs(query(collection(db, 'users'), limit(200)));
    return snap.docs.map((d) => d.data() as AppUserProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

export async function adminUpdateUser(uid: string, patch: Partial<AppUserProfile>): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function adminFetchAllOrders(): Promise<VideoOrder[]> {
  try {
    const snap = await getDocs(query(collection(db, 'orders'), orderBy('createdAt', 'desc'), limit(200)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<VideoOrder, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'orders');
  }
}

export async function adminUpdateOrderStatus(orderId: string, status: OrderStatus): Promise<void> {
  try {
    await updateDoc(doc(db, 'orders', orderId), { status, updatedAt: serverTimestamp() });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${orderId}`);
  }
}

export async function adminFetchAllPosts(): Promise<ScheduledPostRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'scheduledPosts'), limit(200)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ScheduledPostRecord, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'scheduledPosts');
  }
}

export async function adminFetchWorkerLocations(): Promise<WorkerLocationRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'workerLocations'), limit(100)));
    return snap.docs.map((d) => d.data() as WorkerLocationRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'workerLocations');
  }
}

export async function adminFetchActivityLogs(): Promise<ActivityLogRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'activityLogs'), orderBy('createdAt', 'desc'), limit(80)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ActivityLogRecord, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'activityLogs');
  }
}

export async function adminDeleteDoc(colName: string, docId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, colName, docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${colName}/${docId}`);
  }
}
