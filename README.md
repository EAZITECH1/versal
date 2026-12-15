# Versal

**Verifiable Pre-Trade Arbiter & Grounded Risk Memory for Autonomous Solana AI Trading Agents.**

*Data by Coingecko API.*

---

## Why Versal

Autonomous AI trading agents with capital fail in one transaction when they confuse ticker copycats, ignore thin Solana pool reserves, miss active freeze authorities, or repeat past mistakes. Operator teams have no reliable way to tell whether a loss came from market movement or an agent ignoring policy.

Versal sits in front of execution as a **deterministic policy arbiter**:

1. **Deterministic Rules (`R1–R13`) decide `APPROVE`, `CAUTION`, or `VETO`.** The LLM only writes a plain-English summary—it can never change or override a verdict.
2. **Every metric is grounded in CoinGecko.** Receipts store the exact endpoint, fetch timestamp, and response summary (`Show the API`).
3. **Every decision emits a chained SHA-256 receipt stamped with the live Solana slot.** Anyone can recompute the hash in the browser at `/verify/[id]`.
4. **Mem0 closes the learning loop.** Every VETO, policy breach, and 24-hour CoinGecko OHLCV settlement writes a receipt-linked lesson into Mem0 that automatically downgrades future risky setups (`Rule R10`).

---

## Architecture

```text
AI Agent (MCP / REST / Operator Console)
   │
   ▼  Trade Intent (token, side, USD size, optional wallet)
┌──────────────────────────────────────────────────────────┐
│ Versal Arbiter (lib/arbiter/engine.ts)                   │
│  1. Token & Copycat Resolution (CoinGecko Search/Token)  │
│  2. Liquidity, Slippage Est., Security, LP-Adj Holders   │
│  3. RWA Exemption (Tokenized Stocks / Treasuries)        │
│  4. Smart Money Top Traders + Mem0 Risk Recall (R10)     │
│  5. Deterministic Verdict: APPROVE | CAUTION | VETO      │
│  6. Chained SHA-256 Receipt + Live Solana Mainnet Slot   │
└──────────────────────────────────────────────────────────┘
   │
   ├──► /verify/[id] (Public client-side WebCrypto verifier + Tamper Test)
   ├──► /receipts    (Dispute Replay: Market Move vs Policy Breach)
   └──► /signals     (24h CoinGecko OHLCV Agent Call Settlement → Mem0 Post-Mortem)
```

---

## How Coingecko API is used

All market, pool, security, holder, smart-money, and OHLCV data in Versal flows through the official `@coingecko/coingecko-typescript` SDK in `lib/server/coingecko.ts` (Pro/Analyst `environment: "pro"` via `COINGECKO_API_KEY`, with built-in SDK retries and typed error handling):

- **Token & Copycat Resolution:** `/onchain/search/pools`, `/onchain/networks/solana/tokens/{mint}`, `/onchain/networks/solana/tokens/{mint}/pools` (`R1`, `R2`, `R3`, `R6`, `R8`).
- **Security & RWA Detection:** `/onchain/networks/solana/tokens/{mint}/info` (`gt_score`, `mint_authority`, `freeze_authority`, `is_honeypot`, `developer_holding_percentage`, `categories`) + `/rwas/list` (`R4`, `R5` RWA-aware exemption for tokenized stocks like `TSLAx`).
- **LP-Adjusted Top-10 Holders & Historical Growth:** `/onchain/networks/solana/tokens/{mint}/top_holders` (`R7`) excludes liquidity pool and burn addresses so healthy LP pools don't trigger false concentration warnings; `/onchain/networks/solana/tokens/{mint}/holders_chart` (`R13`) detects holder count decline and wash-pump divergence.
- **Active LP Drain Guard:** `/onchain/networks/solana/pools/{pool}/liquidity_events` (`R12`) tracks recent add/remove liquidity events to catch active LP withdrawals / slow rugs before the pool empties.
- **Smart Money Top Traders:** `/onchain/networks/solana/tokens/{mint}/top_traders` (`R11`) checks whether top traders are accumulating or have already exited.
- **Wallet Balances, PnL & Trustless Trade Audit:** `/onchain/wallets/{address}/balances` and `/onchain/wallets/{address}/pnl` (`R9` position-cap check), plus `/onchain/networks/solana/wallets/{address}/trades` inside Dispute Replay to independently audit on-chain swaps after a `VETO`.
- **24h OHLCV Settlement & Charts:** `/onchain/networks/solana/pools/{pool}/ohlcv/{minute|hour|day}` settles logged agent trade calls chronologically against actual candle highs and lows.
- **Token Radar & Dispute Context:** `/onchain/pools/megafilter`, `/onchain/networks/solana/trending_pools`, `/onchain/networks/solana/new_pools`, and `/news`.
- **Full Traceability:** Every call records an `ApiTrace` visible in the UI under **Show the API**.

