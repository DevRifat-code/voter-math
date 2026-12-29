export const BACKUP_FORMAT_VERSION = '1.0';

export interface BackupCollectionCounts {
  voters: number;
  ledgers: number;
  promises: number;
  centerReports: number;
  movements: number;
  workers: number;
  tasks: number;
  payments: number;
}

export interface BackupPayload {
  app: 'voter-math';
  version: string;
  scope: 'tenant' | 'all';
  candidateId?: string;
  exportedAt: string;
  data: {
    voters?: Record<string, unknown>[];
    ledgers?: Record<string, unknown>[];
    promises?: Record<string, unknown>[];
    centerReports?: Record<string, unknown>[];
    movements?: Record<string, unknown>[];
    workers?: Record<string, unknown>[];
    tasks?: Record<string, unknown>[];
    payments?: Record<string, unknown>[];
    orders?: Record<string, unknown>[];
    posterOrders?: Record<string, unknown>[];
  };
}

export function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  const str = typeof value === 'object' ? JSON.stringify(value) : String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function toCsvString(
  rows: Array<Record<string, unknown>>,
  columns?: Array<{ key: string; label: string }>,
): string {
  if (rows.length === 0 && (!columns || columns.length === 0)) return '';
  const cols =
    columns && columns.length > 0
      ? columns
      : Object.keys(rows[0] || {}).map((k) => ({ key: k, label: k }));
  const headerLine = cols.map((c) => escapeCsvCell(c.label)).join(',');
  const bodyLines = rows.map((row) => cols.map((c) => escapeCsvCell(row[c.key])).join(','));
  // Add UTF-8 BOM so Excel displays Bengali cleanly
  return `\uFEFF${[headerLine, ...bodyLines].join('\r\n')}`;
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  if (typeof document === 'undefined') return;
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function sanitizeRowForBackup(row: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(row)) {
    if (v && typeof v === 'object' && typeof (v as { toDate?: () => Date }).toDate === 'function') {
      out[k] = (v as { toDate: () => Date }).toDate().toISOString();
    } else if (v instanceof Date) {
      out[k] = v.toISOString();
    } else if (v !== undefined) {
      out[k] = v;
    }
  }
  return out;
}

export function buildBackupPayload(params: {
  scope: 'tenant' | 'all';
  candidateId?: string;
  data: Partial<Record<keyof BackupPayload['data'], Array<Record<string, unknown>>>>;
}): BackupPayload {
  const cleaned: BackupPayload['data'] = {};
  for (const [key, list] of Object.entries(params.data)) {
    if (Array.isArray(list)) {
      cleaned[key as keyof BackupPayload['data']] = list.map((item) => sanitizeRowForBackup(item));
    }
  }
  return {
    app: 'voter-math',
    version: BACKUP_FORMAT_VERSION,
    scope: params.scope,
    ...(params.candidateId ? { candidateId: params.candidateId } : {}),
    exportedAt: new Date().toISOString(),
    data: cleaned,
  };
}

export interface ValidatedRestoreResult {
  ok: boolean;
  error?: string;
  counts: BackupCollectionCounts;
  voters: Array<{
    name: string;
    guardian?: string;
    voterNo?: string;
    para: string;
    house?: string;
    center?: string;
    ward?: string;
    phone?: string;
    stance: 'mine' | 'thinking' | 'opponent' | 'hard' | 'away';
    voted: boolean;
    note?: string;
  }>;
  promises: Array<{
    title: string;
    para: string;
    location?: string;
    audience?: string;
    date?: string;
    category: 'road' | 'drain' | 'water' | 'education' | 'health' | 'drug' | 'other';
    status: 'given' | 'ongoing' | 'pending' | 'done';
    note?: string;
  }>;
  ledgers: Array<{
    type: 'agent' | 'worker' | 'booth' | 'meeting' | 'expense' | 'promise';
    title: string;
    subtitle?: string;
    phone?: string;
    para?: string;
    amount?: number;
    date?: string;
    note?: string;
  }>;
  movements: Array<{
    date: string;
    place: string;
    para: string;
    workerName?: string;
    housesVisited?: number;
    supportersFound?: number;
    problems?: string;
    metWith?: string;
    result?: string;
  }>;
  centerReports: Array<{
    centerName: string;
    ward?: string;
    totalVoters: number;
    votesCast: number;
    myVotes: number;
    opponentVotes: number;
    otherVotes?: number;
  }>;
}

