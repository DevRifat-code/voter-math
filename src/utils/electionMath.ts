import type { FeatureKey, UserPermissions, VoterRecord } from '../types/app';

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

export function hasFeaturePermission(
  profile: { role: string; status: string; permissions?: Partial<UserPermissions> } | null | undefined,
  feature: FeatureKey,
): boolean {
  if (!profile) return false;
  if (profile.role === 'admin') return true;
  if (profile.status !== 'approved') return false;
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
  let hard = 0;
  let away = 0;
  let voted = 0;

  for (const v of voters) {
    if (v.stance === 'mine') mine += 1;
    else if (v.stance === 'thinking') thinking += 1;
    else if (v.stance === 'hard') hard += 1;
    else if (v.stance === 'away') away += 1;
    if (v.voted) voted += 1;
  }

  return {
    total,
    mine,
    thinking,
    hard,
    away,
    voted,
    minePercent: total > 0 ? Math.round((mine / total) * 100) : 0,
    votedPercent: total > 0 ? Math.round((voted / total) * 100) : 0,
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
