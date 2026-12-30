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
  onSnapshot,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db, createWorkerAuthAccount, handleFirestoreError, OperationType } from './firebase';
import {
  BRAND_INFO,
  type ActivityLogRecord,
  type AppUserProfile,
  type CampaignSettings,
  type CandidateVideoRecord,
  type CenterReportRecord,
  type LedgerRecord,
  type MapPinRecord,
  type MovementRecord,
  type NoticeRecord,
  type OrderStatus,
  type PaymentMethod,
  type PaymentOrderType,
  type PaymentRecord,
  type PosterOrderRecord,
  type PosterOrderStatus,
  type PostStatus,
  type PromiseRecord,
  type RegistrationRequestRecord,
  type SampleVideoItem,
  type ScheduledPostRecord,
  type VideoOrder,
  type VoterRecord,
  type WorkerCardRecord,
  type WorkerLocationRecord,
  type WorkerTaskRecord,
  type WorkerTrailPoint,
} from '../types/app';
import {
  ALL_PERMISSIONS,
  EMPTY_PERMISSIONS,
  WORKER_DEFAULT_PERMISSIONS,
  buildWorkerLoginEmail,
  computeApprovalPatch,
  computeRejectionPatch,
  isMasterAdminEmail,
  toSortableTimestampMs,
} from '../utils/electionMath';
import {
  isLikelyNetworkError,
  readOfflineQueue,
  removeOfflineItem,
} from '../utils/offlineQueue';

function newDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now()}-${rand}`;
}

export const NO_DELETE_MESSAGE =
  'ডিলিট করার অনুমতি নেই — প্রয়োজনে অ্যাডমিনের সাথে যোগাযোগ করুন: 01751-430136';

export async function logActivity(
  actorUid: string,
  actorName: string,
  action: string,
  category: string,
  target?: string,
) {
  const id = newDocId('log');
  const actorEmail = (auth.currentUser?.email || '').trim().toLowerCase().slice(0, 200);
  try {
    await setDoc(doc(db, 'activityLogs', id), {
      actorUid: actorUid.slice(0, 128),
      actorName: actorName.slice(0, 120),
      ...(actorEmail ? { actorEmail } : {}),
      action: action.slice(0, 240),
      category: category.slice(0, 40),
      ...(target ? { target: target.slice(0, 200) } : {}),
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
  const normalizedEmail = params.email.trim().toLowerCase();
  const isOwnerAdmin = isMasterAdminEmail(normalizedEmail);
  const payload = {
    uid: params.uid,
    email: normalizedEmail.slice(0, 200),
    name: params.name.trim().slice(0, 120) || 'প্রার্থী',
    phone: params.phone.trim().slice(0, 24),
    post: (params.post ?? '').slice(0, 60),
    union: (params.union ?? '').slice(0, 120),
    ward: (params.ward ?? '').slice(0, 30),
    upazila: (params.upazila ?? '').slice(0, 80),
    district: (params.district ?? '').slice(0, 80),
    symbol: (params.symbol ?? '').slice(0, 80),
    role: isOwnerAdmin ? ('super_admin' as const) : ('user' as const),
    requestedRole: 'admin' as const,
    status: isOwnerAdmin ? ('approved' as const) : ('pending' as const),
    candidateId: params.uid,
    ownerAdminId: params.uid,
    locationConsent: false,
    permissions: isOwnerAdmin ? { ...ALL_PERMISSIONS } : { ...EMPTY_PERMISSIONS },
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'users', params.uid), payload);

    // Every non-Super-Admin self-registration is a Candidate Admin request sent to Super Admin Panel
    if (!isOwnerAdmin) {
      const reqId = `req-${params.uid}`.slice(0, 128);
      await setDoc(doc(db, 'registrationRequests', reqId), {
        uid: params.uid,
        name: payload.name,
        email: payload.email,
        phone: payload.phone,
        post: payload.post,
        union: payload.union,
        ward: payload.ward,
        requestedRole: 'admin',
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await logActivity(
      params.uid,
      payload.name,
      isOwnerAdmin
        ? 'সুপার অ্যাডমিন প্রোফাইল চালু হয়েছে'
        : 'নতুন প্রার্থী (অ্যাডমিন) নিবন্ধনের অনুরোধ পাঠানো হয়েছে',
      'user',
      `users/${params.uid}`,
    );
    return { ...payload, createdAt: new Date(), updatedAt: new Date() };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${params.uid}`);
  }
}

