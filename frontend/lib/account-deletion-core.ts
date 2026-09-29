export type DeletionUser = { id: string; is_anonymous?: boolean };

export class AccountDeletionError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

export async function deleteCurrentAccount(dependencies: {
  currentUser: () => Promise<DeletionUser | null>;
  deleteAuthUser: (userId: string) => Promise<void>;
  clearSession: () => Promise<void>;
}) {
  const user = await dependencies.currentUser();
  if (!user) throw new AccountDeletionError("You must be logged in to delete an account.", 401);
  if (user.is_anonymous) throw new AccountDeletionError("Anonymous sessions cannot use permanent account deletion.", 403);
  await dependencies.deleteAuthUser(user.id);
  try { await dependencies.clearSession(); } catch { /* The deleted account can no longer authenticate. */ }
  return user.id;
}
