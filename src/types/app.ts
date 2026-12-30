export type UserRole = 'super_admin' | 'admin' | 'worker' | 'user';
export type RequestedRole = 'admin';
export type AccountStatus = 'pending' | 'approved' | 'suspended' | 'rejected';
export type RegistrationRequestStatus = 'pending' | 'approved' | 'rejected';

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
  requestedRole?: RequestedRole;
  status: AccountStatus;
  /** Tenant isolation key: for a candidate Admin, candidateId === uid; for a worker, candidateId === owning Admin's uid */
  candidateId?: string;
  /** Owning candidate Admin UID (same as candidateId) */
  ownerAdminId?: string;
  createdBy?: string;
  approvedBy?: string;
  approvedAt?: unknown;
  assignedUnion?: string;
  assignedWard?: string;
  assignedCenter?: string;
  workerRoleLabel?: string;
  workerArea?: string;
  locationConsent: boolean;
  onDuty?: boolean;
  dutyStartedAt?: string;
  permissions: UserPermissions;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RegistrationRequestRecord {
  id: string;
  uid: string;
  name: string;
  email: string;
  phone: string;
  post?: string;
  union?: string;
  ward?: string;
  upazila?: string;
  district?: string;
  requestedRole: RequestedRole;
  status: RegistrationRequestStatus;
  reviewedBy?: string;
  reviewedAt?: unknown;
  reviewNote?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
  /** Client-only marker when synthesized from users collection because no registrationRequests doc was present */
  source?: 'request' | 'user_fallback';
}

export type OrderStatus = 'new' | 'in_progress' | 'delivered' | 'cancelled';

export interface VideoOrder {
  id: string;
  ownerUid?: string;
  candidateId?: string;
  ownerAdminId?: string;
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

export type VoterStance = 'mine' | 'thinking' | 'opponent' | 'hard' | 'away';

export interface VoterRecord {
  id: string;
  ownerUid: string;
  candidateId?: string;
  ownerAdminId?: string;
  createdByUid?: string;
  surveyedByName?: string;
  surveyedAt?: string;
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
  candidateId?: string;
  ownerAdminId?: string;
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
  candidateId?: string;
  ownerAdminId?: string;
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
  candidateId?: string;
  ownerAdminId?: string;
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
  candidateId?: string;
  ownerAdminId?: string;
  createdByUid?: string;
  workerName?: string;
  housesVisited?: number;
  supportersFound?: number;
  problems?: string;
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
  candidateId?: string;
  ownerAdminId?: string;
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
  candidateId?: string;
  ownerAdminId?: string;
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
  candidateId?: string;
  ownerAdminId?: string;
  name: string;
  roleLabel?: string;
  area?: string;
  lat: number;
  lng: number;
  accuracy?: number;
  placeLabel?: string;
  sharing: boolean;
  onDuty?: boolean;
  dutyStartedAt?: string;
  dutyEndedAt?: string;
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
  candidatePhotoUrl?: string;
  votingDate?: string;
  budgetLimit?: number;
  slogan?: string;
  pressName?: string;
  pressAddress?: string;
  pressPhone?: string;
  centerLat?: number;
  centerLng?: number;
  updatedAt?: unknown;
}

export interface CandidateVideoRecord {
  id: string;
  candidateId: string;
  ownerAdminId: string;
  orderId?: string;
  title: string;
  videoUrl: string;
  thumbnailUrl?: string;
  description?: string;
  visibleToWorkers: boolean;
  uploadedByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type PosterOrderStatus = 'pending' | 'in_progress' | 'delivered' | 'cancelled';

export interface PosterOrderRecord {
  id: string;
  candidateId: string;
  ownerAdminId: string;
  candidateName: string;
  quantity: string;
  sizeType: string;
  notes?: string;
  contactPhone: string;
  status: PosterOrderStatus;
  finalDesignUrl?: string;
  designTitle?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface WorkerTaskRecord {
  id: string;
  candidateId: string;
  ownerAdminId: string;
  assignedWorkerUid?: string; // empty means all workers under this candidate
  assignedWorkerName?: string;
  title: string;
  area?: string;
  dueDate: string;
  instructions?: string;
  status: 'pending' | 'completed';
  completedByUid?: string;
  completedAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CenterReportRecord {
  id: string;
  candidateId: string;
  ownerAdminId: string;
  centerName: string;
  ward?: string;
  totalVoters: number;
  votesCast: number;
  myVotes: number;
  opponentVotes: number;
  otherVotes?: number;
  updatedByUid?: string;
  updatedByName?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface NoticeRecord {
  id: string;
  scope: 'global' | 'candidate';
  candidateId?: string;
  ownerAdminId?: string;
  authorUid: string;
  authorName: string;
  title: string;
  body: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type PaymentMethod = 'নগদ' | 'বিকাশ' | 'নগদ অ্যাপ' | 'রকেট' | 'ব্যাংক' | 'অন্যান্য';
export type PaymentOrderType = 'video' | 'poster' | 'other';

export interface PaymentRecord {
  id: string;
  candidateId: string;
  ownerAdminId: string;
  orderId?: string;
  orderType: PaymentOrderType;
  title: string;
  totalAmount: number;
  paidAmount: number;
  dueAmount: number;
  paymentDate: string;
  paymentMethod: PaymentMethod;
  note?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ActivityLogRecord {
  id: string;
  actorUid: string;
  actorName?: string;
  actorEmail?: string;
  action: string;
  category: string;
  target?: string;
  createdAt?: unknown;
}

export type AppView =
  | 'home'
  | 'videos'
  | 'packages'
  | 'order'
  | 'account'
  | 'admin'
  | 'admin_panel'
  | 'worker_dashboard'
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
  adminEmail: 'jolchobisetabganj@gmail.com',  adminEmails: ['jolchobisetabganj@gmail.com', 'mdrifathossainpersonal@gmail.com'],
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
