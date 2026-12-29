import {
  BRAND_INFO,
  type AccountStatus,
  type AppView,
  type FeatureKey,
  type RequestedRole,
  type UserPermissions,
  type UserRole,
  type VoterRecord,
} from '../types/app';

const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];

export function toBengaliDigits(value: string | number): string {
  return String(value).replace(/\d/g, (d) => BN_DIGITS[Number(d)] ?? d);
}

export function formatBengaliNumber(num: number): string {
  return toBengaliDigits(Math.round(num).toLocaleString('en-US'));
}

export const EMPTY_PERMISSIONS: UserPermissions = {
  video: false,
  slip: false,
  counter: false,
  para: false,
  design: false,
  idcard: false,
  promise: false,
  map: false,
  guide: false,
  khata: false,
  posts: false,
  song: false,
};

export const ALL_PERMISSIONS: UserPermissions = {
  video: true,
  slip: true,
  counter: true,
  para: true,
  design: true,
  idcard: true,
  promise: true,
  map: true,
  guide: true,
  khata: true,
  posts: true,
  song: true,
};

export const WORKER_DEFAULT_PERMISSIONS: UserPermissions = {
  video: false,
  slip: true,
  counter: true,
  para: true,
  design: false,
  idcard: true,
  promise: false,
  map: true,
  guide: true,
  khata: false,
  posts: false,
  song: false,
};

export interface RoleCheckSubject {
  uid?: string;
  email?: string;
  role: UserRole | string;
  status: AccountStatus | string;
  candidateId?: string;
  ownerAdminId?: string;
  permissions?: Partial<UserPermissions>;
}

export function isMasterAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  const n = email.trim().toLowerCase(); return (BRAND_INFO.adminEmails ?? [BRAND_INFO.adminEmail]).some((e) => n === e.trim().toLowerCase());
}

export function getEffectiveRole(profile: RoleCheckSubject | null | undefined): UserRole {
  if (!profile) return 'user';
  if (isMasterAdminEmail(profile.email)) return 'super_admin';
  if (profile.role === 'super_admin') return 'super_admin';
  if (profile.role === 'admin') return 'admin';
  if (profile.role === 'worker') return 'worker';
  return 'user';
}

export function isSuperAdminUser(profile: RoleCheckSubject | null | undefined): boolean {
  if (!profile) return false;
  return getEffectiveRole(profile) === 'super_admin';
}

export function isApprovedUser(profile: RoleCheckSubject | null | undefined): boolean {
  if (!profile) return false;
  if (isSuperAdminUser(profile)) return true;
  return profile.status === 'approved';
}

export function isApprovedAdmin(profile: RoleCheckSubject | null | undefined): boolean {
  if (!profile) return false;
  if (isSuperAdminUser(profile)) return true;
  return profile.role === 'admin' && profile.status === 'approved';
}

export function isApprovedWorker(profile: RoleCheckSubject | null | undefined): boolean {
  if (!profile) return false;
  return profile.role === 'worker' && profile.status === 'approved';
}

/**
 * Resolves the tenant isolation key (candidateId / ownerAdminId) for any signed-in profile.
 * - For a Candidate Admin: returns their own uid (or explicit candidateId).
 * - For a Field Worker: returns their owning Candidate Admin's uid (candidateId || ownerAdminId).
 */
export function getTenantCandidateId(profile: RoleCheckSubject | null | undefined): string {
  if (!profile) return '';
  if (profile.role === 'worker') {
    return profile.candidateId || profile.ownerAdminId || '';
  }
  return profile.candidateId || profile.ownerAdminId || profile.uid || '';
}

/**
 * Checks whether a signed-in user may access a document belonging to targetCandidateId.
 * Strict multi-tenant isolation: Candidate Admins and Workers can ONLY access their own candidateId.
 */
export function canAccessCandidateData(
  profile: RoleCheckSubject | null | undefined,
  targetCandidateId: string,
): boolean {
  if (!profile || !targetCandidateId) return false;
  if (isSuperAdminUser(profile)) return true;
  if (profile.status !== 'approved') return false;
  const tenantId = getTenantCandidateId(profile);
  return Boolean(tenantId) && tenantId === targetCandidateId;
}

