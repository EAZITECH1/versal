import NextAuth from "next-auth";
import { authConfig } from "@/lib/auth.config";
import { kvGet, kvSet } from "@/lib/server/kv";
import type { UserRecord } from "@/lib/types";

export function isGoogleAuthConfigured(): boolean {
  const id = process.env.AUTH_GOOGLE_ID || process.env.GOOGLE_CLIENT_ID;
  const secret = process.env.AUTH_GOOGLE_SECRET || process.env.GOOGLE_CLIENT_SECRET;
  return Boolean(id && secret && id.trim().length > 0 && secret.trim().length > 0);
}

async function upsertUserKv(data: {
  id: string;
  email: string;
  name?: string | null;
  image?: string | null;
}) {
  const now = new Date().toISOString();
  const existing = await kvGet<UserRecord>(`user:${data.id}`);
  const record: UserRecord = {
    id: data.id,
    email: data.email,
    name: data.name ?? existing?.name ?? null,
    image: data.image ?? existing?.image ?? null,
    createdAt: existing?.createdAt ?? now,
    lastLoginAt: now,
  };
  await kvSet(`user:${data.id}`, record);
  return record;
}

export const { handlers, signIn, signOut, auth } = NextAuth({
  ...authConfig,
  callbacks: {
    ...authConfig.callbacks,
    async signIn({ user, account }) {
      if (account?.provider === "google" && user?.email) {
        try {
          await upsertUserKv({
            id: user.id || account.providerAccountId,
            email: user.email,
            name: user.name,
            image: user.image,
          });
        } catch (err) {
          console.error("[Auth] Failed to persist user into KV store:", err);
        }
      }
      return true;
    },
  },
  secret: process.env.AUTH_SECRET || "versal_auth_dev_secret_replace_in_env_32chars",
  trustHost: true,
});
