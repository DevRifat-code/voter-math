import test from 'node:test';
import assert from 'node:assert/strict';
import type { RegistrationRequestRecord } from '../types/app';
import {
  toBengaliDigits,
  getDhakaDaysRemaining,
  calculateWinTarget,
  summarizeVoters,
  groupVotersByParaHouse,
  validateBanglaPhone,
  validateOrderInput,
  buildWhatsAppOrderUrl,
  buildCampaignSongLines,
  hasFeaturePermission,
  EMPTY_PERMISSIONS,
  getEffectiveRole,
  isMasterAdminEmail,
  isSuperAdminUser,
  isApprovedAdmin,
  isApprovedWorker,
  getTenantCandidateId,
  canAccessCandidateData,
  canAccessView,
  computeApprovalPatch,
  computeRejectionPatch,
  buildWorkerLoginEmail,
  isSyntheticWorkerEmail,
  getCooldownRemainingSeconds,
  getRoleLabelBn,
  getStatusLabelBn,
  validateImportedVoterRows,
  computeCenterTotals,
  computeBudgetSummary,
  computePaymentSummary,
  toSortableTimestampMs,
  formatRequestDateBn,
  mergePendingRegistrations,
} from './electionMath';
import {
  clearOfflineQueue,
  enqueueOfflineItem,
  formatSyncStatusBn,
  readOfflineQueue,
  removeOfflineItem,
  type StorageLike,
} from './offlineQueue';
import { buildBackupPayload, toCsvString, validateBackupRestorePayload } from './backupHelpers';

test('toBengaliDigits converts English digits cleanly while preserving text', () => {
  assert.equal(toBengaliDigits('2027-01-21'), '২০২৭-০১-২১');
  assert.equal(toBengaliDigits(1250), '১২৫০');
});

test('getDhakaDaysRemaining computes accurate Asia/Dhaka day count', () => {
  const dec29 = new Date('2026-12-29T18:00:00Z'); // Dec 30 00:00 Dhaka
  assert.equal(getDhakaDaysRemaining('2027-01-04', dec29), 5);
  assert.equal(getDhakaDaysRemaining('2027-01-21', dec29), 22);
});

test('calculateWinTarget computes two-way majority and multi-way plurality', () => {
  const twoWay = calculateWinTarget(2000, 75, 2);
  assert.equal(twoWay.expectedVotes, 1500);
  assert.equal(twoWay.winTarget, 751);

  const threeWay = calculateWinTarget(2000, 75, 3);
  assert.equal(threeWay.expectedVotes, 1500);
  assert.ok(threeWay.winTarget < twoWay.winTarget && threeWay.winTarget > 500);
});

test('summarizeVoters and groupVotersByParaHouse aggregate counts and percentages', () => {
  const voters = [
    { id: '1', ownerUid: 'u', name: 'ক', para: 'উত্তর পাড়া', house: 'মিয়া বাড়ি', stance: 'mine' as const, voted: true },
    { id: '2', ownerUid: 'u', name: 'খ', para: 'উত্তর পাড়া', house: 'মিয়া বাড়ি', stance: 'thinking' as const, voted: false },
    { id: '3', ownerUid: 'u', name: 'গ', para: 'দক্ষিণ পাড়া', house: 'মণ্ডল বাড়ি', stance: 'hard' as const, voted: false },
  ];
  const s = summarizeVoters(voters);
  assert.equal(s.total, 3);
  assert.equal(s.mine, 1);
  assert.equal(s.voted, 1);
  assert.equal(s.minePercent, 33);

  const groups = groupVotersByParaHouse(voters);
  assert.equal(groups.length, 2);
  assert.equal(groups[0].para, 'উত্তর পাড়া');
  assert.equal(groups[0].total, 2);
  assert.equal(groups[0].houses[0].house, 'মিয়া বাড়ি');
});

