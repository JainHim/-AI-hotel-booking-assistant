import type {
  HotelConfig,
  Requirements,
  Proposal,
  LineItem,
  Adjustment,
  Fee,
  TaxLine,
  NegotiationRule,
} from "@/types";
import { calculateNights } from "./validate";

/**
 * DETERMINISTIC PRICING ENGINE
 *
 * Pipeline (each step applies to the preceding result):
 *   BASE PRICE → SEASONAL → LOS DISCOUNT → VOLUME DISCOUNT →
 *   COMP ROOMS → PACKAGE REPLACEMENT → SERVICE CHARGES →
 *   RESORT FEES → NEGOTIATION CONCESSIONS → SUBTOTAL → TAX → TOTAL
 *
 * The LLM never performs arithmetic. This function is the sole
 * authority for all commercial calculations.
 */
export function calculateProposal(
  requirements: Requirements,
  config: HotelConfig,
  concession?: NegotiationRule
): Proposal {
  const lineItems: LineItem[] = [];
  const adjustments: Adjustment[] = [];
  const fees: Fee[] = [];

  const nights = calculateNights(
    requirements.event.startDate,
    requirements.event.endDate
  );
  const startMonth = new Date(requirements.event.startDate).getMonth() + 1;

  // Track totals by category for tax calculation
  let roomTotal = 0;
  let eventSpaceTotal = 0;
  let cateringTotal = 0;
  let addonTotal = 0;

  // =================================================================
  // 1. BUILD BASE LINE ITEMS
  // =================================================================

  // --- Rooms ---
  const roomType = resolveRoomType(requirements.rooms.preferredType, config);
  if (roomType) {
    const baseSubtotal =
      requirements.rooms.quantity * roomType.ratePerNight * nights;
    lineItems.push({
      id: roomType.id,
      description: roomType.name,
      category: "rooms",
      quantity: requirements.rooms.quantity,
      unitPrice: roomType.ratePerNight,
      unit: "per night",
      duration: nights,
      durationUnit: "nights",
      subtotal: baseSubtotal,
    });
    roomTotal = baseSubtotal;
  }

  // --- Event Spaces ---
  // Resolve from validation result: use meeting requirements
  const spacesToBook = resolveEventSpaces(requirements, config);
  for (const { space, days } of spacesToBook) {
    const sub = space.pricingModel === "per_event"
      ? space.ratePerDay * 1 // flat per event
      : space.ratePerDay * days;
    lineItems.push({
      id: space.id,
      description: space.name,
      category: "event_spaces",
      quantity: 1,
      unitPrice: space.ratePerDay,
      unit: space.pricingModel === "per_event" ? "per event" : "per day",
      duration: space.pricingModel === "per_event" ? 1 : days,
      durationUnit: space.pricingModel === "per_event" ? "event" : "days",
      subtotal: sub,
    });
    eventSpaceTotal += sub;
  }

  // --- Build set of replaced item IDs from packages ---
  const replacedItemIds = new Set<string>();
  for (const pkgId of requirements.packages.packageIds) {
    const pkg = config.packages.find((p) => p.id === pkgId);
    if (pkg) {
      pkg.replaces.forEach((id) => replacedItemIds.add(id));
    }
  }

  // --- Catering (skip items replaced by packages) ---
  for (const cItem of requirements.catering.items) {
    if (replacedItemIds.has(cItem.itemId)) continue;
    const option = config.cateringOptions.find((c) => c.id === cItem.itemId);
    if (!option) continue;
    const sub = option.pricePerPerson * cItem.guests * cItem.quantity;
    lineItems.push({
      id: option.id,
      description: option.name,
      category: "catering",
      quantity: cItem.guests,
      unitPrice: option.pricePerPerson,
      unit: "per person",
      duration: cItem.quantity,
      durationUnit: cItem.quantity === 1 ? "event" : "events",
      subtotal: sub,
    });
    cateringTotal += sub;
  }

  // --- Add-Ons (skip items replaced by packages) ---
  for (const addonId of requirements.addOns.itemIds) {
    if (replacedItemIds.has(addonId)) continue;
    const addon = config.addOns.find((a) => a.id === addonId);
    if (!addon) continue;
    let qty: number;
    let dur: number;
    let durUnit: string;
    let unit: string;

    switch (addon.pricingModel) {
      case "per_day":
        qty = 1;
        dur = nights;
        durUnit = "days";
        unit = "per day";
        break;
      case "per_person":
        qty = requirements.event.attendees;
        dur = 1;
        durUnit = "event";
        unit = "per person";
        break;
      case "per_event":
        qty = 1;
        dur = 1;
        durUnit = "event";
        unit = "per event";
        break;
      case "flat":
        qty = 1;
        dur = 1;
        durUnit = "";
        unit = "flat rate";
        break;
    }
    const sub = addon.price * qty * dur;
    lineItems.push({
      id: addon.id,
      description: addon.name,
      category: "addons",
      quantity: qty,
      unitPrice: addon.price,
      unit,
      duration: dur,
      durationUnit: durUnit,
      subtotal: sub,
    });
    addonTotal += sub;
  }

  // --- Packages ---
  for (const pkgId of requirements.packages.packageIds) {
    const pkg = config.packages.find((p) => p.id === pkgId);
    if (!pkg) continue;
    const pkgDays = nights; // package applies per day of event
    const sub = pkg.pricePerPerson * requirements.event.attendees * pkgDays;
    lineItems.push({
      id: pkg.id,
      description: pkg.name,
      category: "packages",
      quantity: requirements.event.attendees,
      unitPrice: pkg.pricePerPerson,
      unit: "per person",
      duration: pkgDays,
      durationUnit: "days",
      subtotal: sub,
    });
    // Package costs go into catering bucket for service charge purposes
    cateringTotal += sub;
  }

  // =================================================================
  // 2. SEASONAL ADJUSTMENT
  // =================================================================
  const seasonalMultiplier = findSeasonalMultiplier(startMonth, config);

  if (seasonalMultiplier) {
    const rate = seasonalMultiplier.multiplier;
    const isSurcharge = rate > 1;

    if (seasonalMultiplier.appliesTo.includes("rooms") && roomTotal > 0) {
      const adj = round(roomTotal * (rate - 1));
      adjustments.push({
        type: isSurcharge ? "seasonal_surcharge" : "seasonal_discount",
        description: `${seasonalMultiplier.name} (${formatPercent(rate - 1)} on rooms)`,
        appliedTo: "Rooms",
        basis: roomTotal,
        rate: rate - 1,
        amount: adj,
      });
      roomTotal = round(roomTotal * rate);
    }

    if (
      seasonalMultiplier.appliesTo.includes("event_spaces") &&
      eventSpaceTotal > 0
    ) {
      const adj = round(eventSpaceTotal * (rate - 1));
      adjustments.push({
        type: isSurcharge ? "seasonal_surcharge" : "seasonal_discount",
        description: `${seasonalMultiplier.name} (${formatPercent(rate - 1)} on event spaces)`,
        appliedTo: "Event Spaces",
        basis: eventSpaceTotal,
        rate: rate - 1,
        amount: adj,
      });
      eventSpaceTotal = round(eventSpaceTotal * rate);
    }

    if (
      seasonalMultiplier.appliesTo.includes("catering") &&
      cateringTotal > 0
    ) {
      const adj = round(cateringTotal * (rate - 1));
      adjustments.push({
        type: isSurcharge ? "seasonal_surcharge" : "seasonal_discount",
        description: `${seasonalMultiplier.name} (${formatPercent(rate - 1)} on catering)`,
        appliedTo: "Catering",
        basis: cateringTotal,
        rate: rate - 1,
        amount: adj,
      });
      cateringTotal = round(cateringTotal * rate);
    }

    if (seasonalMultiplier.appliesTo.includes("addons") && addonTotal > 0) {
      const adj = round(addonTotal * (rate - 1));
      adjustments.push({
        type: isSurcharge ? "seasonal_surcharge" : "seasonal_discount",
        description: `${seasonalMultiplier.name} (${formatPercent(rate - 1)} on add-ons)`,
        appliedTo: "Add-ons",
        basis: addonTotal,
        rate: rate - 1,
        amount: adj,
      });
      addonTotal = round(addonTotal * rate);
    }
  }

  // =================================================================
  // 3. LENGTH-OF-STAY DISCOUNT (rooms only)
  // =================================================================
  const losDiscount = findBestLosDiscount(nights, config);
  if (losDiscount && roomTotal > 0) {
    const discountAmt = round(roomTotal * (losDiscount.discountPercent / 100));
    adjustments.push({
      type: "los_discount",
      description: losDiscount.description,
      appliedTo: "Rooms",
      basis: roomTotal,
      rate: losDiscount.discountPercent / 100,
      amount: -discountAmt,
    });
    roomTotal = round(roomTotal - discountAmt);
  }

  // =================================================================
  // 4. VOLUME DISCOUNT (rooms)
  // =================================================================
  const totalRoomNights = requirements.rooms.quantity * nights;
  const volumeDiscount = findBestVolumeDiscount(
    totalRoomNights,
    "rooms",
    config
  );
  if (volumeDiscount && roomTotal > 0) {
    const discountAmt = round(
      roomTotal * (volumeDiscount.discountPercent / 100)
    );
    adjustments.push({
      type: "volume_discount",
      description: volumeDiscount.description,
      appliedTo: "Rooms",
      basis: roomTotal,
      rate: volumeDiscount.discountPercent / 100,
      amount: -discountAmt,
    });
    roomTotal = round(roomTotal - discountAmt);
  }

  // =================================================================
  // 5. COMPLIMENTARY ROOMS
  // =================================================================
  if (
    config.pricingRules.complimentaryRooms.enabled &&
    roomType &&
    totalRoomNights > 0
  ) {
    const compNights = Math.floor(
      totalRoomNights /
        config.pricingRules.complimentaryRooms.paidRoomNightsPerComp
    );
    if (compNights > 0) {
      // Comp room rate = current adjusted rate per room-night
      const adjustedRatePerNight = roomTotal / totalRoomNights;
      const compValue = round(compNights * adjustedRatePerNight);
      adjustments.push({
        type: "comp_rooms",
        description: `${compNights} complimentary room-night${compNights > 1 ? "s" : ""} (1 per ${config.pricingRules.complimentaryRooms.paidRoomNightsPerComp} paid)`,
        appliedTo: "Rooms",
        basis: adjustedRatePerNight,
        amount: -compValue,
      });
      roomTotal = round(roomTotal - compValue);
    }
  }

  // =================================================================
  // 6. SERVICE CHARGES
  // =================================================================
  const { fees: feeConfig } = config.pricingRules;
  let serviceChargeTotal = 0;

  if (feeConfig.serviceChargePercent > 0) {
    let serviceChargeBase = 0;
    if (feeConfig.serviceChargeAppliesTo.includes("catering")) {
      serviceChargeBase += cateringTotal;
    }
    if (feeConfig.serviceChargeAppliesTo.includes("addons")) {
      serviceChargeBase += addonTotal;
    }
    if (serviceChargeBase > 0) {
      serviceChargeTotal = round(
        serviceChargeBase * feeConfig.serviceChargePercent
      );
      fees.push({
        type: "service_charge",
        description: `${(feeConfig.serviceChargePercent * 100).toFixed(0)}% service charge on ${feeConfig.serviceChargeAppliesTo.join(" & ")}`,
        amount: serviceChargeTotal,
      });
    }
  }

  // =================================================================
  // 7. RESORT FEES
  // =================================================================
  let resortFeeTotal = 0;
  if (feeConfig.resortFeePerRoomPerNight > 0) {
    resortFeeTotal = round(
      feeConfig.resortFeePerRoomPerNight *
        requirements.rooms.quantity *
        nights
    );
    fees.push({
      type: "resort_fee",
      description: `Resort fee ($${feeConfig.resortFeePerRoomPerNight}/room/night)`,
      amount: resortFeeTotal,
    });
  }

  // =================================================================
  // 7b. NEGOTIATION CONCESSIONS (if approved)
  // =================================================================
  if (concession) {
    const { benefit } = concession;

    if (benefit.type === "waive_item" && benefit.itemId) {
      const item = lineItems.find((li) => li.id === benefit.itemId);
      if (item) {
        if (item.category === "event_spaces") {
          const waiveAmount = seasonalMultiplier?.appliesTo.includes("event_spaces")
            ? round(item.subtotal * seasonalMultiplier.multiplier)
            : item.subtotal;
          adjustments.push({
            type: "negotiation_waiver",
            description: `Concession: ${benefit.description}`,
            appliedTo: "Event Spaces",
            basis: waiveAmount,
            amount: -waiveAmount,
          });
          eventSpaceTotal = Math.max(0, round(eventSpaceTotal - waiveAmount));
        } else if (item.category === "catering") {
          const waiveAmount = seasonalMultiplier?.appliesTo.includes("catering")
            ? round(item.subtotal * seasonalMultiplier.multiplier)
            : item.subtotal;
          adjustments.push({
            type: "negotiation_waiver",
            description: `Concession: ${benefit.description}`,
            appliedTo: "Catering",
            basis: waiveAmount,
            amount: -waiveAmount,
          });
          cateringTotal = Math.max(0, round(cateringTotal - waiveAmount));
        } else if (item.category === "addons") {
          const waiveAmount = seasonalMultiplier?.appliesTo.includes("addons")
            ? round(item.subtotal * seasonalMultiplier.multiplier)
            : item.subtotal;
          adjustments.push({
            type: "negotiation_waiver",
            description: `Concession: ${benefit.description}`,
            appliedTo: "Add-ons",
            basis: waiveAmount,
            amount: -waiveAmount,
          });
          addonTotal = Math.max(0, round(addonTotal - waiveAmount));
        }
      }
    } else if (benefit.type === "percentage_discount") {
      const discountPercent = benefit.discountPercent ?? 0;
      if (discountPercent > 0 && roomTotal > 0) {
        const discountAmt = round(roomTotal * (discountPercent / 100));
        adjustments.push({
          type: "negotiation_discount",
          description: `Negotiated discount: ${benefit.description}`,
          appliedTo: "Rooms",
          basis: roomTotal,
          rate: discountPercent / 100,
          amount: -discountAmt,
        });
        roomTotal = Math.max(0, round(roomTotal - discountAmt));
      }
    } else if (benefit.type === "comp_item" && benefit.itemId) {
      const addon = config.addOns.find((a) => a.id === benefit.itemId);
      if (addon) {
        const compAmount = addon.price;
        adjustments.push({
          type: "negotiation_waiver",
          description: `Concession: ${benefit.description}`,
          appliedTo: "Add-ons",
          basis: compAmount,
          amount: -compAmount,
        });
        addonTotal = Math.max(0, round(addonTotal - compAmount));
      } else {
        const room = config.roomTypes.find((r) => r.id === benefit.itemId);
        if (room) {
          const compAmount = round(room.ratePerNight * nights);
          adjustments.push({
            type: "negotiation_waiver",
            description: `Concession: ${benefit.description}`,
            appliedTo: "Rooms",
            basis: compAmount,
            amount: -compAmount,
          });
          roomTotal = Math.max(0, round(roomTotal - compAmount));
        }
      }
    }
  }

  // =================================================================
  // 8. SUBTOTAL
  // =================================================================
  const subtotal = round(
    roomTotal +
      eventSpaceTotal +
      cateringTotal +
      addonTotal +
      serviceChargeTotal +
      resortFeeTotal
  );

  // =================================================================
  // 9. TAX
  // =================================================================
  const { tax } = config.pricingRules;
  let taxableAmount = 0;
  if (tax.appliesTo.includes("rooms")) taxableAmount += roomTotal;
  if (tax.appliesTo.includes("event_spaces")) taxableAmount += eventSpaceTotal;
  if (tax.appliesTo.includes("catering")) taxableAmount += cateringTotal;
  if (tax.appliesTo.includes("addons")) taxableAmount += addonTotal;
  if (tax.appliesTo.includes("service_charge"))
    taxableAmount += serviceChargeTotal;
  if (tax.appliesTo.includes("resort_fee")) taxableAmount += resortFeeTotal;

  const taxAmount = round(taxableAmount * tax.rate);
  const taxes: TaxLine[] = [
    {
      description: `${(tax.rate * 100).toFixed(1)}% tax`,
      rate: tax.rate,
      taxableAmount: round(taxableAmount),
      amount: taxAmount,
    },
  ];

  // Map adjustments back to line items for granular auditability
  const lineItemsWithAdjustments = lineItems.map((item) => {
    const itemAdjs = adjustments.filter((adj) => {
      if (item.category === "rooms" && adj.appliedTo === "Rooms") return true;
      if (item.category === "event_spaces" && adj.appliedTo === "Event Spaces") return true;
      if (item.category === "catering" && adj.appliedTo === "Catering") return true;
      if (item.category === "addons" && adj.appliedTo === "Add-ons") return true;
      return false;
    });
    return {
      ...item,
      adjustments: itemAdjs.length > 0 ? itemAdjs : undefined,
    };
  });

  const total = round(subtotal + taxAmount);

  return {
    lineItems: lineItemsWithAdjustments,
    adjustments,
    fees,
    taxes,
    subtotal: round(subtotal),
    totalTax: taxAmount,
    total,
  };
}