export function getRoleLabelBn(role: UserRole | RequestedRole | string | undefined): string {
  switch (role) {
    case 'super_admin':
      return 'সুপার অ্যাডমিন';
    case 'admin':
      return 'প্রার্থী (অ্যাডমিন)';
    case 'worker':
      return 'মাঠ পর্যায়ের কর্মী';
    default:
      return 'প্রার্থী (অনুমোদনের অপেক্ষায়)';
  }
}

export function getStatusLabelBn(status: AccountStatus | 'rejected' | string | undefined): string {
  switch (status) {
    case 'approved':
      return 'অনুমোদিত';
    case 'pending':
      return 'অনুমোদনের অপেক্ষায়';
    case 'rejected':
      return 'বাতিল হয়েছে';
    case 'suspended':
      return 'স্থগিত';
    default:
      return 'অজানা';
  }
}

export function canAccessView(
  profile: RoleCheckSubject | null | undefined,
  view: AppView,
): boolean {
  if (view === 'home' || view === 'account' || view === 'tools' || view === 'guide' || view === 'song') {
    return true;
  }
  if (!profile) return false;
  if (view === 'admin') return isSuperAdminUser(profile);
  if (view === 'admin_panel') return isApprovedAdmin(profile) && !isSuperAdminUser(profile);
  if (view === 'worker_dashboard') return isApprovedWorker(profile);

  // Tool views require approved status + feature permission (super_admin always allowed)
  if (!isApprovedUser(profile)) return false;
  const featureViews: FeatureKey[] = [
    'slip',
    'counter',
    'para',
    'design',
    'idcard',
    'promise',
    'map',
    'khata',
    'posts',
    'song',
  ];
  if (featureViews.includes(view as FeatureKey)) {
    return hasFeaturePermission(profile, view as FeatureKey);
  }
  return false;
}

/**
 * Computes Firestore patches when Super Admin approves a Candidate Admin registration request.
 * Never grants super_admin; always assigns candidateId = ownerAdminId = applicantUid.
 */
export function computeApprovalPatch(params: {
  applicantUid: string;
  approverUid: string;
  assignedUnion?: string;
  assignedWard?: string;
}): {
  userPatch: {
    role: 'admin';
    status: 'approved';
    candidateId: string;
    ownerAdminId: string;
    approvedBy: string;
    permissions: UserPermissions;
    assignedUnion?: string;
    assignedWard?: string;
  };
  requestPatch: {
    status: 'approved';
    reviewedBy: string;
  };
} {
  const userPatch: {
    role: 'admin';
    status: 'approved';
    candidateId: string;
    ownerAdminId: string;
    approvedBy: string;
    permissions: UserPermissions;
    assignedUnion?: string;
    assignedWard?: string;
  } = {
    role: 'admin',
    status: 'approved',
    candidateId: params.applicantUid,
    ownerAdminId: params.applicantUid,
    approvedBy: params.approverUid,
    permissions: { ...ALL_PERMISSIONS },
  };

  if (params.assignedUnion?.trim()) {
    userPatch.assignedUnion = params.assignedUnion.trim().slice(0, 120);
  }
  if (params.assignedWard?.trim()) {
    userPatch.assignedWard = params.assignedWard.trim().slice(0, 30);
  }

  return {
    userPatch,
    requestPatch: {
      status: 'approved',
      reviewedBy: params.approverUid,
    },
  };
}

/**
 * Safely converts Firestore Timestamp, { seconds, nanoseconds }, ISO string, Date, or epoch number
 * into epoch milliseconds (0 if missing/invalid). Avoids orderBy type-mismatch issues on mixed data.
 */
