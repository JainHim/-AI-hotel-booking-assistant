---
name: hotel-pricing-and-inventory
description: Enforces strict zero-caching and deterministic commercial calculation rules for hotel pricing, inventory, proposals, and negotiations. Adhere to this whenever inspecting, modifying, or extending pricing, inventory, or proposal code.
---

# Hotel Pricing and Inventory Engineering Rules

## 1. Absolute Zero-Caching Mandate
Under NO circumstances may any component, server route, service, or client-side hook cache hotel inventory, rates, pricing, discounts, or proposal calculations:
- **No In-Memory Caches**: Do not introduce module-level variables, Maps, global objects, or memoization caches for hotel configurations or quotes.
- **Fresh Filesystem Reads**: Every configuration lookup must read directly from `data/configs/${id}.json` using `fs.readFile()`.
- **No HTTP / Edge Caching**:
  - All API routes (`/api/chat`, `/api/configs`, `/api/configs/[id]`) must export:
    ```typescript
    export const dynamic = "force-dynamic";
    export const revalidate = 0;
    ```
  - Responses must include strict `Cache-Control: no-store, no-cache, must-revalidate` headers.
- **No Client-Side Data Caching**: All client `fetch()` requests for configurations or pricing must specify `cache: "no-store"` and `headers: { "Cache-Control": "no-cache" }`.
- **Immediate State Invalidation**: When switching hotel agents or editing configurations, previous proposal and message states must be purged immediately so no stale pricing carries over.

## 2. Deterministic Commercial Engine (Zero LLM Math)
- The Large Language Model (LLM) is strictly forbidden from calculating room totals, volume discounts, seasonal surcharges, service fees, resort charges, taxes, or negotiation concessions.
- All pricing and validation must be executed by pure TypeScript functions in `src/lib/engine/`:
  - `validateRequirements(requirements, config)`: Validates capacity, availability, and policy minimums.
  - `calculateProposal(requirements, config)`: Executes the sequential pricing pipeline:
    `BASE PRICE → SEASONAL → LOS DISCOUNT → VOLUME DISCOUNT → COMP ROOMS → PACKAGE REPLACEMENTS → SERVICE CHARGES → RESORT FEES → SUBTOTAL → TAX → TOTAL`.
  - `negotiateProposal(request, config)`: Applies config-governed concessions based on validated spend triggers.
- Every adjustment in a proposal must retain its audit basis (`basis` and `rate`) to allow unambiguous explainability.

## 3. Code Modularity & Google Coding Conventions
- **Naming**: Use `kebab-case` for file names and directories. Use `PascalCase` for React components and TypeScript interfaces. Use `camelCase` for functions and variables. Use `UPPER_SNAKE_CASE` for exported constants.
- **Strict Typing**: Eliminate `any`. Use strict TypeScript interfaces and Zod validation schemas.
- **Stateless Modules**: Engine modules must remain completely pure and functional without side effects.