// =================================================================
// HELPERS
// =================================================================

function resolveRoomType(preferredType: string | undefined, config: HotelConfig) {
  if (!preferredType) {
    return config.roomTypes.reduce((cheapest, r) =>
      r.ratePerNight < cheapest.ratePerNight ? r : cheapest
    );
  }
  const byId = config.roomTypes.find((r) => r.id === preferredType);
  if (byId) return byId;
  const lower = preferredType.toLowerCase();
  const byName = config.roomTypes.find(
    (r) =>
      r.name.toLowerCase().includes(lower) ||
      r.id.toLowerCase().includes(lower)
  );
  return byName || config.roomTypes[0];
}

function resolveEventSpaces(requirements: Requirements, config: HotelConfig) {
  const result: Array<{ space: (typeof config.eventSpaces)[0]; days: number }> = [];
  const nights = calculateNights(requirements.event.startDate, requirements.event.endDate);
  const usedIds = new Set<string>();

  // Plenary
  if (requirements.meeting.plenaryNeeded) {
    const plenary = config.eventSpaces
      .filter((s) => s.maxCapacity >= requirements.event.attendees)
      .sort((a, b) => a.maxCapacity - b.maxCapacity)[0];
    if (plenary) {
      result.push({ space: plenary, days: nights });
      usedIds.add(plenary.id);
    }
  }

  // Breakouts
  if (requirements.meeting.breakoutRooms > 0) {
    const breakouts = config.eventSpaces
      .filter((s) => !usedIds.has(s.id))
      .sort((a, b) => a.maxCapacity - b.maxCapacity);
    for (
      let i = 0;
      i < Math.min(requirements.meeting.breakoutRooms, breakouts.length);
      i++
    ) {
      result.push({ space: breakouts[i], days: nights });
      usedIds.add(breakouts[i].id);
    }
  }

  return result;
}

function findSeasonalMultiplier(month: number, config: HotelConfig) {
  return config.pricingRules.seasonalMultipliers.find((s) =>
    s.months.includes(month)
  );
}

function findBestLosDiscount(nights: number, config: HotelConfig) {
  // Find the best (highest discount) that applies
  return config.pricingRules.lengthOfStayDiscounts
    .filter((d) => nights >= d.minNights)
    .sort((a, b) => b.discountPercent - a.discountPercent)[0];
}

function findBestVolumeDiscount(
  totalRoomNights: number,
  itemType: string,
  config: HotelConfig
) {
  return config.pricingRules.volumeDiscounts
    .filter(
      (d) =>
        (d.itemType === itemType || d.itemType === "all") &&
        totalRoomNights >= d.minQuantity
    )
    .sort((a, b) => b.discountPercent - a.discountPercent)[0];
}

export function round(n: number): number {
  return Math.round(n * 100) / 100;
}

function formatPercent(n: number): string {
  const pct = Math.abs(n * 100);
  return `${n >= 0 ? "+" : "-"}${pct.toFixed(0)}%`;
}
