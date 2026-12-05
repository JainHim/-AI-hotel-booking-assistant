import { z } from "zod";

// ===== Tool parameter schemas (used by Vercel AI SDK) =====

export const requirementsSchema = z.object({
  event: z.object({
    startDate: z.string().describe("ISO date string, e.g. 2026-03-15"),
    endDate: z.string().describe("ISO date string, e.g. 2026-03-18"),
    attendees: z.number().int().positive(),
    eventType: z.string().optional().describe("e.g. conference, retreat, wedding"),
  }),
  rooms: z.object({
    quantity: z.number().int().min(0).default(0),
    preferredType: z
      .string()
      .optional()
      .describe(
        "Room type preference like 'standard', 'suite', 'ocean-view', or an exact room type ID from the config"
      ),
  }),
  meeting: z
    .object({
      plenaryNeeded: z.boolean().default(false),
      breakoutRooms: z.number().int().min(0).default(0),
      setupStyle: z.string().optional(),
    })
    .default({ plenaryNeeded: false, breakoutRooms: 0 }),
  catering: z
    .object({
      items: z
        .array(
          z.object({
            itemId: z.string().describe("Catering option ID from the hotel config"),
            guests: z.number().int().positive(),
            quantity: z.number().int().positive().describe("Number of times this meal/service is needed"),
          })
        )
        .default([]),
    })
    .default({ items: [] }),
  addOns: z
    .object({
      itemIds: z.array(z.string().describe("Add-on ID from the hotel config")).default([]),
    })
    .default({ itemIds: [] }),
  packages: z
    .object({
      packageIds: z.array(z.string().describe("Package ID from the hotel config")).default([]),
    })
    .default({ packageIds: [] }),
});

export const negotiationRequestSchema = z.object({
  requirements: requirementsSchema.optional().describe("Event requirements (can be omitted to reuse the active proposal)"),
  negotiationType: z.enum(["lower_rate", "add_value", "general"]).default("general").describe(
    "What the customer is asking for: lower_rate = reduce price, add_value = add something free, general = open negotiation"
  ),
  targetItemType: z
    .string()
    .optional()
    .describe("Which item type to negotiate on: rooms, catering, spaces, etc."),
});

// ===== Config validation schema =====

export const hotelConfigSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/, "ID must be lowercase alphanumeric with hyphens"),
  hotelName: z.string().min(1),
  description: z.string().min(1),
  currency: z.string().default("USD"),
  agentPersonality: z.string().min(1),
  upsellPriorities: z.array(z.string()),

  roomTypes: z.array(z.object({
    id: z.string(),
    name: z.string(),
    description: z.string(),
    maxAvailable: z.number().int().positive(),
    ratePerNight: z.number().positive(),
    amenities: z.array(z.string()),
    maxOccupancy: z.number().int().positive(),
  })).min(1, "At least one room type is required"),

  eventSpaces: z.array(z.object({
    id: z.string(),
    name: z.string(),
    description: z.string(),
    maxCapacity: z.number().int().positive(),
    ratePerDay: z.number().positive(),
    pricingModel: z.enum(["per_day", "per_event"]),
    setupStyles: z.array(z.string()),
    features: z.array(z.string()),
  })),

  cateringOptions: z.array(z.object({
    id: z.string(),
    name: z.string(),
    description: z.string(),
    pricePerPerson: z.number().positive(),
    category: z.enum(["breakfast", "lunch", "dinner", "break", "reception"]),
    minimumGuests: z.number().int().positive().optional(),
  })),

  addOns: z.array(z.object({
    id: z.string(),
    name: z.string(),
    description: z.string(),
    pricingModel: z.enum(["per_day", "per_person", "per_event", "flat"]),
    price: z.number().positive(),
  })),

  packages: z.array(z.object({
    id: z.string(),
    name: z.string(),
    description: z.string(),
    pricePerPerson: z.number().positive(),
    includes: z.array(z.string()),
    replaces: z.array(z.string()),
    minimumGuests: z.number().int().positive().optional(),
  })),

  pricingRules: z.object({
    volumeDiscounts: z.array(z.object({
      id: z.string(),
      description: z.string(),
      itemType: z.enum(["rooms", "catering", "all"]),
      minQuantity: z.number().int().positive(),
      discountPercent: z.number().positive().max(100),
    })),
    seasonalMultipliers: z.array(z.object({
      id: z.string(),
      name: z.string(),
      months: z.array(z.number().int().min(1).max(12)),
      multiplier: z.number().positive(),
      appliesTo: z.array(z.enum(["rooms", "event_spaces", "catering", "addons"])),
    })),
    lengthOfStayDiscounts: z.array(z.object({
      id: z.string(),
      minNights: z.number().int().positive(),
      discountPercent: z.number().positive().max(100),
      description: z.string(),
    })),
    complimentaryRooms: z.object({
      enabled: z.boolean(),
      paidRoomNightsPerComp: z.number().int().positive(),
    }),
    fees: z.object({
      serviceChargePercent: z.number().min(0).max(1),
      resortFeePerRoomPerNight: z.number().min(0),
      serviceChargeAppliesTo: z.array(z.enum(["catering", "addons"])),
    }),
    tax: z.object({
      rate: z.number().min(0).max(1),
      appliesTo: z.array(z.enum(["rooms", "event_spaces", "catering", "addons", "service_charge", "resort_fee"])),
    }),
  }),

  negotiation: z.object({
    enabled: z.boolean(),
    maxAdditionalDiscountPercent: z.number().min(0).max(100),
    rules: z.array(z.object({
      id: z.string(),
      description: z.string(),
      trigger: z.object({
        minRoomNights: z.number().int().positive().optional(),
        minTotalSpend: z.number().positive().optional(),
        minCateringSpend: z.number().positive().optional(),
      }),
      benefit: z.object({
        type: z.enum(["percentage_discount", "waive_item", "comp_item"]),
        itemId: z.string().optional(),
        discountPercent: z.number().positive().max(100).optional(),
        description: z.string(),
      }),
    })),
  }),

  policies: z.object({
    minimumRooms: z.number().int().min(0),
    attritionAllowancePercent: z.number().min(0).max(100),
    cancellationPolicy: z.string(),
    depositRequired: z.string(),
    checkInTime: z.string(),
    checkOutTime: z.string(),
    groupContactEmail: z.string().optional(),
  }),
});

