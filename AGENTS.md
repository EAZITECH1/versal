# Versal Project Rules

## Architecture Rules
- **Deterministic Arbiter First:** Policy rules (`R1–R13` in `lib/arbiter/engine.ts`) determine `APPROVE`, `CAUTION`, or `VETO`. The LLM (`lib/server/llm.ts`) only writes plain-English summaries and must never alter a verdict.
- **No Mock or Hardcoded Market Data:** All prices, pool reserves, security flags, holders, smart-money traders, wallet balances, and news must come from live APIs.
- **Mem0 Metadata Filters:** Always pass `metadata.mint` when recalling token risk memory (`R10`) and `metadata.receipt_hash` when cross-checking receipts in `lib/server/memory.ts`.

---

# Coingecko TypeScript SDK — AI Prompt Rules

## Install

```bash
npm install @coingecko/coingecko-typescript
```

## Client Setup

```typescript
import Coingecko from '@coingecko/coingecko-typescript';

const client = new Coingecko({
  proAPIKey: process.env['COINGECKO_API_KEY'],
  environment: 'pro', // or 'demo' with demoAPIKey
  maxRetries: 2,
});
```

* Load API keys from environment variables (`COINGECKO_API_KEY`). Never hardcode.
* Initialize one reusable client instance in `lib/server/coingecko.ts`.

## Finding Methods

Methods map to endpoint paths using camelCase, but names are **not always predictable**
— path parameters like `{address}` may become part of the method name
(e.g. `getAddress()`, `getAddresses()`, `getNetwork()`, `getID()`).

**Before using any SDK method, you MUST verify the exact method name.** Do not guess.

1. Check the reference page: `https://docs.coingecko.com/reference/{operationId}.md`
2. Full method list: `https://docs.coingecko.com/docs/sdk-typescript-methods.md`
3. Inspect installed types in `node_modules/@coingecko/coingecko-typescript/resources/`.

## Error Handling

Catch specific SDK exceptions — never use bare `catch (e)` without checking the type.

```typescript
import Coingecko from '@coingecko/coingecko-typescript';

try {
  const response = await client.simple.price.get({ vs_currencies: 'usd', ids: 'bitcoin' });
} catch (err) {
  if (err instanceof Coingecko.RateLimitError) {
    // Back off — 429 received
  } else if (err instanceof Coingecko.NotFoundError) {
    // Invalid coin ID or endpoint
  } else if (err instanceof Coingecko.APIError) {
    console.log(err.status, err.headers);
  } else {
    throw err;
  }
}
```

## Rules

* ALWAYS use `@coingecko/coingecko-typescript`. Never use raw `fetch`/`axios`/`node-fetch` for CoinGecko endpoints.
* Rely on the SDK's built-in retry (`maxRetries`). Never write manual retry loops.
* Use SDK types for params and responses where applicable.
* Use the second argument for per-request overrides: `client.simple.price.get(params, { maxRetries: 5 })`.