---

## How Solana is used

Versal stays **non-custodial and zero-wallet by default** (no private keys ever requested):

- **Live Mainnet Slot Stamping (`lib/server/solana.ts`):** Every receipt records the live confirmed Solana mainnet slot from `getSlot`.
- **Direct RPC Token Audit Fallback:** `getAccountInfo` (`jsonParsed`), `getTokenSupply`, and `getTokenLargestAccounts` verify mint/freeze authorities and LP-adjusted top accounts directly on Solana.
- **Read-Only Agent Vault Awareness (`R9`):** AI agents or operators can pass any Solana agent vault/treasury public key to enforce max position % of total vault equity.

---

## How Mem0 is used

`lib/server/memory.ts` integrates the `mem0ai` SDK (`MemoryClient`) with two scopes:

- `versal:agent:<agentId>` — per-agent VETOs, policy breaches, and 24h signal post-mortems.
- `versal:global` — shared token-level rug/honeypot/copycat alerts.

Every write uses `infer: false` and attaches structured `metadata` (`mint`, `symbol`, `receipt_hash`, `severity`, `kind`) so each memory links back to its SHA-256 receipt. Retrieval uses Mem0 v2 metadata filters (`metadata.mint` for strict Rule `R10` token isolation and `metadata.receipt_hash` for receipt cross-checking). During any new check, **Rule R10** recalls matching risk memories and automatically downgrades `APPROVE → CAUTION` or `CAUTION → VETO`.

---

## Connecting External AI Agents (MCP & REST)

- **MCP Endpoint:** `POST /api/mcp` (Streamable HTTP JSON-RPC 2.0) exposing:
  - `versal_check_trade`
  - `versal_token_due_diligence`
  - `versal_register_signal`
  - `versal_get_reputation`
  - `versal_verify_receipt`
  - `versal_report_execution`
- **REST v1:**
  - `POST /api/v1/arbiter/check` (optional `x-api-key: vsl_live_...`)
  - `GET /api/v1/receipts/[id]` and `GET /api/v1/receipts/[id]/replay`
  - `POST /api/v1/signals` and `POST /api/v1/signals/[id]/settle`
  - `GET /api/v1/agents/[id]/reputation`

---

## Local Installation & Setup

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Configure environment:**
   ```bash
   cp .env.example .env
   ```
   Fill in `COINGECKO_API_KEY`, `MEM0_API_KEY`, `OPENROUTER_API_KEY`, and Google OAuth credentials (`AUTH_SECRET`, `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`).
3. **Run development server:**
   ```bash
   npm run dev
   ```
4. **Typecheck & production build:**
   ```bash
   npm run typecheck && npm run build
   ```

## Deploying to Vercel

1. Connect the repository to **Vercel**.
2. Add **Upstash Redis** from the Vercel Marketplace (populates `KV_REST_API_URL` and `KV_REST_API_TOKEN` automatically).
3. Add `COINGECKO_API_KEY`, `COINGECKO_API_TIER=pro`, `MEM0_API_KEY`, `OPENROUTER_API_KEY`, `SOLANA_RPC_URL`, `AUTH_SECRET`, `AUTH_URL`, `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`, and `CRON_SECRET` in Vercel Environment Variables.
4. `vercel.json` configures the `/api/cron/settle` cron job automatically.