test('validateBanglaPhone accepts valid BD mobile formats', () => {
  assert.equal(validateBanglaPhone('01751-430136'), true);
  assert.equal(validateBanglaPhone('+8801518428033'), true);
  assert.equal(validateBanglaPhone('12345'), false);
});

test('validateOrderInput enforces mandatory candidate name, post, union, and phone', () => {
  assert.ok(validateOrderInput({ candidateName: '', post: 'মেম্বার', union: 'বোচাগঞ্জ', contactPhone: '01751430136' }));
  assert.ok(validateOrderInput({ candidateName: 'রফিক', post: 'মেম্বার', union: 'বোচাগঞ্জ', contactPhone: '0123' }));
  assert.equal(validateOrderInput({ candidateName: 'রফিকুল ইসলাম', post: 'মেম্বার', union: 'বোচাগঞ্জ', contactPhone: '01751430136' }), null);
});

test('hasFeaturePermission enforces super_admin override and approval gate', () => {
  assert.equal(hasFeaturePermission({ email: 'jolchobisetabganj@gmail.com', role: 'admin', status: 'pending', permissions: EMPTY_PERMISSIONS }, 'slip'), true);
  assert.equal(hasFeaturePermission({ role: 'admin', status: 'pending', permissions: EMPTY_PERMISSIONS }, 'slip'), false);
  assert.equal(hasFeaturePermission({ role: 'admin', status: 'approved', permissions: EMPTY_PERMISSIONS }, 'slip'), true);
  assert.equal(hasFeaturePermission({ role: 'user', status: 'pending', permissions: { slip: true } }, 'slip'), false);
  assert.equal(hasFeaturePermission({ role: 'user', status: 'approved', permissions: { slip: false } }, 'slip'), false);
  assert.equal(hasFeaturePermission({ role: 'user', status: 'approved', permissions: { slip: true } }, 'slip'), true);
});

test('RBAC role override treats master admin email as super_admin regardless of stored role', () => {
  const master = { email: 'jolchobisetabganj@gmail.com', role: 'admin', status: 'approved' };
  assert.equal(getEffectiveRole(master), 'super_admin');
  assert.equal(isSuperAdminUser(master), true);
  assert.equal(isApprovedAdmin(master), true);

  // Case-insensitive and whitespace-trimmed normalization
  assert.equal(isMasterAdminEmail('  JolchobiSetabganj@GMAIL.COM  '), true);
  assert.equal(getEffectiveRole({ email: '  JOLCHOBISETABGANJ@Gmail.com ', role: 'user', status: 'pending' }), 'super_admin');
  // Both configured master admin emails are recognized regardless of stored role
  assert.equal(isMasterAdminEmail('mdrifathossainpersonal@gmail.com'), true);
  assert.equal(isSuperAdminUser({ email: 'mdrifathossainpersonal@gmail.com', role: 'user', status: 'pending' }), true);
  assert.equal(isMasterAdminEmail('random@example.com'), false);
  assert.equal(isSuperAdminUser({ email: 'random@example.com', role: 'user', status: 'pending' }), false);

  const candidateAdmin = { uid: 'cand-1', email: 'c1@example.com', role: 'admin', status: 'approved' };
  assert.equal(getEffectiveRole(candidateAdmin), 'admin');
  assert.equal(isSuperAdminUser(candidateAdmin), false);
  assert.equal(isApprovedAdmin(candidateAdmin), true);
});

