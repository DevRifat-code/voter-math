import test from 'node:test';
import assert from 'node:assert/strict';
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
} from './electionMath';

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

test('hasFeaturePermission enforces admin override and approval gate', () => {
  assert.equal(hasFeaturePermission({ role: 'admin', status: 'pending', permissions: EMPTY_PERMISSIONS }, 'slip'), true);
  assert.equal(hasFeaturePermission({ role: 'user', status: 'pending', permissions: { slip: true } }, 'slip'), false);
  assert.equal(hasFeaturePermission({ role: 'user', status: 'approved', permissions: { slip: false } }, 'slip'), false);
  assert.equal(hasFeaturePermission({ role: 'user', status: 'approved', permissions: { slip: true } }, 'slip'), true);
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