export async function updateOwnUserProfile(
  uid: string,
  patch: Partial<
    Pick<
      AppUserProfile,
      | 'name'
      | 'phone'
      | 'post'
      | 'union'
      | 'ward'
      | 'upazila'
      | 'district'
      | 'symbol'
      | 'locationConsent'
      | 'onDuty'
      | 'dutyStartedAt'
    >
  >,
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
    candidateId: order.candidateId ?? order.ownerUid ?? '',
    ownerAdminId: order.ownerAdminId ?? order.ownerUid ?? '',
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

// Generic tenant-scoped fetch helpers (bounded with limit; supports candidateId isolation)
export async function fetchMyCollection<T>(colName: string, candidateId: string, maxItems = 200): Promise<T[]> {
  try {
    const q = query(collection(db, colName), where('candidateId', '==', candidateId), limit(maxItems));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as object) })) as T[];
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colName);
  }
}

export async function addVoter(
  candidateId: string,
  v: Omit<VoterRecord, 'id' | 'ownerUid' | 'createdAt' | 'updatedAt'>,
  createdByUid?: string,
): Promise<string> {
  const id = newDocId('v');
  try {
    await setDoc(doc(db, 'voters', id), {
      ownerUid: candidateId,
      candidateId,
      ownerAdminId: candidateId,
      createdByUid: createdByUid ?? candidateId,
      surveyedByName: (v.surveyedByName ?? '').trim().slice(0, 120),
      surveyedAt: (v.surveyedAt ?? '').slice(0, 30),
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

export async function updateVoter(id: string, patch: Partial<Pick<VoterRecord, 'name' | 'guardian' | 'voterNo' | 'para' | 'house' | 'center' | 'ward' | 'phone' | 'stance' | 'voted' | 'note' | 'surveyedByName' | 'surveyedAt'>>): Promise<void> {
  try {
    await updateDoc(doc(db, 'voters', id), { ...patch, updatedAt: serverTimestamp() });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `voters/${id}`);
  }
}

export async function addWorkerCard(candidateId: string, w: Omit<WorkerCardRecord, 'id' | 'ownerUid' | 'createdAt' | 'updatedAt'>): Promise<string> {
  const id = newDocId('wc');
  try {
    await setDoc(doc(db, 'workers', id), {
      ownerUid: candidateId,
      candidateId,
      ownerAdminId: candidateId,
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

export async function addPromise(candidateId: string, p: Omit<PromiseRecord, 'id' | 'ownerUid' | 'createdAt' | 'updatedAt'>): Promise<string> {
  const id = newDocId('pr');
  try {
    await setDoc(doc(db, 'promises', id), {
      ownerUid: candidateId,
      candidateId,
      ownerAdminId: candidateId,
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

export async function addMapPin(candidateId: string, pin: Omit<MapPinRecord, 'id' | 'ownerUid' | 'createdAt' | 'updatedAt'>): Promise<string> {
  const id = newDocId('pin');
  try {
    await setDoc(doc(db, 'mapPins', id), {
      ownerUid: candidateId,
      candidateId,
      ownerAdminId: candidateId,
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

export async function addMovement(
  candidateId: string,
  m: Omit<MovementRecord, 'id' | 'ownerUid' | 'createdAt' | 'updatedAt'>,
  createdByUid?: string,
): Promise<string> {
  const id = newDocId('mv');
  try {
    await setDoc(doc(db, 'movements', id), {
      ownerUid: candidateId,
      candidateId,
      ownerAdminId: candidateId,
      createdByUid: createdByUid ?? candidateId,
      workerName: (m.workerName ?? '').trim().slice(0, 120),
      housesVisited: Math.max(0, Number(m.housesVisited) || 0),
      supportersFound: Math.max(0, Number(m.supportersFound) || 0),
      problems: (m.problems ?? '').trim().slice(0, 400),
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

export async function addLedgerEntry(candidateId: string, e: Omit<LedgerRecord, 'id' | 'ownerUid' | 'createdAt' | 'updatedAt'>): Promise<string> {
  const id = newDocId('lg');
  try {
    await setDoc(doc(db, 'ledgers', id), {
      ownerUid: candidateId,
      candidateId,
      ownerAdminId: candidateId,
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
  candidateId: string,
  ownerName: string,
  p: Omit<ScheduledPostRecord, 'id' | 'ownerUid' | 'ownerName' | 'createdAt' | 'updatedAt'>,
): Promise<string> {
  const id = newDocId('ps');
  try {
    await setDoc(doc(db, 'scheduledPosts', id), {
      ownerUid: candidateId,
      candidateId,
      ownerAdminId: candidateId,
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
    await logActivity(candidateId, ownerName, `নতুন পোস্ট অনুমোদনের জন্য পাঠানো হয়েছে (${p.platform})`, 'post');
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

// Worker location (strictly non-admin opt-in, duty-hours only, isolated by candidateId)
export async function pushWorkerLocation(params: {
  uid: string;
  candidateId: string;
  name: string;
  roleLabel?: string;
  area?: string;
  lat: number;
  lng: number;
  accuracy?: number;
  placeLabel?: string;
  sharing: boolean;
  onDuty: boolean;
  dutyStartedAt?: string;
  dutyEndedAt?: string;
  existingTrail?: WorkerTrailPoint[];
}): Promise<void> {
  const nextTrail: WorkerTrailPoint[] = [
    ...(params.existingTrail ?? []).slice(-24),
    { lat: params.lat, lng: params.lng, ts: new Date().toISOString(), place: params.placeLabel ?? '' },
  ];
  try {
    await setDoc(doc(db, 'workerLocations', params.uid), {
      uid: params.uid,
      candidateId: params.candidateId,
      ownerAdminId: params.candidateId,
      name: params.name.slice(0, 120),
      roleLabel: (params.roleLabel ?? '').slice(0, 100),
      area: (params.area ?? '').slice(0, 120),
      lat: params.lat,
      lng: params.lng,
      accuracy: params.accuracy ?? 0,
      placeLabel: (params.placeLabel ?? '').slice(0, 160),
      sharing: params.sharing && params.onDuty,
      onDuty: params.onDuty,
      dutyStartedAt: (params.dutyStartedAt ?? '').slice(0, 40),
      dutyEndedAt: (params.dutyEndedAt ?? '').slice(0, 40),
      trail: nextTrail,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `workerLocations/${params.uid}`);
  }
}

export async function candidateAdminFetchWorkerLocations(candidateId: string): Promise<WorkerLocationRecord[]> {
  try {
    const q = query(collection(db, 'workerLocations'), where('candidateId', '==', candidateId), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as WorkerLocationRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'workerLocations');
  }
}

// ===== CANDIDATE ADMIN (STRICTLY ISOLATED TO OWN candidateId) =====
export async function candidateAdminFetchWorkers(adminUid: string): Promise<AppUserProfile[]> {
  try {
    const q = query(
      collection(db, 'users'),
      where('candidateId', '==', adminUid),
      where('role', '==', 'worker'),
      limit(100),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as AppUserProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

export async function candidateAdminCreateWorker(params: {
  adminProfile: AppUserProfile;
  name: string;
  phone: string;
  emailOrPhone: string;
  tempPassword: string;
  ward: string;
  center: string;
  roleLabel?: string;
}): Promise<{ profile: AppUserProfile; loginEmail: string; tempPassword: string }> {
  const loginEmail = buildWorkerLoginEmail(params.emailOrPhone || params.phone);
  const adminUid = params.adminProfile.uid;

  // Create Firebase Auth account on secondary app instance (keeps Candidate Admin logged in!)
  const workerUid = await createWorkerAuthAccount(params.name, loginEmail, params.tempPassword);

  const workerPayload: Record<string, unknown> = {
    uid: workerUid,
    email: loginEmail.slice(0, 200),
    name: params.name.trim().slice(0, 120),
    phone: params.phone.trim().slice(0, 24),
    post: (params.adminProfile.post ?? '').slice(0, 60),
    union: (params.adminProfile.union ?? '').slice(0, 120),
    ward: params.ward.trim().slice(0, 30),
    role: 'worker',
    status: 'approved',
    candidateId: adminUid,
    ownerAdminId: adminUid,
    createdBy: adminUid,
    approvedBy: adminUid,
    assignedUnion: (params.adminProfile.assignedUnion || params.adminProfile.union || '').slice(0, 120),
    assignedWard: params.ward.trim().slice(0, 30),
    assignedCenter: params.center.trim().slice(0, 140),
    workerRoleLabel: (params.roleLabel || 'মাঠ পর্যায়ের কর্মী').trim().slice(0, 100),
    workerArea: [params.ward.trim() ? `ওয়ার্ড ${params.ward.trim()}` : '', params.center.trim()]
      .filter(Boolean)
      .join(' · ')
      .slice(0, 120),
    locationConsent: false,
    permissions: { ...WORKER_DEFAULT_PERMISSIONS },
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'users', workerUid), workerPayload);
    // Also mirror into candidate's worker card roster for easy ID card printing
    await setDoc(doc(db, 'workers', `wk-${workerUid}`.slice(0, 128)), {
      ownerUid: adminUid,
      candidateId: adminUid,
      ownerAdminId: adminUid,
      cardId: `VM-${String(Date.now()).slice(-4)}`,
      name: params.name.trim().slice(0, 120),
      role: (params.roleLabel || 'মাঠ পর্যায়ের কর্মী').trim().slice(0, 80),
      para: (params.center.trim() || `ওয়ার্ড ${params.ward.trim()}` || 'এলাকা').slice(0, 100),
      phone: params.phone.trim().slice(0, 24),
      bloodGroup: '',
      photoUrl: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await logActivity(
      adminUid,
      params.adminProfile.name,
      `নতুন মাঠ কর্মী যুক্ত হয়েছে: ${params.name.trim()}`,
      'worker',
      `users/${workerUid}`,
    );
    return {
      profile: {
        ...(workerPayload as unknown as AppUserProfile),
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      loginEmail,
      tempPassword: params.tempPassword,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${workerUid}`);
  }
}

export async function candidateAdminToggleWorkerStatus(
  workerUid: string,
  status: 'approved' | 'suspended',
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', workerUid), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${workerUid}`);
  }
}

export async function candidateAdminFetchMyOrders(adminUid: string): Promise<VideoOrder[]> {
  try {
    const q = query(collection(db, 'orders'), where('candidateId', '==', adminUid), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<VideoOrder, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'orders');
  }
}

// ===== SUPER ADMIN ONLY =====
function sortNewestFirst<T extends { createdAt?: unknown; updatedAt?: unknown }>(rows: T[]): T[] {
  return [...rows].sort(
    (a, b) =>
      toSortableTimestampMs(b.createdAt ?? b.updatedAt) -
      toSortableTimestampMs(a.createdAt ?? a.updatedAt),
  );
}

function formatReadableError(err: unknown, fallback: string): Error {
  if (err instanceof Error) return err;
  return new Error(fallback);
}

export async function adminFetchAllUsers(): Promise<AppUserProfile[]> {
  try {
    const snap = await getDocs(query(collection(db, 'users'), limit(300)));
    return snap.docs.map((d) => {
      const data = d.data() as AppUserProfile;
      return { ...data, uid: data.uid || d.id };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

export function subscribeAllUsers(
  onData: (rows: AppUserProfile[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  return onSnapshot(
    query(collection(db, 'users'), limit(300)),
    (snap) => {
      const rows = snap.docs.map((d) => {
        const data = d.data() as AppUserProfile;
        return { ...data, uid: data.uid || d.id };
      });
      onData(sortNewestFirst(rows));
    },
    (err) => {
      console.error('subscribeAllUsers error:', err);
      onError?.(formatReadableError(err, 'ব্যবহারকারী তালিকা লোড করা যায়নি।'));
    },
  );
}

export async function adminUpdateUser(
  uid: string,
  patch: Partial<AppUserProfile>,
  auditMeta?: { actorUid: string; actorName: string; action: string; category?: string },
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
    if (auditMeta) {
      await logActivity(
        auditMeta.actorUid,
        auditMeta.actorName,
        auditMeta.action,
        auditMeta.category || 'admin_user_update',
        `users/${uid}`,
      );
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function superAdminFetchRegistrationRequests(): Promise<RegistrationRequestRecord[]> {
  try {
    // Avoid orderBy('createdAt') so mixed ISO-string and Timestamp documents are never dropped or index-blocked
    const snap = await getDocs(query(collection(db, 'registrationRequests'), limit(200)));
    const rows = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<RegistrationRequestRecord, 'id'>) }));
    return sortNewestFirst(rows);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'registrationRequests');
  }
}

export function subscribeRegistrationRequests(
  onData: (rows: RegistrationRequestRecord[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  return onSnapshot(
    query(collection(db, 'registrationRequests'), limit(200)),
    (snap) => {
      const rows = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<RegistrationRequestRecord, 'id'>) }));
      onData(sortNewestFirst(rows));
    },
    (err) => {
      console.error('subscribeRegistrationRequests error:', err);
      onError?.(formatReadableError(err, 'নিবন্ধনের অনুরোধ লোড করা যায়নি।'));
    },
  );
}

function isNotFoundFirestoreError(err: unknown): boolean {
  const code =
    typeof err === 'object' && err !== null && 'code' in err ? String((err as { code?: unknown }).code) : '';
  const msg = err instanceof Error ? err.message : String(err);
  return code === 'not-found' || msg.includes('No document to update');
}

export async function superAdminApproveCandidateRequest(params: {
  request: RegistrationRequestRecord;
  approverUid: string;
  approverName: string;
  assignedUnion?: string;
  assignedWard?: string;
}): Promise<void> {
  const { userPatch, requestPatch } = computeApprovalPatch({
    applicantUid: params.request.uid,
    approverUid: params.approverUid,
    assignedUnion: params.assignedUnion || params.request.union,
    assignedWard: params.assignedWard || params.request.ward,
  });

  try {
    await setDoc(doc(db, 'users', params.request.uid), { uid: params.request.uid, email: params.request.email || '', name: params.request.name || '', phone: params.request.phone || '', post: params.request.post || '', union: params.request.union || '', ward: params.request.ward || '', candidateId: params.request.uid, ownerAdminId: params.request.uid, permissions: EMPTY_PERMISSIONS,
      ...userPatch,
      approvedAt: serverTimestamp(), updatedAt: serverTimestamp() }, { merge: true });
    if (params.request.source !== 'user_fallback') {
      try {
        await updateDoc(doc(db, 'registrationRequests', params.request.id), {
          ...requestPatch,
          reviewedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (reqErr) {
        if (!isNotFoundFirestoreError(reqErr)) throw reqErr;
      }
    }
    await logActivity(
      params.approverUid,
      params.approverName,
      `প্রার্থী (অ্যাডমিন) অনুমোদিত হয়েছে: ${params.request.name}`,
      'approval',
      `users/${params.request.uid}`,
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `registrationRequests/${params.request.id}`);
  }
}

export async function superAdminRejectCandidateRequest(params: {
  request: RegistrationRequestRecord;
  approverUid: string;
  approverName: string;
  reviewNote?: string;
}): Promise<void> {
  const { userPatch, requestPatch } = computeRejectionPatch(params.approverUid, params.reviewNote);

  try {
    await setDoc(doc(db, 'users', params.request.uid), { uid: params.request.uid, email: params.request.email || '', name: params.request.name || '', phone: params.request.phone || '', post: params.request.post || '', union: params.request.union || '', ward: params.request.ward || '', candidateId: params.request.uid, ownerAdminId: params.request.uid, permissions: EMPTY_PERMISSIONS,
      ...userPatch,
      approvedAt: serverTimestamp(), updatedAt: serverTimestamp() }, { merge: true });
    if (params.request.source !== 'user_fallback') {
      try {
        await updateDoc(doc(db, 'registrationRequests', params.request.id), {
          ...requestPatch,
          reviewedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (reqErr) {
        if (!isNotFoundFirestoreError(reqErr)) throw reqErr;
      }
    }
    await logActivity(
      params.approverUid,
      params.approverName,
      `প্রার্থী (অ্যাডমিন) আবেদন বাতিল হয়েছে: ${params.request.name}`,
      'approval',
      `users/${params.request.uid}`,
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `registrationRequests/${params.request.id}`);
  }
}

export async function adminFetchAllOrders(): Promise<VideoOrder[]> {
  try {
    const snap = await getDocs(query(collection(db, 'orders'), limit(200)));
    const rows = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<VideoOrder, 'id'>) }));
    return sortNewestFirst(rows);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'orders');
  }
}

export function subscribeAllOrders(
  onData: (rows: VideoOrder[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  return onSnapshot(
    query(collection(db, 'orders'), limit(200)),
    (snap) => {
      const rows = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<VideoOrder, 'id'>) }));
      onData(sortNewestFirst(rows));
    },
    (err) => {
      console.error('subscribeAllOrders error:', err);
      onError?.(formatReadableError(err, 'ভিডিও অর্ডার লোড করা যায়নি।'));
    },
  );
}

export function subscribeAllPosterOrders(
  onData: (rows: PosterOrderRecord[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  return onSnapshot(
    query(collection(db, 'posterOrders'), limit(200)),
    (snap) => {
      const rows = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PosterOrderRecord, 'id'>) }));
      onData(sortNewestFirst(rows));
    },
    (err) => {
      console.error('subscribeAllPosterOrders error:', err);
      onError?.(formatReadableError(err, 'পোস্টার অর্ডার লোড করা যায়নি।'));
    },
  );
}

export function subscribeAllPayments(
  onData: (rows: PaymentRecord[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  return onSnapshot(
    query(collection(db, 'payments'), limit(300)),
    (snap) => {
      const rows = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PaymentRecord, 'id'>) }));
      onData(sortNewestFirst(rows));
    },
    (err) => {
      console.error('subscribeAllPayments error:', err);
      onError?.(formatReadableError(err, 'পেমেন্ট তথ্য লোড করা যায়নি।'));
    },
  );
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
    const snap = await getDocs(query(collection(db, 'activityLogs'), limit(80)));
    const rows = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ActivityLogRecord, 'id'>) }));
    return sortNewestFirst(rows);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'activityLogs');
  }
}

export async function adminDeleteDoc(
  colName: string,
  docId: string,
  auditMeta?: { actorUid: string; actorName: string; action: string },
): Promise<void> {
  try {
    await deleteDoc(doc(db, colName, docId));
    if (auditMeta) {
      await logActivity(
        auditMeta.actorUid,
        auditMeta.actorName,
        auditMeta.action,
        'admin_delete',
        `${colName}/${docId}`,
      );
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${colName}/${docId}`);
  }
}

// ===== DELIVERED CAMPAIGN VIDEOS (Super Admin uploads/replaces, Candidate Admin toggles ON/OFF, Worker views ON only) =====
export async function superAdminUploadCandidateVideo(params: {
  existingId?: string;
  candidateId: string;
  orderId?: string;
  title: string;
  videoUrl: string;
  thumbnailUrl?: string;
  description?: string;
  uploadedByUid: string;
}): Promise<string> {
  const id = params.existingId || newDocId('cv');
  const payload = {
    candidateId: params.candidateId,
    ownerAdminId: params.candidateId,
    orderId: (params.orderId ?? '').slice(0, 128),
    title: params.title.trim().slice(0, 140),
    videoUrl: params.videoUrl.trim().slice(0, 500),
    thumbnailUrl: (params.thumbnailUrl ?? '').trim().slice(0, 500),
    description: (params.description ?? '').trim().slice(0, 500),
    visibleToWorkers: false,
    uploadedByUid: params.uploadedByUid,
    updatedAt: serverTimestamp(),
  };
  try {
    if (params.existingId) {
      await updateDoc(doc(db, 'candidateVideos', id), {
        title: payload.title,
        videoUrl: payload.videoUrl,
        thumbnailUrl: payload.thumbnailUrl,
        description: payload.description,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'candidateVideos', id), { ...payload, createdAt: serverTimestamp() });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `candidateVideos/${id}`);
  }
}

export async function superAdminFetchAllCandidateVideos(): Promise<CandidateVideoRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'candidateVideos'), limit(200)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CandidateVideoRecord, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'candidateVideos');
  }
}

export async function fetchCandidateVideos(candidateId: string, onlyVisible = false): Promise<CandidateVideoRecord[]> {
  try {
    const q = onlyVisible
      ? query(
          collection(db, 'candidateVideos'),
          where('candidateId', '==', candidateId),
          where('visibleToWorkers', '==', true),
          limit(100),
        )
      : query(collection(db, 'candidateVideos'), where('candidateId', '==', candidateId), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CandidateVideoRecord, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'candidateVideos');
  }
}

export async function toggleCandidateVideoVisibility(videoId: string, visibleToWorkers: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'candidateVideos', videoId), {
      visibleToWorkers,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `candidateVideos/${videoId}`);
  }
}

// ===== POSTER ORDERS (Candidate Admin orders, Super Admin delivers final poster design) =====
export async function submitPosterOrder(params: {
  candidateId: string;
  candidateName: string;
  quantity: string;
  sizeType: string;
  notes?: string;
  contactPhone: string;
}): Promise<string> {
  const id = newDocId('po');
  try {
    await setDoc(doc(db, 'posterOrders', id), {
      candidateId: params.candidateId,
      ownerAdminId: params.candidateId,
      candidateName: params.candidateName.trim().slice(0, 120),
      quantity: params.quantity.trim().slice(0, 40),
      sizeType: params.sizeType.trim().slice(0, 80),
      notes: (params.notes ?? '').trim().slice(0, 600),
      contactPhone: params.contactPhone.trim().slice(0, 24),
      status: 'pending' as PosterOrderStatus,
      finalDesignUrl: '',
      designTitle: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `posterOrders/${id}`);
  }
}

export async function fetchCandidatePosterOrders(candidateId: string): Promise<PosterOrderRecord[]> {
  try {
    const q = query(collection(db, 'posterOrders'), where('candidateId', '==', candidateId), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PosterOrderRecord, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'posterOrders');
  }
}

export async function superAdminFetchAllPosterOrders(): Promise<PosterOrderRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'posterOrders'), limit(200)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PosterOrderRecord, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'posterOrders');
  }
}

export async function superAdminUpdatePosterOrder(
  orderId: string,
  patch: Partial<Pick<PosterOrderRecord, 'status' | 'finalDesignUrl' | 'designTitle'>>,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'posterOrders', orderId), { ...patch, updatedAt: serverTimestamp() });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `posterOrders/${orderId}`);
  }
}

// ===== WORKER DAILY TASKS =====
export async function addWorkerTask(
  candidateId: string,
  t: Omit<WorkerTaskRecord, 'id' | 'candidateId' | 'ownerAdminId' | 'status' | 'createdAt' | 'updatedAt'>,
): Promise<string> {
  const id = newDocId('tk');
  try {
    await setDoc(doc(db, 'workerTasks', id), {
      candidateId,
      ownerAdminId: candidateId,
      assignedWorkerUid: (t.assignedWorkerUid ?? '').slice(0, 128),
      assignedWorkerName: (t.assignedWorkerName ?? 'সকল কর্মী').trim().slice(0, 120),
      title: t.title.trim().slice(0, 160),
      area: (t.area ?? '').trim().slice(0, 140),
      dueDate: t.dueDate.slice(0, 30),
      instructions: (t.instructions ?? '').trim().slice(0, 500),
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `workerTasks/${id}`);
  }
}

export async function completeWorkerTask(taskId: string, completedByUid: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'workerTasks', taskId), {
      status: 'completed',
      completedByUid,
      completedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `workerTasks/${taskId}`);
  }
}

// ===== ELECTION-DAY CENTER TURNOUT & LIVE RESULTS =====
export async function upsertCenterReport(
  candidateId: string,
  report: Omit<CenterReportRecord, 'id' | 'candidateId' | 'ownerAdminId' | 'createdAt' | 'updatedAt'> & { id?: string },
): Promise<string> {
  const slug = report.centerName.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || 'center';
  const id = report.id || `cr-${candidateId.slice(0, 20)}-${slug}-${Date.now().toString(36)}`;
  try {
    await setDoc(
      doc(db, 'centerReports', id),
      {
        candidateId,
        ownerAdminId: candidateId,
        centerName: report.centerName.trim().slice(0, 140),
        ward: (report.ward ?? '').trim().slice(0, 30),
        totalVoters: Math.max(0, Number(report.totalVoters) || 0),
        votesCast: Math.max(0, Number(report.votesCast) || 0),
        myVotes: Math.max(0, Number(report.myVotes) || 0),
        opponentVotes: Math.max(0, Number(report.opponentVotes) || 0),
        otherVotes: Math.max(0, Number(report.otherVotes) || 0),
        updatedByUid: (report.updatedByUid ?? candidateId).slice(0, 128),
        updatedByName: (report.updatedByName ?? '').trim().slice(0, 120),
        ...(report.id ? {} : { createdAt: serverTimestamp() }),
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `centerReports/${id}`);
  }
}

// ===== NOTICE BOARD (Global for Candidate Admins + Candidate-scoped for own Workers) =====
export async function postNotice(params: {
  scope: 'global' | 'candidate';
  candidateId?: string;
  authorUid: string;
  authorName: string;
  title: string;
  body: string;
}): Promise<string> {
  const id = newDocId('nt');
  try {
    await setDoc(doc(db, 'notices', id), {
      scope: params.scope,
      candidateId: params.scope === 'candidate' ? (params.candidateId ?? params.authorUid) : '',
      ownerAdminId: params.scope === 'candidate' ? (params.candidateId ?? params.authorUid) : '',
      authorUid: params.authorUid,
      authorName: params.authorName.trim().slice(0, 120),
      title: params.title.trim().slice(0, 140),
      body: params.body.trim().slice(0, 1000),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `notices/${id}`);
  }
}

export async function fetchGlobalNotices(): Promise<NoticeRecord[]> {
  try {
    const q = query(collection(db, 'notices'), where('scope', '==', 'global'), limit(40));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<NoticeRecord, 'id'>) }));
  } catch {
    return [];
  }
}

export async function fetchCandidateNotices(candidateId: string): Promise<NoticeRecord[]> {
  try {
    const q = query(collection(db, 'notices'), where('candidateId', '==', candidateId), limit(60));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<NoticeRecord, 'id'>) }));
  } catch {
    return [];
  }
}

// ===== PAYMENT HISAB (Super Admin writes/updates; Candidate Admin reads own ONLY; Workers blocked) =====
export async function superAdminUpsertPayment(params: {
  existingId?: string;
  candidateId: string;
  orderId?: string;
  orderType: PaymentOrderType;
  title: string;
  totalAmount: number;
  paidAmount: number;
  paymentDate: string;
  paymentMethod: PaymentMethod;
  note?: string;
}): Promise<string> {
  const id = params.existingId || newDocId('pay');
  const totalAmount = Math.max(0, Number(params.totalAmount) || 0);
  const paidAmount = Math.max(0, Number(params.paidAmount) || 0);
  const dueAmount = Math.max(0, totalAmount - paidAmount);
  const payload = {
    candidateId: params.candidateId,
    ownerAdminId: params.candidateId,
    orderId: (params.orderId ?? '').slice(0, 128),
    orderType: params.orderType,
    title: params.title.trim().slice(0, 160),
    totalAmount,
    paidAmount,
    dueAmount,
    paymentDate: params.paymentDate.slice(0, 30),
    paymentMethod: params.paymentMethod,
    note: (params.note ?? '').trim().slice(0, 400),
    updatedAt: serverTimestamp(),
  };
  try {
    if (params.existingId) {
      await updateDoc(doc(db, 'payments', id), payload);
    } else {
      await setDoc(doc(db, 'payments', id), { ...payload, createdAt: serverTimestamp() });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `payments/${id}`);
  }
}

export async function superAdminFetchAllPayments(): Promise<PaymentRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'payments'), limit(300)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PaymentRecord, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'payments');
  }
}

export async function fetchCandidatePayments(candidateId: string): Promise<PaymentRecord[]> {
  try {
    const q = query(collection(db, 'payments'), where('candidateId', '==', candidateId), limit(150));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PaymentRecord, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'payments');
  }
}

// ===== SAFE OFFLINE QUEUE FLUSH (Auto-sync when internet returns) =====
export async function flushOfflineQueue(): Promise<{ synced: number; remaining: number }> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { synced: 0, remaining: readOfflineQueue().length };
  }
  const items = readOfflineQueue();
  let synced = 0;

  for (const item of items) {
    try {
      if (item.kind === 'voter') {
        await addVoter(
          item.candidateId,
          item.payload as unknown as Omit<VoterRecord, 'id' | 'ownerUid' | 'createdAt' | 'updatedAt'>,
          item.actorUid,
        );
      } else if (item.kind === 'movement') {
        await addMovement(
          item.candidateId,
          item.payload as unknown as Omit<MovementRecord, 'id' | 'ownerUid' | 'createdAt' | 'updatedAt'>,
          item.actorUid,
        );
      } else if (item.kind === 'centerReport') {
        await upsertCenterReport(
          item.candidateId,
          item.payload as unknown as Omit<CenterReportRecord, 'id' | 'candidateId' | 'ownerAdminId' | 'createdAt' | 'updatedAt'> & { id?: string },
        );
      }
      removeOfflineItem(item.id);
      synced += 1;
    } catch (err) {
      if (isLikelyNetworkError(err)) {
        break;
      }
      // Drop permanently malformed/rejected entries to prevent blocking queue forever
      removeOfflineItem(item.id);
    }
  }

  return { synced, remaining: readOfflineQueue().length };
}

// ===== SUPER ADMIN FULL BACKUP EXPORT HELPER =====
export async function superAdminFetchBackupSnapshot(): Promise<{
  voters: Record<string, unknown>[];
  ledgers: Record<string, unknown>[];
  promises: Record<string, unknown>[];
  centerReports: Record<string, unknown>[];
  movements: Record<string, unknown>[];
  workers: Record<string, unknown>[];
  tasks: Record<string, unknown>[];
  payments: Record<string, unknown>[];
  orders: Record<string, unknown>[];
  posterOrders: Record<string, unknown>[];
}> {
  const safeList = async (colName: string, cap = 500) => {
    try {
      const snap = await getDocs(query(collection(db, colName), limit(cap)));
      return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }));
    } catch {
      return [];
    }
  };
  const [voters, ledgers, promises, centerReports, movements, workers, tasks, payments, orders, posterOrders] =
    await Promise.all([
      safeList('voters', 500),
      safeList('ledgers', 500),
      safeList('promises', 500),
      safeList('centerReports', 300),
      safeList('movements', 500),
      safeList('users', 300),
      safeList('workerTasks', 300),
      safeList('payments', 300),
      safeList('orders', 300),
      safeList('posterOrders', 300),
    ]);
  return { voters, ledgers, promises, centerReports, movements, workers, tasks, payments, orders, posterOrders };
}