const VALID_STANCES = new Set(['mine', 'thinking', 'opponent', 'hard', 'away']);
const VALID_PROMISE_CATS = new Set(['road', 'drain', 'water', 'education', 'health', 'drug', 'other']);
const VALID_PROMISE_STATUS = new Set(['given', 'ongoing', 'pending', 'done']);
const VALID_LEDGER_TYPES = new Set(['agent', 'worker', 'booth', 'meeting', 'expense', 'promise']);

function asBoundedStr(val: unknown, maxLen: number): string {
  return typeof val === 'string' ? val.trim().slice(0, maxLen) : val !== undefined && val !== null ? String(val).trim().slice(0, maxLen) : '';
}

function asNonNegNum(val: unknown): number {
  const n = Number(val);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

/**
 * Validates and sanitizes an uploaded JSON backup for SAFE append-only restore.
 * Never overwrites other candidates — caller always writes records scoped strictly to targetCandidateId.
 */
export function validateBackupRestorePayload(
  rawJson: string,
  targetCandidateId?: string,
  allowCrossTenant = false,
): ValidatedRestoreResult {
  const emptyCounts: BackupCollectionCounts = {
    voters: 0,
    ledgers: 0,
    promises: 0,
    centerReports: 0,
    movements: 0,
    workers: 0,
    tasks: 0,
    payments: 0,
  };
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: 'ফাইলটি সঠিক JSON ফরম্যাটে নয়।', counts: emptyCounts, voters: [], promises: [], ledgers: [], movements: [], centerReports: [] };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'ব্যাকআপ ফাইলের তথ্য পাওয়া যায়নি।', counts: emptyCounts, voters: [], promises: [], ledgers: [], movements: [], centerReports: [] };
  }

  const obj = parsed as Partial<BackupPayload>;
  if (obj.app !== 'voter-math' || !obj.data || typeof obj.data !== 'object') {
    return { ok: false, error: 'এটি ভোটের মাঠ অ্যাপের বৈধ ব্যাকআপ ফাইল নয়।', counts: emptyCounts, voters: [], promises: [], ledgers: [], movements: [], centerReports: [] };
  }

  if (!allowCrossTenant && obj.candidateId && targetCandidateId && obj.candidateId !== targetCandidateId) {
    return {
      ok: false,
      error: 'নিরাপত্তা কারণে অন্য প্রার্থীর ব্যাকআপ ফাইল এই অ্যাকাউন্টে রিস্টোর করা যাবে না।',
      counts: emptyCounts,
      voters: [],
      promises: [],
      ledgers: [],
      movements: [],
      centerReports: [],
    };
  }

  const voters: ValidatedRestoreResult['voters'] = [];
  if (Array.isArray(obj.data.voters)) {
    for (const r of obj.data.voters.slice(0, 500)) {
      if (!r || typeof r !== 'object') continue;
      const name = asBoundedStr(r.name, 120);
      if (!name) continue;
      const st = asBoundedStr(r.stance, 20);
      voters.push({
        name,
        guardian: asBoundedStr(r.guardian, 120),
        voterNo: asBoundedStr(r.voterNo, 60),
        para: asBoundedStr(r.para, 100) || 'সাধারণ পাড়া',
        house: asBoundedStr(r.house, 100),
        center: asBoundedStr(r.center, 140),
        ward: asBoundedStr(r.ward, 30),
        phone: asBoundedStr(r.phone, 24),
        stance: (VALID_STANCES.has(st) ? st : 'thinking') as ValidatedRestoreResult['voters'][number]['stance'],
        voted: Boolean(r.voted),
        note: asBoundedStr(r.note, 300),
      });
    }
  }

  const promises: ValidatedRestoreResult['promises'] = [];
  if (Array.isArray(obj.data.promises)) {
    for (const r of obj.data.promises.slice(0, 200)) {
      if (!r || typeof r !== 'object') continue;
      const title = asBoundedStr(r.title, 240);
      const para = asBoundedStr(r.para, 100);
      if (!title || !para) continue;
      const cat = asBoundedStr(r.category, 20);
      const st = asBoundedStr(r.status, 20);
      promises.push({
        title,
        para,
        location: asBoundedStr(r.location, 140),
        audience: asBoundedStr(r.audience, 120),
        date: asBoundedStr(r.date, 30),
        category: (VALID_PROMISE_CATS.has(cat) ? cat : 'other') as ValidatedRestoreResult['promises'][number]['category'],
        status: (VALID_PROMISE_STATUS.has(st) ? st : 'given') as ValidatedRestoreResult['promises'][number]['status'],
        note: asBoundedStr(r.note, 400),
      });
    }
  }

  const ledgers: ValidatedRestoreResult['ledgers'] = [];
  if (Array.isArray(obj.data.ledgers)) {
    for (const r of obj.data.ledgers.slice(0, 300)) {
      if (!r || typeof r !== 'object') continue;
      const title = asBoundedStr(r.title, 160);
      if (!title) continue;
      const t = asBoundedStr(r.type, 20);
      ledgers.push({
        type: (VALID_LEDGER_TYPES.has(t) ? t : 'expense') as ValidatedRestoreResult['ledgers'][number]['type'],
        title,
        subtitle: asBoundedStr(r.subtitle, 160),
        phone: asBoundedStr(r.phone, 24),
        para: asBoundedStr(r.para, 100),
        amount: asNonNegNum(r.amount),
        date: asBoundedStr(r.date, 30),
        note: asBoundedStr(r.note, 300),
      });
    }
  }

  const movements: ValidatedRestoreResult['movements'] = [];
  if (Array.isArray(obj.data.movements)) {
    for (const r of obj.data.movements.slice(0, 200)) {
      if (!r || typeof r !== 'object') continue;
      const place = asBoundedStr(r.place, 120);
      const date = asBoundedStr(r.date, 30);
      if (!place || !date) continue;
      movements.push({
        date,
        place,
        para: asBoundedStr(r.para, 100) || 'সাধারণ এলাকা',
        workerName: asBoundedStr(r.workerName, 120),
        housesVisited: asNonNegNum(r.housesVisited),
        supportersFound: asNonNegNum(r.supportersFound),
        problems: asBoundedStr(r.problems, 400),
        metWith: asBoundedStr(r.metWith, 160),
        result: asBoundedStr(r.result, 300),
      });
    }
  }

  const centerReports: ValidatedRestoreResult['centerReports'] = [];
  if (Array.isArray(obj.data.centerReports)) {
    for (const r of obj.data.centerReports.slice(0, 100)) {
      if (!r || typeof r !== 'object') continue;
      const centerName = asBoundedStr(r.centerName, 140);
      if (!centerName) continue;
      centerReports.push({
        centerName,
        ward: asBoundedStr(r.ward, 30),
        totalVoters: asNonNegNum(r.totalVoters),
        votesCast: asNonNegNum(r.votesCast),
        myVotes: asNonNegNum(r.myVotes),
        opponentVotes: asNonNegNum(r.opponentVotes),
        otherVotes: asNonNegNum(r.otherVotes),
      });
    }
  }

  return {
    ok: true,
    counts: {
      voters: voters.length,
      promises: promises.length,
      ledgers: ledgers.length,
      movements: movements.length,
      centerReports: centerReports.length,
      workers: Array.isArray(obj.data.workers) ? obj.data.workers.length : 0,
      tasks: Array.isArray(obj.data.tasks) ? obj.data.tasks.length : 0,
      payments: Array.isArray(obj.data.payments) ? obj.data.payments.length : 0,
    },
    voters,
    promises,
    ledgers,
    movements,
    centerReports,
  };
}
