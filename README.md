# Versal

**Verifiable Pre-Trade Arbiter & Grounded Risk Memory for Autonomous Solana AI Trading Agents.**

*Data by Coingecko API.*

---

## Why Versal

Autonomous AI trading agents with capital fail in one transaction when they confuse ticker copycats, ignore thin Solana pool reserves, miss active freeze authorities, or repeat past mistakes. Operator teams have no reliable way to tell whether a loss came from market movement or an agent ignoring policy.

Versal sits in front of execution as a **deterministic policy arbiter**:

1. **Deterministic Rules (`R1–R13`) + 0–100 Safety Score decide `APPROVE`, `CAUTION`, or `VETO`.** Tokens are automatically classified from live CoinGecko data into **Tokenized RWA**, **Established Utility**, or **Long-Tail / Memecoin** tiers so blue-chips aren't falsely flagged while fresh launches face strict shell-token, wash-trade, and OHLCV dump guards. The LLM only writes a plain-English summary—it can never override a verdict.
2. **Every metric is grounded in CoinGecko.** Receipts store the exact endpoint, fetch timestamp, and response summary (`Show the API`).
3. **Every decision emits a chained SHA-256 receipt stamped with the live Solana slot.** Anyone can recompute the hash in the browser at `/verify/[id]`, and first-time visitors can walk through the entire system in 60 seconds at `/how-it-works`.
4. **Mem0 is the verifiable layer for every trade an agent takes—and every trade it skips.** Every arbiter verdict (`APPROVE`, `CAUTION`, `VETO`), every reported execution or skip (`versal_report_execution`), every policy breach, and every 24-hour CoinGecko OHLCV settlement is written to Mem0 Cloud linked to its SHA-256 `receipt_hash`, while risk lessons (`rug` / `breach` / `loss`) automatically downgrade repeat traps (`Rule R10`).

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

- **Token, Multi-Pool Depth & Copycat Resolution:** `/onchain/search/pools`, `/onchain/networks/solana/tokens/{mint}`, `/onchain/networks/solana/tokens/{mint}/pools` (`R1`, `R2` multi-pool depth + `$30K` configurable mandate floor, `R3`, `R6`, `R8`).
- **3-Tier Asset Classification & Security:** `/onchain/networks/solana/tokens/{mint}/info` (`gt_score`, `mint_authority`, `freeze_authority`, `is_honeypot`, `developer_holding_percentage`, `holders.count`, `categories`) + `/rwas/list` auto-classifies tokens into **Tokenized RWA** (`R4/R5` exemption), **Established Utility** (multi-pool depth, DAO/CEX vault exclusions, advisory-only `R11`), or **Long-Tail / Memecoin** (Shell-Token VETO when MCap ≥ `$1M` with `<100` holders, strict `>5%` dev holding, `<200` holder warning).
- **LP-Adjusted Top-10 Holders & Historical Growth:** `/onchain/networks/solana/tokens/{mint}/top_holders` (`R7`) excludes liquidity pools, burn addresses, and (for established assets) protocol/CEX vaults; `/onchain/networks/solana/tokens/{mint}/holders_chart` (`R13`) detects holder count decline and wash-pump divergence.
- **Volume, Holder-Aware Wash & OHLCV Price-Structure Guard (`R8`):** `/onchain/networks/solana/pools/{pool}/ohlcv/hour` (48h candles) checks 24h drawdown, single-hour crash candles, and `<20%` volume collapse alongside holder-aware wash-trade filtering (`>=150` holders distinguishes real breakouts from wash shells), while separating short-term **Execution Advisories** from structural safety.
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

**Mem0 serves as a verifiable memory layer for every trade an agent takes and every trade it skips—not only the ones it blocks.**

`lib/server/memory.ts` integrates the `mem0ai` SDK (`MemoryClient`) with two scopes:

- `versal:agent:<agentId>` — every persisted arbiter verdict (`APPROVE`, `CAUTION`, `VETO`), every agent execution and skip confirmation (`versal_report_execution`), policy breaches, and 24h signal post-mortems.
- `versal:global` — shared token-level rug/honeypot/copycat alerts.

Every write uses `infer: false` and attaches structured `metadata` (`mint`, `symbol`, `receipt_hash`, `severity`, `kind`) so each memory links back to its SHA-256 receipt and is live-verified on `/verify/[id]`. Compliant decisions and executions use `severity: "info"` so they build a complete verifiable audit trail without falsely triggering risk downgrades. Retrieval uses Mem0 v2 metadata filters (`metadata.mint` for strict Rule `R10` token isolation and `metadata.receipt_hash` for receipt cross-checking). During any new check, **Rule R10** recalls prior `rug` / `breach` / `loss` memories and automatically downgrades `APPROVE → CAUTION` or `CAUTION → VETO`.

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