/**
 * Validate a config for business rule consistency beyond schema.
 * Returns an array of error messages (empty = valid).
 */
export function validateConfigBusinessRules(config: z.infer<typeof hotelConfigSchema>): string[] {
  const errors: string[] = [];

  // Check for duplicate IDs within categories
  const checkDupes = (items: { id: string }[], category: string) => {
    const ids = items.map((i) => i.id);
    const dupes = ids.filter((id, i) => ids.indexOf(id) !== i);
    if (dupes.length > 0) {
      errors.push(`Duplicate IDs in ${category}: ${[...new Set(dupes)].join(", ")}`);
    }
  };

  checkDupes(config.roomTypes, "roomTypes");
  checkDupes(config.eventSpaces, "eventSpaces");
  checkDupes(config.cateringOptions, "cateringOptions");
  checkDupes(config.addOns, "addOns");
  checkDupes(config.packages, "packages");

  // Check seasonal multiplier month overlaps per appliesTo category
  const categories = ["rooms", "event_spaces", "catering", "addons"] as const;
  for (const cat of categories) {
    const monthMap = new Map<number, string[]>();
    for (const sm of config.pricingRules.seasonalMultipliers) {
      if (sm.appliesTo.includes(cat)) {
        for (const month of sm.months) {
          if (!monthMap.has(month)) monthMap.set(month, []);
          monthMap.get(month)!.push(sm.id);
        }
      }
    }
    for (const [month, ids] of monthMap) {
      if (ids.length > 1) {
        errors.push(
          `Seasonal multiplier overlap for "${cat}" in month ${month}: ${ids.join(", ")}`
        );
      }
    }
  }

  // Check package references valid item IDs
  const allItemIds = new Set([
    ...config.roomTypes.map((r) => r.id),
    ...config.eventSpaces.map((s) => s.id),
    ...config.cateringOptions.map((c) => c.id),
    ...config.addOns.map((a) => a.id),
  ]);
  for (const pkg of config.packages) {
    for (const inc of pkg.includes) {
      if (!allItemIds.has(inc)) {
        errors.push(`Package "${pkg.id}" includes unknown item: "${inc}"`);
      }
    }
    for (const rep of pkg.replaces) {
      if (!allItemIds.has(rep)) {
        errors.push(`Package "${pkg.id}" replaces unknown item: "${rep}"`);
      }
      if (!pkg.includes.includes(rep)) {
        errors.push(
          `Package "${pkg.id}" replaces "${rep}" but doesn't include it`
        );
      }
    }
  }

  // Check negotiation rule item references
  for (const rule of config.negotiation.rules) {
    if (rule.benefit.itemId && !allItemIds.has(rule.benefit.itemId)) {
      errors.push(
        `Negotiation rule "${rule.id}" references unknown item: "${rule.benefit.itemId}"`
      );
    }
  }

  return errors;
}
