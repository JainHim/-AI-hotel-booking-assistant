import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import path from "path";
import type { HotelConfig, Requirements, NegotiationRequest } from "../src/types";
import { negotiateProposal } from "../src/lib/engine/negotiate";
import { calculateProposal } from "../src/lib/engine/calculate";
import { buildSystemPrompt } from "../src/lib/system-prompt";
import { negotiationRequestSchema } from "../src/lib/schemas";

const grandMetro: HotelConfig = JSON.parse(
  fs.readFileSync(
    path.join(__dirname, "../data/configs/grand-metropolitan.json"),
    "utf-8"
  )
);

describe("Negotiation Flow & Automated Concession Verification", () => {
  // Common eligible event: 20 rooms * 3 nights = 60 room nights, Grand Ballroom booked, $9,500 catering spend
  const eligibleRequirements: Requirements = {
    event: {
      startDate: "2026-06-10",
      endDate: "2026-06-13",
      attendees: 200,
    },
    rooms: { quantity: 20, preferredType: "standard-king" },
    meeting: { plenaryNeeded: true, breakoutRooms: 0 },
    catering: {
      items: [{ itemId: "plated-dinner", guests: 100, quantity: 1 }], // $9,500 > $8,000 threshold
    },
    addOns: { itemIds: [] },
    packages: { packageIds: [] },
  };

  // Common ineligible event: 10 rooms * 2 nights = 20 room nights, Grand Ballroom booked, $360 catering spend
  const ineligibleRequirements: Requirements = {
    event: {
      startDate: "2026-06-10",
      endDate: "2026-06-12",
      attendees: 20,
    },
    rooms: { quantity: 10, preferredType: "standard-king" },
    meeting: { plenaryNeeded: true, breakoutRooms: 0 },
    catering: {
      items: [{ itemId: "morning-break", guests: 20, quantity: 1 }], // $360 spend (far below $8,000)
    },
    addOns: { itemIds: [] },
    packages: { packageIds: [] },
  };

  // 1. "This is expensive, can you do anything better?" → negotiateProposal is invoked & evaluated
  it("1. 'This is expensive, can you do anything better?' evaluates configured rules and approves eligible concession", () => {
    const request: NegotiationRequest = {
      requirements: eligibleRequirements,
      negotiationType: "general",
    };

    const result = negotiateProposal(request, grandMetro);
    assert.equal(result.approved, true);
    assert.ok(result.concessionApplied);
    assert.equal(result.concessionApplied.ruleId, "ballroom-waiver");
    assert.ok(result.concessionApplied.saving > 0);
  });

  // 2. Eligible event → actual configured concession is reflected in revised proposal
  it("2. Eligible event: actual configured concession is reflected in revised proposal total and adjustments", () => {
    const baseProposal = calculateProposal(eligibleRequirements, grandMetro);
    const result = negotiateProposal(
      { requirements: eligibleRequirements, negotiationType: "add_value" },
      grandMetro
    );

    assert.equal(result.approved, true);
    assert.ok(result.revisedProposal);

    // Revised total must be strictly less than base total
    assert.ok(result.revisedProposal.total < baseProposal.total);

    // Saving must equal difference between base and revised totals
    const expectedSaving = Math.round((baseProposal.total - result.revisedProposal.total) * 100) / 100;
    assert.equal(result.concessionApplied?.saving, expectedSaving);

    // Revised proposal must contain negotiation_waiver adjustment
    const waiverAdj = result.revisedProposal.adjustments.find(
      (a) => a.type === "negotiation_waiver"
    );
    assert.ok(waiverAdj, "Revised proposal must contain negotiation_waiver adjustment");
    assert.equal(waiverAdj.amount, -10500); // 3 days * $3,500 ballroom rate
    assert.equal(waiverAdj.appliedTo, "Event Spaces");
  });

  // 3. Ineligible event → no unauthorized concession is applied
  it("3. Ineligible event: no unauthorized concession is applied and current total is maintained", () => {
    const baseProposal = calculateProposal(ineligibleRequirements, grandMetro);
    const result = negotiateProposal(
      { requirements: ineligibleRequirements, negotiationType: "general" },
      grandMetro
    );

    assert.equal(result.approved, false);
    assert.equal(result.concessionApplied, undefined);
    assert.ok(result.reason);
    assert.equal(result.revisedProposal?.total, baseProposal.total);
    assert.ok(result.alternatives.length > 0);
    assert.ok(result.alternatives.some((alt) => alt.includes("qualify")));
  });

  // 4. Explicit "give me 30% off" → does not create a 30% discount unless configuration authorizes it
  it("4. Explicit 'give me 30% off': does not create an unauthorized 30% discount", () => {
    const baseProposal = calculateProposal(ineligibleRequirements, grandMetro);
    const result = negotiateProposal(
      {
        requirements: ineligibleRequirements,
        negotiationType: "lower_rate",
        targetItemType: "rooms",
      },
      grandMetro
    );

    assert.equal(result.approved, false);
    assert.equal(result.revisedProposal?.total, baseProposal.total);
    // Ensure no 30% discount adjustment was injected
    const hasThirtyPercent = result.revisedProposal?.adjustments.some(
      (a) => a.rate === 0.3 || a.description.includes("30%")
    );
    assert.equal(hasThirtyPercent, false);
  });

  // 5. "Can you waive the ballroom?" → deterministic eligibility is respected
  it("5a. 'Can you waive the ballroom?': approved when F&B spend threshold is met", () => {
    const result = negotiateProposal(
      {
        requirements: eligibleRequirements,
        negotiationType: "add_value",
        targetItemType: "ballroom",
      },
      grandMetro
    );

    assert.equal(result.approved, true);
    assert.equal(result.concessionApplied?.ruleId, "ballroom-waiver");
  });

  it("5b. 'Can you waive the ballroom?': rejected with clear threshold criteria when F&B spend is insufficient", () => {
    const result = negotiateProposal(
      {
        requirements: ineligibleRequirements,
        negotiationType: "add_value",
        targetItemType: "ballroom",
      },
      grandMetro
    );

    assert.equal(result.approved, false);
    assert.ok(result.reason?.includes("requires at least $8,000 in catering spend"));
    assert.ok(result.alternatives.some((alt) => alt.includes("$8,000+ in F&B")));
  });

  // 6. Agent system prompt: never responds with "check with my manager" or equivalent human escalation
  it("6. System prompt explicitly mandates automated negotiation and forbids human escalation", () => {
    const prompt = buildSystemPrompt(grandMetro);

    // Must mandate automated negotiation
    assert.ok(prompt.includes("Negotiation is fully automated."));

    // Must forbid manager / human escalation
    assert.ok(prompt.includes("Never refer to a manager, salesperson, hotel staff, supervisor, or human approval."));
    assert.ok(prompt.includes("There is no human-in-the-loop."));

    // Must forbid promising discounts before tool results
    assert.ok(prompt.includes("Do not promise or imply a concession before the negotiation tool returns its result."));

    // Must require presenting only concessions from the deterministic engine
    assert.ok(prompt.includes("Only present concessions and revised pricing returned by the deterministic commercial engine."));
  });

  // 7. Security boundary: negotiationRequestSchema rejects client-supplied discount/money fields
  it("7. Security boundary: schema rejects client-injected monetary and discount fields", () => {
    const maliciousPayload = {
      requirements: eligibleRequirements,
      negotiationType: "lower_rate",
      // Injected unauthorized fields
      authorizedDiscountPercent: 50,
      customPrice: 100,
      forcedTotal: 5000,
      concessionId: "free-everything",
    };

    const parsed = negotiationRequestSchema.parse(maliciousPayload) as Record<string, unknown>;
    // Verify unauthorized fields were stripped by Zod
    assert.equal(parsed.authorizedDiscountPercent, undefined);
    assert.equal(parsed.customPrice, undefined);
    assert.equal(parsed.forcedTotal, undefined);
    assert.equal(parsed.concessionId, undefined);
  });
});
