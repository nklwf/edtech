import type { Completion } from "./progress-model";

export interface LocalStoragePort {
  readonly length: number;
  key(index: number): string | null;
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}
const prefix = (userId: string) => `spmcoach.pending.v2.${userId}.`;
const key = (userId: string, sessionId: string) => `${prefix(userId)}${encodeURIComponent(sessionId)}`;
export const activeMockKey = (userId: string) => `spmcoach.mock.active.v2.${userId}`;

export function readPending(storage: LocalStoragePort, userId: string): Completion[] {
  const found: Completion[] = [];
  for (let i = 0; i < storage.length; i++) {
    const name = storage.key(i);
    if (!name?.startsWith(prefix(userId))) continue;
    const raw = storage.getItem(name);
    if (!raw) continue;
    const item = JSON.parse(raw) as { userId: string; value: Completion };
    if (item.userId !== userId || !item.value?.session?.session_id || !Array.isArray(item.value.session.answers)) {
      throw new Error("A pending save could not be read. Its local data has been preserved.");
    }
    found.push(item.value);
  }
  return found;
}
export function queueCompletion(storage: LocalStoragePort, userId: string, value: Completion) {
  const name = key(userId, value.session.session_id);
  const previous = storage.getItem(name);
  const next = JSON.stringify({ userId, value });
  if (previous && previous !== next) throw new Error("Conflicting local completion for this session.");
  storage.setItem(name, next);
}
export function acknowledgeCompletion(storage: LocalStoragePort, userId: string, id: string) {
  storage.removeItem(key(userId, id));
}