test('strict multi-tenant candidateId isolation blocks cross-candidate access', () => {
  const candA = { uid: 'cand-a', role: 'admin', status: 'approved', candidateId: 'cand-a' };
  const candB = { uid: 'cand-b', role: 'admin', status: 'approved', candidateId: 'cand-b' };
  const workerA = { uid: 'worker-a', role: 'worker', status: 'approved', candidateId: 'cand-a', ownerAdminId: 'cand-a' };
  const pendingCand = { uid: 'cand-p', role: 'user', status: 'pending', candidateId: 'cand-p' };
  const superAdmin = { uid: 'super-1', email: 'jolchobisetabganj@gmail.com', role: 'super_admin', status: 'approved' };

  assert.equal(getTenantCandidateId(candA), 'cand-a');
  assert.equal(getTenantCandidateId(workerA), 'cand-a');

  // Same candidate allowed
  assert.equal(canAccessCandidateData(candA, 'cand-a'), true);
  assert.equal(canAccessCandidateData(workerA, 'cand-a'), true);

  // Cross-candidate strictly blocked
  assert.equal(canAccessCandidateData(candA, 'cand-b'), false);
  assert.equal(canAccessCandidateData(candB, 'cand-a'), false);
  assert.equal(canAccessCandidateData(workerA, 'cand-b'), false);

  // Pending blocked
  assert.equal(canAccessCandidateData(pendingCand, 'cand-p'), false);

  // Super Admin oversees all candidates
  assert.equal(canAccessCandidateData(superAdmin, 'cand-a'), true);
  assert.equal(canAccessCandidateData(superAdmin, 'cand-b'), true);
});

test('RBAC view visibility blocks pending/rejected candidates and isolates role panels', () => {
  const pendingCandidate = { uid: 'c-p', email: 'a@example.com', role: 'user', status: 'pending', permissions: EMPTY_PERMISSIONS };
  const approvedCandidate = { uid: 'c-1', email: 'a@example.com', role: 'admin', status: 'approved', candidateId: 'c-1', permissions: EMPTY_PERMISSIONS };
  const approvedWorker = { uid: 'w-1', email: 'w@example.com', role: 'worker', status: 'approved', candidateId: 'c-1', permissions: { slip: true, counter: true } };
  const superAdmin = { uid: 's-1', email: 'jolchobisetabganj@gmail.com', role: 'admin', status: 'approved', permissions: EMPTY_PERMISSIONS };

  assert.equal(canAccessView(null, 'home'), true);
  assert.equal(canAccessView(pendingCandidate, 'guide'), true);

  // Pending candidate cannot enter any protected panel/tool
  assert.equal(canAccessView(pendingCandidate, 'admin'), false);
  assert.equal(canAccessView(pendingCandidate, 'admin_panel'), false);
  assert.equal(canAccessView(pendingCandidate, 'worker_dashboard'), false);
  assert.equal(canAccessView(pendingCandidate, 'slip'), false);

  // Approved Candidate Admin sees Admin Panel, NOT Super Admin Panel or Worker Dashboard
  assert.equal(canAccessView(approvedCandidate, 'admin_panel'), true);
  assert.equal(canAccessView(approvedCandidate, 'admin'), false);
  assert.equal(canAccessView(approvedCandidate, 'worker_dashboard'), false);

  // Approved Worker sees Worker Dashboard, NOT Admin Panels
  assert.equal(isApprovedWorker(approvedWorker), true);
  assert.equal(canAccessView(approvedWorker, 'worker_dashboard'), true);
  assert.equal(canAccessView(approvedWorker, 'admin_panel'), false);
  assert.equal(canAccessView(approvedWorker, 'admin'), false);

  // Super Admin sees Super Admin Panel only (separate from individual candidate admin panel)
  assert.equal(canAccessView(superAdmin, 'admin'), true);
  assert.equal(canAccessView(superAdmin, 'admin_panel'), false);
});

