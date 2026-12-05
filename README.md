# Hotel Group Proposal Agent

A configuration-driven conversational proposal agent for hotels.

The **LLM handles conversation** — understanding requests, asking clarifying questions, recommending upsells, and recognizing negotiation intent.

A **deterministic commercial engine handles business truth** — inventory, capacities, pricing, discounts, packages, fees, taxes, eligibility, and quote arithmetic.

> **Core invariant:** Hotel configuration is the single source of truth. Every `/api/chat` request loads the selected hotel configuration directly from disk, so configuration changes take effect on subsequent requests without restarting the application.

## Quick Start

### Prerequisites

* Node.js 18+
* One LLM API key

### 1. Configure the LLM

```bash
cp .env.example .env.local
```

For Google Gemini:

```env
LLM_PROVIDER=antigravity
GEMINI_API_KEY=your-api-key
```

Or OpenAI:

```env
LLM_PROVIDER=openai
OPENAI_API_KEY=your-api-key
```

### 2. Install and run

```bash
npm install
npm run build
npm start
```

Open:

* **Proposal Agent:** http://localhost:3000
* **Configuration Editor:** http://localhost:3000/config

For development with hot reload:

```bash
npm run dev
```

### 3. Run tests

```bash
npm test              # Deterministic commercial engine
npm run test:all      # Full verification suite
npm run test:live     # Runtime configuration mutation tests
npm run lint
```

The deterministic engine and test suites run without an LLM API key.

---

## What It Does

### Conversational Proposal Agent

Describe an event in natural language. The agent:

1. Extracts event requirements.
2. Asks progressive clarifying questions for missing information.
3. Validates requirements against hotel inventory and constraints.
4. Recommends relevant upgrades and add-ons.
5. Produces a structured, itemized proposal.
6. Handles negotiation requests using configured hotel concessions.
7. Recalculates the proposal deterministically after any approved concession.

Example:

> "We're hosting an executive retreat for 40 guests from October 15–18. We need rooms, meeting space, lunch and AV."

The resulting proposal includes line items, quantities, rates, adjustments, fees, taxes, and a final total.

### Hotel Configuration

The `/config` interface allows hotel operators to inspect and modify configuration without changing code, including:

* Room types, rates, availability and occupancy
* Event spaces and capacities
* Catering and add-ons
* Packages and package replacement rules
* Seasonal pricing
* Volume and length-of-stay discounts
* Complimentary room rules
* Service charges and resort fees
* Tax rules
* Negotiation concessions
* Hotel policies and agent personality

Configurations are stored in:

```text
data/configs/*.json
```

You can also **add a completely new hotel configuration** and use it immediately without code changes.

---

## Architecture

```text
                  Hotel Configuration
                  data/configs/*.json
                          │
                   fresh fs.readFile()
                          │
                          ▼
┌──────────────┐    ┌──────────────┐
│   Browser    │───▶│  /api/chat   │
└──────────────┘    └──────┬───────┘
                           │
                    Current HotelConfig
                           │
             ┌─────────────┴─────────────┐
             ▼                           ▼
      ┌─────────────┐           ┌─────────────────┐
      │ LLM / Agent │           │ Commercial      │
      │             │           │ Engine          │
      │ Intent      │           │                 │
      │ Clarify     │           │ Inventory       │
      │ Upsell      │           │ Pricing         │
      │ Negotiate   │           │ Discounts       │
      │ Present     │           │ Fees / Tax      │
      └──────┬──────┘           │ Quote Math      │
             │                  └────────┬────────┘
             └────────────┬─────────────┘
                          ▼
                   Structured Proposal
```

### Separation of Responsibilities

| Concern                        | Authority            |
| ------------------------------ | -------------------- |
| Natural-language understanding | LLM                  |
| Clarification and conversation | LLM                  |
| Upsell recommendations         | LLM + configuration  |
| Negotiation intent             | LLM                  |
| Inventory and capacities       | Configuration        |
| Rates and pricing rules        | Configuration        |
| Discounts, fees and taxes      | Configuration        |
| Eligibility and constraints    | Deterministic engine |
| Quote arithmetic               | Deterministic engine |
| Final commercial proposal      | Deterministic engine |

**The LLM never determines the final price.**

Money-bearing values such as unit prices, discounts, taxes, subtotals and totals are derived from the current hotel configuration and deterministic engine rather than trusted from model or client input.

Negotiation is also **fully automated**: the agent evaluates the hotel's configured concessions and either applies an eligible concession or explains why the request does not qualify. There is no human-in-the-loop.

---

## Pricing Pipeline

The commercial engine applies pricing in a deterministic order:

```text
Base prices
    ↓
Seasonal adjustments
    ↓
Length-of-stay discounts
    ↓
Volume discounts
    ↓
Complimentary rooms
    ↓
Service charges
    ↓
Resort fees
    ↓
Subtotal
    ↓
Configured taxes
    ↓
Grand total
```

Packages can replace configured individual items to prevent double charging.

Every proposal retains the calculation basis for its adjustments, making the resulting quote auditable.

---

## Included Hotels

### The Grand Metropolitan

Formal downtown luxury hotel.

* $249 base room rate
* Spring/fall seasonal surcharge
* Volume discounts
* Complimentary room-night program
* 22% F&B service charge
* 13% tax
* Configured ballroom concession based on F&B spend

### Sunset Bay Resort

Relaxed beachfront resort.

* $159 base room rate
* Summer peak pricing
* Winter value pricing
* Volume discounts
* $25 room/night resort fee
* 20% catering service charge
* 11.5% tax
* All-Day Meeting Package with replacement rules

The same event can therefore produce different proposals depending on the selected hotel configuration.

---

## Verification

The implementation includes comprehensive verification covering:

* Deterministic pricing and tax calculations
* Capacity and availability constraints
* Volume and length-of-stay discounts
* Complimentary rooms
* Packages and replacement rules
* Service charges and resort fees
* Progressive conversational clarification
* Upselling
* Negotiation and concession eligibility
* Unsupported inventory rejection
* Runtime configuration changes without restart
* Adding new hotels without code changes
* Hotel isolation when switching configurations
* Protection against client/model attempts to override configured pricing

See **[VERIFICATION.md](./VERIFICATION.md)** for the complete test scenarios, transcripts, runtime mutation tests, and calculation proofs.






NOTE: Negotiation part still needs tuning and some pieces of config need comprehensive testing.
