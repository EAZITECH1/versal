/** Shared UI + chat + chart types for Versal. */
export * from "@/lib/arbiter/types";

export interface UserRecord {
  id: string;
  email: string;
  name?: string | null;
  image?: string | null;
  createdAt: string;
  lastLoginAt: string;
}

export interface Candle {
  time: string | number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume?: number;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  citations?: string[];
  actionLabel?: string;
}