test('computeApprovalPatch, computeRejectionPatch, and buildWorkerLoginEmail enforce final role model', () => {
  const approval = computeApprovalPatch({
    applicantUid: 'cand-42',
    approverUid: 'super-1',
    assignedUnion: 'সেতাবগঞ্জ',
    assignedWard: '৩',
  });
  assert.equal(approval.userPatch.role, 'admin');
  assert.equal(approval.userPatch.status, 'approved');
  assert.equal(approval.userPatch.candidateId, 'cand-42');
  assert.equal(approval.userPatch.ownerAdminId, 'cand-42');
  assert.equal(approval.userPatch.approvedBy, 'super-1');
  assert.equal(approval.userPatch.assignedUnion, 'সেতাবগঞ্জ');
  assert.equal(approval.requestPatch.status, 'approved');

  const rejection = computeRejectionPatch('super-1', 'তথ্য অসম্পূর্ণ');
  assert.equal(rejection.userPatch.role, 'user');
  assert.equal(rejection.userPatch.status, 'rejected');
  assert.equal(rejection.userPatch.permissions.slip, false);
  assert.equal(rejection.requestPatch.status, 'rejected');
  assert.equal(rejection.requestPatch.reviewNote, 'তথ্য অসম্পূর্ণ');

  assert.equal(buildWorkerLoginEmail('01751-430136'), 'w01751430136@worker.votermath.app');
  assert.equal(buildWorkerLoginEmail('Rahim@Mail.com'), 'rahim@mail.com');

  assert.equal(getRoleLabelBn('super_admin'), 'সুপার অ্যাডমিন');
  assert.equal(getRoleLabelBn('admin'), 'প্রার্থী (অ্যাডমিন)');
  assert.equal(getRoleLabelBn('worker'), 'মাঠ পর্যায়ের কর্মী');
  assert.equal(getStatusLabelBn('pending'), 'অনুমোদনের অপেক্ষায়');
  assert.equal(getStatusLabelBn('rejected'), 'বাতিল হয়েছে');
});

test('buildWhatsAppOrderUrl and buildCampaignSongLines populate Bangla content', () => {
  const url = buildWhatsAppOrderUrl('8801751430136', {
    candidateName: 'মোঃ করিম উদ্দিন',
    post: 'মেম্বার',
    union: 'সেতাবগঞ্জ',
    quantity: '৫টি ভিডিও',
    contactPhone: '01751430136',
    sampleCode: 'M-01',
  });
  assert.ok(url.startsWith('https://wa.me/8801751430136?text='));
  assert.ok(decodeURIComponent(url).includes('M-01'));

  const lines = buildCampaignSongLines({
    name: 'মোঃ করিম উদ্দিন',
    symbol: 'ফুটবল',
    union: 'সেতাবগঞ্জ',
    ward: '৩',
    post: 'মেম্বার',
  });
  assert.equal(lines.length, 4);
  assert.equal(lines[0].gender, 'male');
  assert.equal(lines[1].gender, 'female');
  assert.ok(lines[3].text.includes('ফুটবল'));
});

test('summarizeVoters tracks opponent stance accurately alongside mine, thinking, hard, away', () => {
  const voters = [
    { id: '1', ownerUid: 'u', name: 'ক', para: 'ক পাড়া', stance: 'mine' as const, voted: true },
    { id: '2', ownerUid: 'u', name: 'খ', para: 'ক পাড়া', stance: 'thinking' as const, voted: false },
    { id: '3', ownerUid: 'u', name: 'গ', para: 'ক পাড়া', stance: 'opponent' as const, voted: false },
    { id: '4', ownerUid: 'u', name: 'ঘ', para: 'ক পাড়া', stance: 'hard' as const, voted: false },
    { id: '5', ownerUid: 'u', name: 'ঙ', para: 'ক পাড়া', stance: 'away' as const, voted: false },
  ];
  const s = summarizeVoters(voters);
  assert.equal(s.total, 5);
  assert.equal(s.mine, 1);
  assert.equal(s.thinking, 1);
  assert.equal(s.opponent, 1);
  assert.equal(s.hard, 1);
  assert.equal(s.away, 1);
  assert.equal(s.voted, 1);
});

