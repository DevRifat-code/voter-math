export type OfflineItemKind = 'voter' | 'movement' | 'centerReport';

export interface OfflineQueueItem {
  id: string;
  kind: OfflineItemKind;
  candidateId: string;
  actorUid?: string;
  payload: Record<string, unknown>;
  createdAt: string;
}

export interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}

export const OFFLINE_QUEUE_KEY = 'vm-offline-sync-queue-v1';

function resolveStorage(custom?: StorageLike): StorageLike | null {
  if (custom) return custom;
  if (typeof window !== 'undefined' && window.localStorage) {
    return window.localStorage;
  }
  return null;
}

export function readOfflineQueue(storage?: StorageLike): OfflineQueueItem[] {
  const s = resolveStorage(storage);
  if (!s) return [];
  try {
    const raw = s.getItem(OFFLINE_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is OfflineQueueItem =>
        Boolean(item) &&
        typeof item.id === 'string' &&
        (item.kind === 'voter' || item.kind === 'movement' || item.kind === 'centerReport') &&
        typeof item.candidateId === 'string' &&
        typeof item.payload === 'object' &&
        item.payload !== null,
    );
  } catch {
    return [];
  }
}

export function writeOfflineQueue(items: OfflineQueueItem[], storage?: StorageLike): void {
  const s = resolveStorage(storage);
  if (!s) return;
  try {
    s.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(items.slice(-200)));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function enqueueOfflineItem(
  item: Omit<OfflineQueueItem, 'id' | 'createdAt'> & { id?: string },
  storage?: StorageLike,
): OfflineQueueItem {
  const next: OfflineQueueItem = {
    id: item.id || `oq-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    kind: item.kind,
    candidateId: item.candidateId,
    actorUid: item.actorUid,
    payload: item.payload,
    createdAt: new Date().toISOString(),
  };
  const current = readOfflineQueue(storage);
  writeOfflineQueue([...current, next], storage);
  notifyQueueChanged();
  return next;
}

export function removeOfflineItem(id: string, storage?: StorageLike): OfflineQueueItem[] {
  const remaining = readOfflineQueue(storage).filter((x) => x.id !== id);
  writeOfflineQueue(remaining, storage);
  notifyQueueChanged();
  return remaining;
}

export function clearOfflineQueue(storage?: StorageLike): void {
  const s = resolveStorage(storage);
  if (!s) return;
  try {
    s.removeItem(OFFLINE_QUEUE_KEY);
  } catch {
    // ignore
  }
  notifyQueueChanged();
}

export function isLikelyNetworkError(err: unknown): boolean {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return true;
  const msg = (err instanceof Error ? err.message : String(err || '')).toLowerCase();
  return (
    msg.includes('offline') ||
    msg.includes('network') ||
    msg.includes('unavailable') ||
    msg.includes('failed to fetch') ||
    msg.includes('deadline-exceeded')
  );
}

export function formatSyncStatusBn(params: {
  isOnline: boolean;
  pendingCount: number;
  syncing: boolean;
}): string {
  if (!params.isOnline) {
    return params.pendingCount > 0
      ? `অফলাইন — ${params.pendingCount}টি এন্ট্রি সিঙ্কের অপেক্ষায়`
      : 'অফলাইন মোড — সংরক্ষিত তথ্য দেখানো হচ্ছে';
  }
  if (params.syncing) {
    return `সিঙ্ক হচ্ছে (${params.pendingCount}টি বাকি)...`;
  }
  if (params.pendingCount > 0) {
    return `${params.pendingCount}টি অফলাইন এন্ট্রি সিঙ্কের অপেক্ষায়`;
  }
  return 'সব তথ্য সিঙ্ক হয়েছে';
}

export function notifyQueueChanged(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('vm-offline-queue-changed'));
  }
}