export function toSortableTimestampMs(value: unknown): number {
  if (!value) return 0;
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : 0;
  }
  if (value instanceof Date) {
    const ms = value.getTime();
    return Number.isFinite(ms) ? ms : 0;
  }
  if (typeof value === 'object') {
    const obj = value as { toMillis?: () => number; toDate?: () => Date; seconds?: number; _seconds?: number };
    if (typeof obj.toMillis === 'function') {
      const ms = obj.toMillis();
      return Number.isFinite(ms) ? ms : 0;
    }
    if (typeof obj.toDate === 'function') {
      const ms = obj.toDate().getTime();
      return Number.isFinite(ms) ? ms : 0;
    }
    const sec = typeof obj.seconds === 'number' ? obj.seconds : typeof obj._seconds === 'number' ? obj._seconds : undefined;
    if (sec !== undefined && Number.isFinite(sec)) {
      return sec * 1000;
    }
    return 0;
  }
  if (typeof value === 'string') {
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

export function formatRequestDateBn(value: unknown): string {
  const ms = toSortableTimestampMs(value);
  if (!ms) return 'তারিখ অজানা';
  try {
    const date = new Date(ms);
    return date.toLocaleString('bn-BD', {
      timeZone: 'Asia/Dhaka',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return new Date(ms).toLocaleDateString('en-GB');
  }
}

/**
 * Merges live registrationRequests with any pending non-super-admin accounts from users collection.
 * Dedupes by uid, backfills missing location/contact fields from users, and sorts newest-first.
 */
export function mergePendingRegistrations<
  TReq extends {
    id: string;
    uid: string;
    name?: string;
    email?: string;
    phone?: string;
    post?: string;
    union?: string;
    ward?: string;
    upazila?: string;
    district?: string;
    requestedRole?: string;
    status: string;
    createdAt?: unknown;
    updatedAt?: unknown;
    source?: 'request' | 'user_fallback';
  },
  TUser extends {
    uid: string;
    name?: string;
    email?: string;
    phone?: string;
    post?: string;
    union?: string;
    ward?: string;
    upazila?: string;
    district?: string;
    role: string;
    status: string;
    createdAt?: unknown;
    updatedAt?: unknown;
  },
>(requests: TReq[], users: TUser[]): { allRequests: TReq[]; pendingRequests: TReq[] } {
  const userByUid = new Map<string, TUser>();
  for (const u of users) {
    if (u?.uid) userByUid.set(u.uid, u);
  }

  const seenUids = new Set<string>();
  const merged: TReq[] = [];

  for (const req of requests) {
    if (!req?.id) continue;
    const u = req.uid ? userByUid.get(req.uid) : undefined;
    if (req.uid) seenUids.add(req.uid);
    merged.push({
      ...req,
      name: req.name || u?.name || 'অজানা প্রার্থী',
      email: req.email || u?.email || '',
      phone: req.phone || u?.phone || '',
      post: req.post || u?.post || '',
      union: req.union || u?.union || '',
      ward: req.ward || u?.ward || '',
      upazila: req.upazila || u?.upazila || '',
      district: req.district || u?.district || '',
      createdAt: req.createdAt ?? u?.createdAt,
      updatedAt: req.updatedAt ?? u?.updatedAt,
      source: 'request',
    });
  }

  for (const u of users) {
    if (!u?.uid || seenUids.has(u.uid)) continue;
    if (isMasterAdminEmail(u.email) || u.role === 'super_admin' || u.role === 'worker') continue;
    if (u.status !== 'pending') continue;
    merged.push({
      id: `req-${u.uid}`,
      uid: u.uid,
      name: u.name || 'অজানা প্রার্থী',
      email: u.email || '',
      phone: u.phone || '',
      post: u.post || '',
      union: u.union || '',
      ward: u.ward || '',
      upazila: u.upazila || '',
      district: u.district || '',
      requestedRole: 'admin',
      status: 'pending',
      createdAt: u.createdAt,
      updatedAt: u.updatedAt,
      source: 'user_fallback',
    } as TReq);
  }

  merged.sort((a, b) => toSortableTimestampMs(b.createdAt) - toSortableTimestampMs(a.createdAt));
  return {
    allRequests: merged,
    pendingRequests: merged.filter((r) => r.status === 'pending'),
  };
}

export function computeRejectionPatch(approverUid: string, reviewNote?: string): {
  userPatch: {
    role: 'user';
    status: 'rejected';
    approvedBy: string;
    permissions: UserPermissions;
  };
  requestPatch: {
    status: 'rejected';
    reviewedBy: string;
    reviewNote: string;
  };
} {
  return {
    userPatch: {
      role: 'user',
      status: 'rejected',
      approvedBy: approverUid,
      permissions: { ...EMPTY_PERMISSIONS },
    },
    requestPatch: {
      status: 'rejected',
      reviewedBy: approverUid,
      reviewNote: (reviewNote ?? '').trim().slice(0, 300),
    },
  };
}

export function buildWorkerLoginEmail(phoneOrEmail: string): string {
  const raw = phoneOrEmail.trim().toLowerCase();
  if (raw.includes('@')) return raw;
  const digits = raw.replace(/\D/g, '');
  return `w${digits}@worker.votermath.app`;
}

export function isSyntheticWorkerEmail(email?: string | null): boolean {
  if (!email) return false;
  return /^w[0-9]+@worker\.votermath\.app$/i.test(email.trim());
}

export function getCooldownRemainingSeconds(
  lastTimestampMs: number,
  cooldownMs: number,
  nowMs: number = Date.now(),
): number {
  if (!Number.isFinite(lastTimestampMs) || lastTimestampMs <= 0 || cooldownMs <= 0) return 0;
  const remainingMs = lastTimestampMs + cooldownMs - nowMs;
  return remainingMs > 0 ? Math.ceil(remainingMs / 1000) : 0;
}

export function hasFeaturePermission(
  profile: RoleCheckSubject | null | undefined,
  feature: FeatureKey,
): boolean {
  if (!profile) return false;
  if (isSuperAdminUser(profile)) return true;
  if (profile.status !== 'approved') return false;
  if (profile.role === 'admin') return true;
  return Boolean(profile.permissions?.[feature]);
}

export interface ElectionMilestone {
  id: string;
  label: string;
  dateLabelBn: string;
  isoDate: string; // YYYY-MM-DD in Asia/Dhaka (+06:00)
}

export const UP_ELECTION_MILESTONES: ElectionMilestone[] = [
  { id: 'nomination', label: 'মনোনয়নপত্র জমা', dateLabelBn: '২২ ডিসেম্বর ২০২৬', isoDate: '2026-12-22' },
  { id: 'appeal', label: 'আপিলের শেষ দিন', dateLabelBn: '৩০ ডিসেম্বর ২০২৬', isoDate: '2026-12-30' },
  { id: 'symbol', label: 'প্রতীক বরাদ্দ', dateLabelBn: '৪ জানুয়ারি ২০২৭', isoDate: '2027-01-04' },
  { id: 'vote1', label: '১ম ধাপের ভোট', dateLabelBn: '২১ জানুয়ারি ২০২৭', isoDate: '2027-01-21' },
];

export function getDhakaDaysRemaining(isoDate: string, now: Date = new Date()): number {
  const targetMs = new Date(`${isoDate}T00:00:00+06:00`).getTime();
  const dhakaNowStr = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' });
  const todayMs = new Date(`${dhakaNowStr}T00:00:00+06:00`).getTime();
  const diffDays = Math.ceil((targetMs - todayMs) / (1000 * 60 * 60 * 24));
  return diffDays;
}

export function getDhakaNowLabel(now: Date = new Date()): string {
  return now.toLocaleString('bn-BD', {
    timeZone: 'Asia/Dhaka',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function calculateWinTarget(
  totalVoters: number,
  turnoutPercent: number,
  candidatesCount = 2,
): { expectedVotes: number; winTarget: number; safeTarget: number } {
  const safeTotal = Math.max(0, Number.isFinite(totalVoters) ? Math.floor(totalVoters) : 0);
  const safeTurnout = Math.min(100, Math.max(10, Number.isFinite(turnoutPercent) ? turnoutPercent : 70));
  const expectedVotes = Math.round((safeTotal * safeTurnout) / 100);
  const divisor = Math.max(2, Math.floor(candidatesCount));
  // For 2-way race: 50% + 1. For multi-way race: plurality cushion ~ (1/n)*1.12 capped at 50%+1
  const winTarget =
    divisor === 2
      ? expectedVotes === 0
        ? 0
        : Math.floor(expectedVotes / 2) + 1
      : Math.min(Math.floor(expectedVotes / 2) + 1, Math.ceil((expectedVotes / divisor) * 1.15) + 1);
  const safeTarget = Math.min(expectedVotes, Math.ceil(winTarget * 1.08));
  return { expectedVotes, winTarget, safeTarget };
}

export interface VoterSummary {
  total: number;
  mine: number;
  thinking: number;
  opponent: number;
  hard: number;
  away: number;
  voted: number;
  minePercent: number;
  votedPercent: number;
}

export function summarizeVoters(voters: Pick<VoterRecord, 'stance' | 'voted'>[]): VoterSummary {
  const total = voters.length;
  let mine = 0;
  let thinking = 0;
  let opponent = 0;
  let hard = 0;
  let away = 0;
  let voted = 0;

  for (const v of voters) {
    if (v.stance === 'mine') mine += 1;
    else if (v.stance === 'thinking') thinking += 1;
    else if (v.stance === 'opponent') opponent += 1;
    else if (v.stance === 'hard') hard += 1;
    else if (v.stance === 'away') away += 1;
    if (v.voted) voted += 1;
  }

  return {
    total,
    mine,
    thinking,
    opponent,
    hard,
    away,
    voted,
    minePercent: total > 0 ? Math.round((mine / total) * 100) : 0,
    votedPercent: total > 0 ? Math.round((voted / total) * 100) : 0,
  };
}

export interface ImportedVoterCandidate {
  name: string;
  voterNo: string;
  center: string;
  ward: string;
  house: string;
  para: string;
  phone: string;
  guardian: string;
}

export interface VoterImportResult {
  valid: ImportedVoterCandidate[];
  errors: Array<{ row: number; reason: string }>;
}

function pickRowValue(row: Record<string, unknown>, keys: string[]): string {
  for (const k of keys) {
    const direct = row[k];
    if (direct !== undefined && direct !== null && String(direct).trim() !== '') {
      return String(direct).trim();
    }
  }
  const lowered = new Map<string, string>();
  for (const [rk, rv] of Object.entries(row)) {
    if (rv !== undefined && rv !== null && String(rv).trim() !== '') {
      lowered.set(rk.trim().toLowerCase(), String(rv).trim());
    }
  }
  for (const k of keys) {
    const val = lowered.get(k.trim().toLowerCase());
    if (val) return val;
  }
  return '';
}

export function validateImportedVoterRows(rows: Record<string, unknown>[]): VoterImportResult {
  const valid: ImportedVoterCandidate[] = [];
  const errors: Array<{ row: number; reason: string }> = [];

  rows.forEach((raw, idx) => {
    const rowNo = idx + 2; // 1-based header + data row
    const name = pickRowValue(raw, ['name', 'voter_name', 'নাম', 'ভোটারের নাম']);
    if (!name || name.length < 2) {
      errors.push({ row: rowNo, reason: 'ভোটারের নাম খালি বা খুবই ছোট।' });
      return;
    }
    const phone = pickRowValue(raw, ['mobile', 'phone', 'মোবাইল', 'ফোন']);
    if (phone && !validateBanglaPhone(phone)) {
      errors.push({ row: rowNo, reason: `ভুল মোবাইল নম্বর (${phone}) — নম্বর ছাড়া বাকি তথ্য গ্রহণ করা যাবে না।` });
      return;
    }
    const area = pickRowValue(raw, ['area', 'para', 'এলাকা', 'পাড়া', 'গ্রাম']);
    const house = pickRowValue(raw, ['house', 'বাড়ি', 'বাড়ির নাম', 'house/area']);
    valid.push({
      name: name.slice(0, 120),
      voterNo: pickRowValue(raw, ['serial', 'voterNo', 'voter_no', 'sl', 'ক্রমিক', 'ভোটার নম্বর']).slice(0, 60),
      center: pickRowValue(raw, ['center', 'polling_center', 'কেন্দ্র', 'ভোটকেন্দ্র', 'ভোট কেন্দ্র']).slice(0, 140),
      ward: pickRowValue(raw, ['ward', 'ওয়ার্ড']).slice(0, 30),
      house: house.slice(0, 100),
      para: (area || house || 'সাধারণ এলাকা').slice(0, 100),
      phone: phone.slice(0, 24),
      guardian: pickRowValue(raw, ['guardian', 'father', 'পিতা', 'পিতা/স্বামী', 'স্বামী']).slice(0, 120),
    });
  });

  return { valid, errors };
}

export interface CenterAggregateTotals {
  totalCenters: number;
  totalVoters: number;
  votesCast: number;
  remainingVoters: number;
  turnoutPercent: number;
  myVotes: number;
  opponentVotes: number;
  otherVotes: number;
  margin: number; // positive = leading, negative = trailing
}

export function computeCenterTotals(
  centers: Array<{
    totalVoters: number;
    votesCast: number;
    myVotes: number;
    opponentVotes: number;
    otherVotes?: number;
  }>,
): CenterAggregateTotals {
  let totalVoters = 0;
  let votesCast = 0;
  let myVotes = 0;
  let opponentVotes = 0;
  let otherVotes = 0;

  for (const c of centers) {
    totalVoters += Math.max(0, Number(c.totalVoters) || 0);
    votesCast += Math.max(0, Number(c.votesCast) || 0);
    myVotes += Math.max(0, Number(c.myVotes) || 0);
    opponentVotes += Math.max(0, Number(c.opponentVotes) || 0);
    otherVotes += Math.max(0, Number(c.otherVotes) || 0);
  }

  return {
    totalCenters: centers.length,
    totalVoters,
    votesCast,
    remainingVoters: Math.max(0, totalVoters - votesCast),
    turnoutPercent: totalVoters > 0 ? Math.min(100, Math.round((votesCast / totalVoters) * 1000) / 10) : 0,
    myVotes,
    opponentVotes,
    otherVotes,
    margin: myVotes - opponentVotes,
  };
}

export function computeBudgetSummary(
  budgetLimit: number,
  expenses: Array<{ amount?: number; subtitle?: string }>,
): {
  budgetLimit: number;
  totalExpense: number;
  balance: number;
  byCategory: Array<{ category: string; amount: number }>;
} {
  const safeLimit = Math.max(0, Number(budgetLimit) || 0);
  let totalExpense = 0;
  const map = new Map<string, number>();

  for (const e of expenses) {
    const amt = Math.max(0, Number(e.amount) || 0);
    totalExpense += amt;
    const cat = (e.subtitle || 'অন্যান্য').trim() || 'অন্যান্য';
    map.set(cat, (map.get(cat) || 0) + amt);
  }

  return {
    budgetLimit: safeLimit,
    totalExpense,
    balance: safeLimit - totalExpense,
    byCategory: [...map.entries()]
      .map(([category, amount]) => ({ category, amount }))
      .sort((a, b) => b.amount - a.amount),
  };
}

export interface PaymentSummary {
  count: number;
  totalAmount: number;
  totalPaid: number;
  totalDue: number;
}

export function computePaymentSummary(
  payments: Array<{ totalAmount?: number; paidAmount?: number }>,
): PaymentSummary {
  let totalAmount = 0;
  let totalPaid = 0;

  for (const p of payments) {
    const t = Math.max(0, Number(p.totalAmount) || 0);
    const paid = Math.max(0, Number(p.paidAmount) || 0);
    totalAmount += t;
    totalPaid += paid;
  }

  return {
    count: payments.length,
    totalAmount,
    totalPaid,
    totalDue: Math.max(0, totalAmount - totalPaid),
  };
}

export interface ParaHouseGroup {
  para: string;
  total: number;
  mine: number;
  thinking: number;
  hard: number;
  away: number;
  voted: number;
  supportPercent: number;
  houses: Array<{
    house: string;
    total: number;
    mine: number;
    thinking: number;
    hard: number;
    away: number;
    voted: number;
    supportPercent: number;
    voters: VoterRecord[];
  }>;
}

export function groupVotersByParaHouse(voters: VoterRecord[]): ParaHouseGroup[] {
  const paraMap = new Map<string, Map<string, VoterRecord[]>>();

  for (const voter of voters) {
    const paraKey = voter.para?.trim() || 'অনির্ধারিত পাড়া';
    const houseKey = voter.house?.trim() || 'সাধারণ বাড়ি';
    if (!paraMap.has(paraKey)) paraMap.set(paraKey, new Map());
    const hMap = paraMap.get(paraKey)!;
    if (!hMap.has(houseKey)) hMap.set(houseKey, []);
    hMap.get(houseKey)!.push(voter);
  }

  const result: ParaHouseGroup[] = [];
  for (const [para, hMap] of paraMap.entries()) {
    const allParaVoters: VoterRecord[] = [];
    const houses: ParaHouseGroup['houses'] = [];
    for (const [house, list] of hMap.entries()) {
      allParaVoters.push(...list);
      const s = summarizeVoters(list);
      houses.push({
        house,
        total: s.total,
        mine: s.mine,
        thinking: s.thinking,
        hard: s.hard,
        away: s.away,
        voted: s.voted,
        supportPercent: s.minePercent,
        voters: list,
      });
    }
    houses.sort((a, b) => b.total - a.total || a.house.localeCompare(b.house, 'bn'));
    const ps = summarizeVoters(allParaVoters);
    result.push({
      para,
      total: ps.total,
      mine: ps.mine,
      thinking: ps.thinking,
      hard: ps.hard,
      away: ps.away,
      voted: ps.voted,
      supportPercent: ps.minePercent,
      houses,
    });
  }

  result.sort((a, b) => b.total - a.total || a.para.localeCompare(b.para, 'bn'));
  return result;
}

export function validateBanglaPhone(phone: string): boolean {
  const cleaned = phone.replace(/[\s\-()]/g, '');
  return /^(\+?88)?01[3-9]\d{8}$/.test(cleaned);
}

export interface OrderValidationInput {
  candidateName: string;
  post: string;
  union: string;
  ward?: string;
  symbolName?: string;
  contactPhone: string;
}

export function validateOrderInput(input: OrderValidationInput): string | null {
  if (!input.candidateName.trim() || input.candidateName.trim().length < 2) {
    return 'প্রার্থীর নামের সঠিক বানান লিখুন।';
  }
  if (!input.post.trim()) {
    return 'পদ নির্বাচন করুন।';
  }
  if (!input.union.trim() || input.union.trim().length < 2) {
    return 'ইউনিয়ন বা পৌরসভার নাম লিখুন।';
  }
  if (!validateBanglaPhone(input.contactPhone)) {
    return 'সঠিক ১১ সংখ্যার মোবাইল নম্বর দিন (যেমন: 01751-430136)।';
  }
  return null;
}

export function buildWhatsAppOrderUrl(
  whatsappNumber: string,
  payload: {
    candidateName: string;
    post: string;
    union: string;
    ward?: string;
    upazila?: string;
    district?: string;
    hasSymbol?: string;
    symbolName?: string;
    sampleCode?: string;
    videoType?: string;
    quantity: string;
    voiceType?: string;
    narrationStyle?: string;
    duration?: string;
    messageFamily?: string;
    messageEducation?: string;
    messagePastWork?: string;
    messageProblems?: string;
    messagePromises?: string;
    slogan?: string;
    photoChecklist?: string[];
    contactPhone: string;
    orderedBy?: string;
  },
): string {
  const lines = [
    'আসসালামু আলাইকুম, আমি *ভোটের মাঠ* থেকে নির্বাচনী প্রচার ভিডিও অর্ডার করতে চাই।',
    '',
    `প্রার্থীর নাম (ঠিক বানান): ${payload.candidateName}`,
    `পদ: ${payload.post}`,
    `ইউনিয়ন/পৌরসভা: ${payload.union}${payload.ward ? `, ওয়ার্ড: ${payload.ward}` : ''}`,
    payload.upazila || payload.district
      ? `উপজেলা/জেলা: ${[payload.upazila, payload.district].filter(Boolean).join(', ')}`
      : '',
    `মার্কা/প্রতীক: ${payload.symbolName || payload.hasSymbol || 'এখনো ঠিক হয়নি'}`,
    payload.sampleCode ? `নমুনা নম্বর: ${payload.sampleCode}` : '',
    payload.videoType ? `ভিডিও ধরন: ${payload.videoType}` : '',
    `পরিমাণ: ${payload.quantity}`,
    payload.voiceType ? `কণ্ঠ: ${payload.voiceType}` : '',
    payload.narrationStyle ? `বর্ণনা: ${payload.narrationStyle}` : '',
    payload.duration ? `সময়কাল: ${payload.duration}` : '',
    payload.slogan ? `স্লোগান: ${payload.slogan}` : '',
    payload.messageProblems ? `এলাকার সমস্যা: ${payload.messageProblems}` : '',
    payload.messagePromises ? `প্রতিশ্রুতি: ${payload.messagePromises}` : '',
    payload.messageFamily ? `পরিবার পরিচিতি: ${payload.messageFamily}` : '',
    payload.messageEducation ? `শিক্ষা/পেশা: ${payload.messageEducation}` : '',
    payload.messagePastWork ? `আগের কাজ: ${payload.messagePastWork}` : '',
    payload.photoChecklist && payload.photoChecklist.length > 0
      ? `ছবি প্রস্তুত: ${payload.photoChecklist.join(', ')}`
      : '',
    `মোবাইল নম্বর: ${payload.contactPhone} (${payload.orderedBy || 'নিজে'})`,
    '',
    'দাম ও ডেলিভারি সময় জানতে চাই।',
  ].filter(Boolean);

  return `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(lines.join('\n'))}`;
}

export function buildCampaignSongLines(params: {
  name: string;
  symbol: string;
  union: string;
  ward: string;
  post: string;
  slogan?: string;
}): Array<{ speaker: string; gender: 'male' | 'female'; text: string; style: string }> {
  const name = params.name.trim() || 'আমাদের প্রার্থী';
  const symbol = params.symbol.trim() || 'সৎ মার্কা';
  const union = params.union.trim() || 'আমাদের ইউনিয়ন';
  const ward = params.ward.trim() ? `${params.ward} নম্বর ওয়ার্ডে` : 'সবার ঘরে ঘরে';
  const post = params.post.trim() || 'মেম্বার';
  const slogan = params.slogan?.trim() || 'উন্নয়ন আর সেবার সাথে, থাকব সবাই এক সাথে';

  return [
    {
      speaker: 'ছেলে কণ্ঠ',
      gender: 'male',
      text: `শোনো শোনো ভাইয়েরা, ${union} বাসী, ${ward} আজ এলো খুশির হাসি।`,
      style: 'Energetic upbeat Bangladeshi folk election song male singer',
    },
    {
      speaker: 'মেয়ে কণ্ঠ',
      gender: 'female',
      text: `মা বোনেরা এগিয়ে এসো, সময় এখন বদলের, ${post} পদে জিতুক ${name}, আশা আমাদের।`,
      style: 'Bright melodic Bangladeshi folk campaign song female singer',
    },
    {
      speaker: 'ছেলে কণ্ঠ',
      gender: 'male',
      text: `রাস্তা ঘাট আর শিক্ষা আলো, চাই সকলের শান্তি, ${symbol} মার্কায় ভোট দিয়ে দূর করি সব ভ্রান্তি।`,
      style: 'Rhythmic enthusiastic Bangladeshi campaign chorus male voice',
    },
    {
      speaker: 'মেয়ে কণ্ঠ',
      gender: 'female',
      text: `সৎ ও যোগ্য মানুষ মোদের, ভুলবে না তো কেউ, ${symbol} মার্কায় পড়বে ভোট, উঠবে জয়ের ঢেউ। ${slogan}!`,
      style: 'Joyful uplifting Bangladeshi campaign finale female voice',
    },
  ];
}