test('validateImportedVoterRows parses Bengali/English headers and flags invalid rows with row numbers', () => {
  const res = validateImportedVoterRows([
    { 'নাম': 'রহিম উদ্দিন', 'ক্রমিক': '101', 'ভোটকেন্দ্র': 'সেতাবগঞ্জ স্কুল', 'ওয়ার্ড': '৯', 'এলাকা': 'পূর্ব পাড়া', 'মোবাইল': '01751-430136' },
    { name: 'Karim Mia', serial: '102', center: 'High School', ward: '3', house: 'Mia Bari', mobile: '01518428033' },
    { name: '', serial: '103' },
    { name: 'সালমা বেগম', mobile: '1234' },
  ]);
  assert.equal(res.valid.length, 2);
  assert.equal(res.errors.length, 2);
  assert.equal(res.valid[0].name, 'রহিম উদ্দিন');
  assert.equal(res.valid[0].voterNo, '101');
  assert.equal(res.valid[0].center, 'সেতাবগঞ্জ স্কুল');
  assert.equal(res.valid[0].ward, '৯');
  assert.equal(res.valid[1].para, 'Mia Bari');
  assert.equal(res.errors[0].row, 4);
  assert.ok(res.errors[0].reason.includes('নাম'));
  assert.equal(res.errors[1].row, 5);
  assert.ok(res.errors[1].reason.includes('মোবাইল'));
});

test('computeCenterTotals computes turnout percentage, remaining voters, and vote margin', () => {
  const totals = computeCenterTotals([
    { totalVoters: 1000, votesCast: 700, myVotes: 400, opponentVotes: 250, otherVotes: 50 },
    { totalVoters: 1000, votesCast: 800, myVotes: 380, opponentVotes: 390, otherVotes: 30 },
  ]);
  assert.equal(totals.totalCenters, 2);
  assert.equal(totals.totalVoters, 2000);
  assert.equal(totals.votesCast, 1500);
  assert.equal(totals.remainingVoters, 500);
  assert.equal(totals.turnoutPercent, 75);
  assert.equal(totals.myVotes, 780);
  assert.equal(totals.opponentVotes, 640);
  assert.equal(totals.otherVotes, 80);
  assert.equal(totals.margin, 140);

  const losing = computeCenterTotals([
    { totalVoters: 500, votesCast: 300, myVotes: 100, opponentVotes: 180 },
  ]);
  assert.equal(losing.margin, -80);
});

test('computeBudgetSummary computes remaining balance and sorted category breakdown', () => {
  const summary = computeBudgetSummary(50000, [
    { amount: 5000, subtitle: 'পোস্টার' },
    { amount: 12000, subtitle: 'মাইকিং' },
    { amount: 3000, subtitle: 'পোস্টার' },
    { amount: 2000 },
  ]);
  assert.equal(summary.budgetLimit, 50000);
  assert.equal(summary.totalExpense, 22000);
  assert.equal(summary.balance, 28000);
  assert.equal(summary.byCategory[0].category, 'মাইকিং');
  assert.equal(summary.byCategory[0].amount, 12000);
  assert.equal(summary.byCategory[1].category, 'পোস্টার');
  assert.equal(summary.byCategory[1].amount, 8000);
  assert.equal(summary.byCategory[2].category, 'অন্যান্য');
  assert.equal(summary.byCategory[2].amount, 2000);
});

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => { map.set(k, v); },
    removeItem: (k) => { map.delete(k); },
  };
}

test('computePaymentSummary computes total, paid, and non-negative due accurately', () => {
  const s = computePaymentSummary([
    { totalAmount: 5000, paidAmount: 2000 },
    { totalAmount: 3000, paidAmount: 3000 },
    { totalAmount: 1500, paidAmount: 500 },
  ]);
  assert.equal(s.count, 3);
  assert.equal(s.totalAmount, 9500);
  assert.equal(s.totalPaid, 5500);
  assert.equal(s.totalDue, 4000);

  const overpaid = computePaymentSummary([{ totalAmount: 1000, paidAmount: 1200 }]);
  assert.equal(overpaid.totalDue, 0);
});

