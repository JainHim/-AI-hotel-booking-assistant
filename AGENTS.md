<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Hotel Proposal Agent Architectural Guidelines

## Mandatory Rule: ZERO Caching of Pricing or Inventory
- **Never cache pricing, rates, or inventory anywhere** (no in-memory maps, no static caches, no React memoization of prices, no HTTP response caching).
- Every calculation must be freshly derived from the authoritative hotel configuration read directly from disk.
- All API routes dealing with configuration, pricing, or chat must specify `export const dynamic = 'force-dynamic'` and `export const revalidate = 0`.
- All client-side fetch requests must specify `cache: 'no-store'`.
- All calculations are pure, deterministic functions residing in `src/lib/engine/`.
- Refer to `.agents/skills/hotel-pricing-and-inventory/SKILL.md` for full requirements.

