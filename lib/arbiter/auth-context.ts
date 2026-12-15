/**
 * Resolves caller identity for Versal API routes:
 *  - Agent API key (`x-api-key: vsl_live_...` or `Authorization: Bearer ...`)
 *  - Signed-in Google session (NextAuth)
 *  - Public demo fallback (`versal-playground`) for zero-friction agent/judge checks
 */
import "server-only";
import { auth } from "@/lib/auth";
import { authenticateApiKey, ensureDefaultAgents, getAgent } from "@/lib/arbiter/agents";
import type { Mandate } from "@/lib/arbiter/types";

export interface CallerContext {
  agentId: string;
  ownerId: string | null;
  mandate?: Partial<Mandate>;
  via: "api-key" | "session" | "public";
}

export async function resolveCaller(req: Request, requestedAgentId?: string | null): Promise<CallerContext> {
  const keyAgent = await authenticateApiKey(req);
  if (keyAgent) {
    return {
      agentId: keyAgent.id,
      ownerId: keyAgent.ownerId,
      mandate: keyAgent.mandate,
      via: "api-key",
    };
  }

  let session = null;
  try {
    session = await auth();
  } catch {
    session = null;
  }
  const userId = session?.user?.id || null;
  if (userId) {
    const agents = await ensureDefaultAgents(userId);
    const chosen = requestedAgentId
      ? (await getAgent(requestedAgentId)) || agents[0]
      : agents[0];
    return {
      agentId: chosen?.id || `ag_operator_${userId}`,
      ownerId: userId,
      mandate: chosen?.mandate,
      via: "session",
    };
  }

  return {
    agentId: requestedAgentId?.trim() || "versal-playground",
    ownerId: null,
    via: "public",
  };
}
