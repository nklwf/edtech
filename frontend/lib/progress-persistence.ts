import type { Completion } from "./progress-model";
import { mergeCompletions } from "./progress-model";
import { activeMockKey, acknowledgeCompletion, queueCompletion, readPending, type LocalStoragePort } from "./local-progress";

export interface ProgressTransport {
  currentUserId(): Promise<string | null>;
  save(userId: string, completion: Completion): Promise<void>;
  load(userId: string): Promise<Completion[]>;
}
export type SaveResult = { synced: boolean; error?: string };
const errorText = (error: unknown) => error instanceof Error ? error.message : String((error as { message?: string })?.message ?? "Progress sync failed.");

export function createProgressStore(transport: ProgressTransport, storage: LocalStoragePort) {
  async function assertOwner(userId: string) {
    if (await transport.currentUserId() !== userId) throw new Error("Account changed. This progress remains with its original user.");
  }
  async function send(userId: string, value: Completion): Promise<SaveResult> {
    try {
      await assertOwner(userId);
      await transport.save(userId, value);
      acknowledgeCompletion(storage, userId, value.session.session_id);
      return { synced: true };
    } catch (error) { return { synced: false, error: errorText(error) }; }
  }
  return {
    // A storage failure throws BEFORE navigation. The UI keeps the completed answers in memory.
    async save(userId: string, value: Completion): Promise<SaveResult> {
      queueCompletion(storage, userId, value);
      // A durable pending completion supersedes the active draft, even if the browser closes mid-request.
      if (value.mock) {
        const active = storage.getItem(activeMockKey(userId));
        if (active && JSON.parse(active).mock_id === value.session.session_id) storage.removeItem(activeMockKey(userId));
      }
      return send(userId, value);
    },
    async retry(userId: string) {
      const results: SaveResult[] = [];
      for (const value of readPending(storage, userId)) results.push(await send(userId, value));
      return results;
    },
    async load(userId: string) {
      await assertOwner(userId);
      const remote = await transport.load(userId);
      await assertOwner(userId);
      return mergeCompletions(remote, readPending(storage, userId));
    },
    pending(userId: string) { return readPending(storage, userId); },
  };
}