test('offlineQueue enqueues, reads, removes, clears, and formats Bengali sync statuses', () => {
  const store = createMemoryStorage();
  assert.equal(readOfflineQueue(store).length, 0);

  const a = enqueueOfflineItem({ kind: 'voter', candidateId: 'c-1', payload: { name: 'রহিম' } }, store);
  enqueueOfflineItem({ kind: 'movement', candidateId: 'c-1', payload: { place: 'স্কুল' } }, store);
  assert.equal(readOfflineQueue(store).length, 2);

  removeOfflineItem(a.id, store);
  assert.equal(readOfflineQueue(store).length, 1);
  assert.equal(readOfflineQueue(store)[0].kind, 'movement');

  assert.equal(formatSyncStatusBn({ isOnline: false, pendingCount: 2, syncing: false }), 'অফলাইন — 2টি এন্ট্রি সিঙ্কের অপেক্ষায়');
  assert.equal(formatSyncStatusBn({ isOnline: true, pendingCount: 1, syncing: true }), 'সিঙ্ক হচ্ছে (1টি বাকি)...');
  assert.equal(formatSyncStatusBn({ isOnline: true, pendingCount: 0, syncing: false }), 'সব তথ্য সিঙ্ক হয়েছে');

  clearOfflineQueue(store);
  assert.equal(readOfflineQueue(store).length, 0);
});

test('backupHelpers exports CSV with BOM and validates tenant-safe JSON restore', () => {
  const csv = toCsvString(
    [{ name: 'মোঃ করিম, উদ্দিন', stance: 'mine' }],
    [{ key: 'name', label: 'নাম' }, { key: 'stance', label: 'অবস্থা' }],
  );
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes('"মোঃ করিম, উদ্দিন"'));

  const payload = buildBackupPayload({
    scope: 'tenant',
    candidateId: 'cand-a',
    data: {
      voters: [{ name: 'রহিম', para: 'পূর্ব পাড়া', stance: 'mine', voted: false }],
      promises: [{ title: 'রাস্তা পাকা', para: 'পূর্ব পাড়া', category: 'road', status: 'given' }],
    },
  });
  const json = JSON.stringify(payload);

  // Same tenant passes
  const ok = validateBackupRestorePayload(json, 'cand-a', false);
  assert.equal(ok.ok, true);
  assert.equal(ok.counts.voters, 1);
  assert.equal(ok.counts.promises, 1);

  // Cross-tenant restore is rejected for non-super-admin
  const blocked = validateBackupRestorePayload(json, 'cand-b', false);
  assert.equal(blocked.ok, false);

  // Super admin can validate cross-tenant explicitly
  const superOk = validateBackupRestorePayload(json, 'cand-b', true);
  assert.equal(superOk.ok, true);

  // Malformed JSON rejected safely
  assert.equal(validateBackupRestorePayload('{bad json', 'cand-a').ok, false);
});

test('toSortableTimestampMs and formatRequestDateBn handle ISO strings, Timestamps, and invalid inputs', () => {
  const iso = '2026-12-29T10:00:00.000Z';
  const ms = toSortableTimestampMs(iso);
  assert.equal(ms, Date.parse(iso));
  assert.equal(toSortableTimestampMs({ toMillis: () => ms }), ms);
  assert.equal(toSortableTimestampMs({ seconds: Math.floor(ms / 1000) }), Math.floor(ms / 1000) * 1000);
  assert.equal(toSortableTimestampMs(new Date(ms)), ms);
  assert.equal(toSortableTimestampMs('not-a-date'), 0);
  assert.equal(toSortableTimestampMs(undefined), 0);
  assert.notEqual(formatRequestDateBn(iso), 'তারিখ অজানা');
  assert.equal(formatRequestDateBn(undefined), 'তারিখ অজানা');
});

