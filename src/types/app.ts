export type UserRole = 'user' | 'worker' | 'admin';
export type AccountStatus = 'pending' | 'approved' | 'suspended';

export type FeatureKey =
  | 'video'
  | 'slip'
  | 'counter'
  | 'para'
  | 'design'
  | 'idcard'
  | 'promise'
  | 'map'
  | 'guide'
  | 'khata'
  | 'posts'
  | 'song';

export type UserPermissions = Record<FeatureKey, boolean>;

export interface AppUserProfile {
  uid: string;
  email?: string;
  name: string;
  phone: string;
  post?: string;
  union?: string;
  ward?: string;
  upazila?: string;
  district?: string;
  symbol?: string;
  role: UserRole;
  status: AccountStatus;
  workerRoleLabel?: string;
  workerArea?: string;
  locationConsent: boolean;
  permissions: UserPermissions;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type OrderStatus = 'new' | 'in_progress' | 'delivered' | 'cancelled';

export interface VideoOrder {
  id: string;
  ownerUid?: string;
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
  status: OrderStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type SampleCategory = 'member' | 'chairman' | 'woman';

export interface SampleVideoItem {
  id: string;
  code: string;
  category: SampleCategory;
  type: string;
  title: string;
  candidateDemo: string;
  symbolDemo: string;
  duration: string;
  script: string;
  thumbnailUrl: string;
  videoUrl?: string;
  audioUrl?: string;
  accent: string;
  orderIndex: number;
  voiceMode?: 'male' | 'female' | 'duet';
  promises?: string[];
}

export type VoterStance = 'mine' | 'thinking' | 'hard' | 'away';

export interface VoterRecord {
  id: string;
  ownerUid: string;
  name: string;
  guardian?: string;
  voterNo?: string;
  para: string;
  house?: string;
  center?: string;
  ward?: string;
  phone?: string;
  stance: VoterStance;
  voted: boolean;
  note?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface WorkerCardRecord {
  id: string;
  ownerUid: string;
  cardId: string;
  name: string;
  role: string;
  para: string;
  phone?: string;
  bloodGroup?: string;
  photoUrl?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type PromiseCategory =
  | 'road'
  | 'drain'
  | 'water'
  | 'education'
  | 'health'
  | 'drug'
  | 'other';

export type PromiseStatus = 'given' | 'ongoing' | 'pending' | 'done';

export interface PromiseRecord {
  id: string;
  ownerUid: string;
  title: string;
  para: string;
  location?: string;
  audience?: string;
  date?: string;
  category: PromiseCategory;
  status: PromiseStatus;
  note?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type MapPinType = 'para' | 'house' | 'promise' | 'meeting' | 'center' | 'worker';

export interface MapPinRecord {
  id: string;
  ownerUid: string;
  title: string;
  type: MapPinType;
  status?: string;
  lat: number;
  lng: number;
  para?: string;
  note?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MovementRecord {
  id: string;
  ownerUid: string;
  date: string;
  place: string;
  para: string;
  metWith?: string;
  result?: string;
  nextStep?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type LedgerType = 'agent' | 'worker' | 'booth' | 'meeting' | 'expense' | 'promise';

export interface LedgerRecord {
  id: string;
  ownerUid: string;
  type: LedgerType;
  title: string;
  subtitle?: string;
  phone?: string;
  para?: string;
  amount?: number;
  date?: string;
  status?: string;
  note?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type PostStatus = 'draft' | 'pending' | 'approved' | 'due' | 'posted' | 'cancelled';

export interface ScheduledPostRecord {
  id: string;
  ownerUid: string;
  ownerName?: string;
  platform: 'facebook' | 'whatsapp' | 'both';
  templateType?: string;
  content: string;
  scheduledFor: string;
  status: PostStatus;
  adminNote?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface WorkerTrailPoint {
  lat: number;
  lng: number;
  ts: string;
  place?: string;
}

export interface WorkerLocationRecord {
  uid: string;
  name: string;
  roleLabel?: string;
  area?: string;
  lat: number;
  lng: number;
  accuracy?: number;
  placeLabel?: string;
  sharing: boolean;
  trail?: WorkerTrailPoint[];
  updatedAt?: unknown;
}

export interface CampaignSettings {
  ownerUid: string;
  candidateName?: string;
  post?: string;
  union?: string;
  ward?: string;
  symbol?: string;
  slogan?: string;
  pressName?: string;
  pressAddress?: string;
  pressPhone?: string;
  centerLat?: number;
  centerLng?: number;
  updatedAt?: unknown;
}

export interface ActivityLogRecord {
  id: string;
  actorUid: string;
  actorName?: string;
  action: string;
  category: string;
  createdAt?: unknown;
}

export type AppView =
  | 'home'
  | 'account'
  | 'admin'
  | 'tools'
  | 'slip'
  | 'counter'
  | 'para'
  | 'design'
  | 'idcard'
  | 'promise'
  | 'map'
  | 'guide'
  | 'khata'
  | 'posts'
  | 'song';

export const BRAND_INFO = {
  name: 'ভোটের মাঠ',
  englishName: 'Voter Math',
  operator: 'জলছবি সেতাবগঞ্জ',
  address: 'সওদাগরপট্টি (সোয়াব্রীজ সংলগ্ন), সেতাবগঞ্জ, দিনাজপুর',
  phonePrimary: '01751-430136',
  phoneSecondary: '01518-428033',
  whatsappNumber: '8801751430136',
  defaultPressName: 'জলছবি সেতাবগঞ্জ',
  defaultPressAddress: 'সওদাগরপট্টি (সোয়াব্রীজ সংলগ্ন), সেতাবগঞ্জ, দিনাজপুর',
  defaultPressPhone: '01751-430136',
  adminEmail: 'mdrifathossainpersonal@gmail.com',
} as const;

export const FEATURE_LIST: Array<{ key: FeatureKey; label: string; desc: string }> = [
  { key: 'video', label: 'প্রচার ভিডিও অর্ডার', desc: '১/৫/১০টি ভিডিও প্যাকেজ ও অর্ডার' },
  { key: 'song', label: 'প্রচার গান স্টুডিও', desc: 'ছেলে-মেয়ে দুই কণ্ঠে বিটসহ প্রচার গান' },
  { key: 'slip', label: 'ভোটার স্লিপ মেকার', desc: 'CSV আপলোড ও A4 কাটার লাইনসহ প্রিন্ট' },
  { key: 'counter', label: 'ভোটার হিসাব', desc: 'সমর্থক গণনা, জয়ের লক্ষ্য ও ভোটের দিন' },
  { key: 'para', label: 'পাড়া ও বাড়ি কালেকশন', desc: 'অটো সাজানো পাড়া ও বাড়িভিত্তিক তালিকা' },
  { key: 'design', label: 'ডিজাইন মেকার', desc: 'লিফলেট, ব্যানার, ফেস্টুন ও Facebook পোস্ট' },
  { key: 'idcard', label: 'কর্মী আইডি কার্ড', desc: 'সামনে-পেছনে প্রিভিউ ও প্রিন্ট গ্রিড' },
  { key: 'promise', label: 'প্রতিশ্রুতি ট্র্যাকার', desc: 'পাড়াভিত্তিক প্রতিশ্রুতি ও কাজের অবস্থা' },
  { key: 'map', label: 'ডিজিটাল ম্যাপ ও মুভমেন্ট', desc: 'এলাকার রাস্তা, পিন ও প্রচার লগ' },
  { key: 'guide', label: 'তথ্য ও গাইড', desc: 'তারিখ, প্রতীক, আচরণবিধি ও যোগ্যতা যাচাই' },
  { key: 'khata', label: 'প্রচার খাতা (৬টি)', desc: 'এজেন্ট, কর্মী, বুথ, বৈঠক, খরচ ও প্রতিশ্রুতি' },
  { key: 'posts', label: 'পোস্ট শিডিউল', desc: 'অনুমোদনভিত্তিক Facebook/WhatsApp শিডিউল' },
];
