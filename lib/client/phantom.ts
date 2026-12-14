"use client";

/**
 * Lightweight, zero-dependency read-only Phantom wallet connector.
 * Never requests private keys. Only reads the public address when the user clicks Connect.
 */
interface PhantomProvider {
  isPhantom?: boolean;
  publicKey?: { toString(): string };
  connect: (opts?: { onlyIfTrusted?: boolean }) => Promise<{ publicKey: { toString(): string } }>;
  disconnect?: () => Promise<void>;
}

function getProvider(): PhantomProvider | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { phantom?: { solana?: PhantomProvider }; solana?: PhantomProvider };
  return w.phantom?.solana || w.solana || null;
}

export function isPhantomAvailable(): boolean {
  return Boolean(getProvider()?.isPhantom);
}

export async function connectPhantomReadOnly(): Promise<{ address?: string; error?: string }> {
  const provider = getProvider();
  if (!provider) {
    return {
      error: "Phantom browser extension not detected — you can paste any Solana wallet address manually.",
    };
  }
  try {
    const res = await provider.connect();
    const address = res?.publicKey?.toString() || provider.publicKey?.toString();
    if (!address) return { error: "Wallet did not return a public address." };
    return { address };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Wallet connection cancelled." };
  }
}