test('mergePendingRegistrations keeps ISO-string registrationRequests, dedupes by uid, and merges pending users fallback', () => {
  const liveReq: RegistrationRequestRecord = {
    id: 'req-voLJgOpVC2dXPn4kD4iYKwQAgAY2',
    uid: 'voLJgOpVC2dXPn4kD4iYKwQAgAY2',
    name: 'মোঃ আবু রায়হান',
    email: 'mdaburahan@gmail.com',
    phone: '',
    post: 'মেম্বার',
    requestedRole: 'admin',
    status: 'pending',
    createdAt: '2026-12-29T09:00:00.000Z',
  };
  const liveUsers = [
    {
      uid: 'voLJgOpVC2dXPn4kD4iYKwQAgAY2',
      name: 'মোঃ আবু রায়হান',
      email: 'mdaburahan@gmail.com',
      phone: '01711-000000',
      union: '০২ নং পলাশবাড়ী ইউনিয়ন',
      ward: '৯',
      role: 'admin',
      status: 'pending',
      createdAt: { seconds: Math.floor(Date.parse('2026-12-29T09:00:00.000Z') / 1000) },
    },
    {
      uid: 'orphan-pending-uid',
      name: 'মোঃ করিম',
      email: 'karim@example.com',
      phone: '01722-000000',
      post: 'চেয়ারম্যান',
      role: 'admin',
      status: 'pending',
      createdAt: '2026-12-29T11:00:00.000Z',
    },
    {
      uid: 'worker-1',
      name: 'মাঠ কর্মী',
      email: 'w1@example.com',
      role: 'worker',
      status: 'pending',
    },
    {
      uid: 'super-1',
      name: 'সুপার অ্যাডমিন',
      email: 'jolchobisetabganj@gmail.com',
      role: 'super_admin',
      status: 'pending',
    },
  ];

  const { allRequests, pendingRequests } = mergePendingRegistrations([liveReq], liveUsers);
  assert.equal(pendingRequests.length, 2);
  assert.equal(allRequests.length, 2);
  // Newest first (orphan-pending-uid is 11:00, liveReq is 09:00)
  assert.equal(pendingRequests[0].uid, 'orphan-pending-uid');
  assert.equal(pendingRequests[0].source, 'user_fallback');
  // Existing live request is deduped and enriched with union/ward/phone from users doc
  assert.equal(pendingRequests[1].id, 'req-voLJgOpVC2dXPn4kD4iYKwQAgAY2');
  assert.equal(pendingRequests[1].source, 'request');
  assert.equal(pendingRequests[1].phone, '01711-000000');
  assert.equal(pendingRequests[1].union, '০২ নং পলাশবাড়ী ইউনিয়ন');
  assert.equal(pendingRequests[1].ward, '৯');
});

test('isSyntheticWorkerEmail identifies only phone-generated worker emails', () => {
  assert.equal(isSyntheticWorkerEmail('w01751430136@worker.votermath.app'), true);
  assert.equal(isSyntheticWorkerEmail('  W01518428033@WORKER.VOTERMATH.APP  '), true);
  assert.equal(isSyntheticWorkerEmail('mdaburahan@gmail.com'), false);
  assert.equal(isSyntheticWorkerEmail('worker@worker.votermath.app'), false);
  assert.equal(isSyntheticWorkerEmail('w123@evil.com'), false);
  assert.equal(isSyntheticWorkerEmail(''), false);
  assert.equal(isSyntheticWorkerEmail(null), false);
});

test('getCooldownRemainingSeconds computes exact ceiling seconds and zero when expired', () => {
  assert.equal(getCooldownRemainingSeconds(0, 15000, 100000), 0);
  assert.equal(getCooldownRemainingSeconds(100000, 0, 100500), 0);
  assert.equal(getCooldownRemainingSeconds(100000, 15000, 100000), 15);
  assert.equal(getCooldownRemainingSeconds(100000, 15000, 100100), 15);
  assert.equal(getCooldownRemainingSeconds(100000, 15000, 114999), 1);
  assert.equal(getCooldownRemainingSeconds(100000, 15000, 115000), 0);
  assert.equal(getCooldownRemainingSeconds(100000, 15000, 125000), 0);
});
