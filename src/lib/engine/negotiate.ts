import type {
  HotelConfig,
  NegotiationRequest,
  NegotiationResult,
} from "@/types";
import { calculateProposal } from "./calculate";
import { calculateNights } from "./validate";

/**
 * Deterministic negotiation engine.
 *
 * The LLM sends negotiation intent (e.g., "customer wants lower room rate").
 * This engine:
 *   1. Calculates the base proposal from requirements + config
 *   2. Evaluates eligible concessions from config.negotiation.rules
 *   3. Picks the best eligible concession (or applies general discount)
 *   4. Recalculates the proposal with the concession applied
 *
 * The LLM cannot manufacture authority — only config-defined concessions are available.
 */
export function negotiateProposal(
  request: NegotiationRequest,
  config: HotelConfig
): NegotiationResult {
  if (!config.negotiation.enabled) {
    const baseProposal = calculateProposal(request.requirements, config);
    return {
      approved: false,
      reason:
        "Negotiation is not available for this property. The quoted rates are our best available group rates.",
      revisedProposal: baseProposal,
      alternatives: [],
    };
  }

  const { requirements, negotiationType, targetItemType } = request;

  // Calculate base proposal to determine spend levels
  const baseProposal = calculateProposal(requirements, config);

  // Calculate metrics for trigger evaluation
  const nights = calculateNights(
    requirements.event.startDate,
    requirements.event.endDate
  );
  const totalRoomNights = requirements.rooms.quantity * nights;
  const totalSpend = baseProposal.total;
  const cateringSpend = baseProposal.lineItems
    .filter((li) => {
      const isCatering = config.cateringOptions.some((c) => c.id === li.id);
      const isPackage = config.packages.some((p) => p.id === li.id);
      return isCatering || isPackage;
    })
    .reduce((sum, li) => sum + li.subtotal, 0);

  // Find eligible concessions based on triggers
  const eligibleRules = config.negotiation.rules.filter((rule) => {
    const { trigger } = rule;
    if (trigger.minRoomNights && totalRoomNights < trigger.minRoomNights)
      return false;
    if (trigger.minTotalSpend && totalSpend < trigger.minTotalSpend)
      return false;
    if (trigger.minCateringSpend && cateringSpend < trigger.minCateringSpend)
      return false;
    // For waive_item rules, the item must actually be present in the proposal
    if (rule.benefit.type === "waive_item" && rule.benefit.itemId) {
      const isPresent = baseProposal.lineItems.some((li) => li.id === rule.benefit.itemId);
      if (!isPresent) return false;
    }
    return true;
  });

  // Check if customer asked for a specific item concession (e.g. ballroom, AV)
  let selectedRule = null;

  if (targetItemType) {
    const lowerTarget = targetItemType.toLowerCase();
    // Check if an eligible rule specifically matches targetItemType
    selectedRule = eligibleRules.find(
      (r) =>
        r.id.toLowerCase().includes(lowerTarget) ||
        (r.benefit.itemId && r.benefit.itemId.toLowerCase().includes(lowerTarget)) ||
        r.benefit.description.toLowerCase().includes(lowerTarget) ||
        r.description.toLowerCase().includes(lowerTarget)
    );

    // If customer specifically asked for an item/rule that exists in hotel config, but did not qualify:
    if (!selectedRule) {
      const matchingConfigRule = config.negotiation.rules.find(
        (r) =>
          r.id.toLowerCase().includes(lowerTarget) ||
          (r.benefit.itemId && r.benefit.itemId.toLowerCase().includes(lowerTarget)) ||
          r.benefit.description.toLowerCase().includes(lowerTarget) ||
          r.description.toLowerCase().includes(lowerTarget)
      );

      if (matchingConfigRule) {
        const isItemBooked = matchingConfigRule.benefit.type !== "waive_item" ||
          !matchingConfigRule.benefit.itemId ||
          baseProposal.lineItems.some((li) => li.id === matchingConfigRule.benefit.itemId);

        const reasons: string[] = [];
        if (!isItemBooked) {
          reasons.push(`${matchingConfigRule.benefit.description} is not currently included in your event space booking`);
        }
        if (matchingConfigRule.trigger.minCateringSpend && cateringSpend < matchingConfigRule.trigger.minCateringSpend) {
          reasons.push(
            `requires at least $${matchingConfigRule.trigger.minCateringSpend.toLocaleString()} in catering spend (current: $${cateringSpend.toLocaleString()})`
          );
        }
        if (matchingConfigRule.trigger.minRoomNights && totalRoomNights < matchingConfigRule.trigger.minRoomNights) {
          reasons.push(
            `requires at least ${matchingConfigRule.trigger.minRoomNights} room-nights (current: ${totalRoomNights})`
          );
        }
        if (matchingConfigRule.trigger.minTotalSpend && totalSpend < matchingConfigRule.trigger.minTotalSpend) {
          reasons.push(
            `requires at least $${matchingConfigRule.trigger.minTotalSpend.toLocaleString()} in total spend (current: $${totalSpend.toLocaleString()})`
          );
        }

        return {
          approved: false,
          reason: `The requested concession (${matchingConfigRule.benefit.description}) does not qualify: ${reasons.join(", ")}.`,
          revisedProposal: baseProposal,
          alternatives: listAlternatives(config, totalRoomNights, totalSpend, cateringSpend),
        };
      }
    }
  }

  // Preference-based matching if not specifically selected yet
  if (!selectedRule) {
    if (negotiationType === "lower_rate" && targetItemType === "rooms") {
      selectedRule = eligibleRules.find(
        (r) =>
          r.benefit.type === "percentage_discount" ||
          (r.benefit.type === "comp_item" &&
            config.roomTypes.some((rt) => rt.id === r.benefit.itemId))
      );
    } else if (negotiationType === "add_value") {
      selectedRule = eligibleRules.find(
        (r) =>
          r.benefit.type === "waive_item" || r.benefit.type === "comp_item"
      );
    }
  }

  // Fallback: pick the first eligible rule
  if (!selectedRule && eligibleRules.length > 0) {
    selectedRule = eligibleRules[0];
  }

  // If no concession is eligible:
  if (!selectedRule) {
    const maxDiscount = config.negotiation.maxAdditionalDiscountPercent;
    const reason = maxDiscount > 0
      ? `Our current rates already reflect the best available group pricing. The maximum additional discount authority is ${maxDiscount}%, but this booking does not meet the qualifying thresholds.`
      : "The current proposal already reflects our best available group rates. No additional concessions are authorized under the hotel's configured rules for this booking size.";

    return {
      approved: false,
      reason,
      revisedProposal: baseProposal,
      alternatives: listAlternatives(config, totalRoomNights, totalSpend, cateringSpend),
    };
  }

  // Concession IS eligible: calculate the actual revised proposal deterministically
  const revisedProposal = calculateProposal(requirements, config, selectedRule);
  const saving = Math.round((baseProposal.total - revisedProposal.total) * 100) / 100;

  return {
    approved: true,
    concessionApplied: {
      ruleId: selectedRule.id,
      description: selectedRule.benefit.description,
      saving,
    },
    revisedProposal,
    alternatives: eligibleRules
      .filter((r) => r.id !== selectedRule!.id)
      .map((r) => r.benefit.description),
  };
}

/**
 * List what the customer could do to qualify for concessions.
 */
function listAlternatives(
  config: HotelConfig,
  currentRoomNights: number,
  currentSpend: number,
  currentCateringSpend: number
): string[] {
  const alts: string[] = [];

  for (const rule of config.negotiation.rules) {
    const { trigger } = rule;
    if (
      trigger.minRoomNights &&
      currentRoomNights < trigger.minRoomNights
    ) {
      alts.push(
        `Book ${trigger.minRoomNights}+ room-nights to qualify for: ${rule.benefit.description}`
      );
    }
    if (trigger.minTotalSpend && currentSpend < trigger.minTotalSpend) {
      alts.push(
        `Reach $${trigger.minTotalSpend.toLocaleString()}+ total spend to qualify for: ${rule.benefit.description}`
      );
    }
    if (
      trigger.minCateringSpend &&
      currentCateringSpend < trigger.minCateringSpend
    ) {
      alts.push(
        `Reach $${trigger.minCateringSpend.toLocaleString()}+ in F&B to qualify for: ${rule.benefit.description}`
      );
    }
  }

  return alts;
}
