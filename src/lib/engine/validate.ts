import type {
  HotelConfig,
  Requirements,
  ValidationResult,
} from "@/types";

/**
 * Validates customer requirements against hotel config.
 * Checks capacity, availability, and constraints.
 * Resolves preferred room types and recommends suitable event spaces.
 */
export function validateRequirements(
  requirements: Requirements,
  config: HotelConfig
): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const alternatives: Array<{ issue: string; suggestion: string }> = [];
  const recommendations: string[] = [];

  const { event, rooms, meeting, catering, packages: reqPackages } = requirements;

  // --- Calculate nights ---
  const nights = calculateNights(event.startDate, event.endDate);
  if (nights <= 0) {
    errors.push("End date must be after start date.");
  }

  // --- Resolve room type ---
  const resolvedRoom = resolveRoomType(rooms.preferredType, config);
  if (!resolvedRoom) {
    errors.push(
      `No room type matching preference "${rooms.preferredType}" found. Available types: ${config.roomTypes.map((r) => r.name).join(", ")}`
    );
  }

  // --- Check room availability ---
  if (resolvedRoom && rooms.quantity > resolvedRoom.maxAvailable) {
    errors.push(
      `Requested ${rooms.quantity} ${resolvedRoom.name} rooms but only ${resolvedRoom.maxAvailable} available.`
    );
  }

  // --- Check minimum room block ---
  if (rooms.quantity < config.policies.minimumRooms) {
    errors.push(
      `Minimum group booking requires ${config.policies.minimumRooms} rooms. You requested ${rooms.quantity}.`
    );
  }

  // --- Resolve event spaces ---
  const resolvedSpaces: Array<{ id: string; name: string; purpose: string }> =
    [];

  if (meeting.plenaryNeeded) {
    const plenary = findSmallestSuitableSpace(event.attendees, config);
    if (plenary) {
      resolvedSpaces.push({
        id: plenary.id,
        name: plenary.name,
        purpose: "plenary",
      });
      // Warn if space is oversized
      if (plenary.maxCapacity > event.attendees * 3) {
        warnings.push(
          `${plenary.name} (capacity ${plenary.maxCapacity}) may feel oversized for ${event.attendees} attendees.`
        );
        const better = config.eventSpaces
          .filter(
            (s) =>
              s.maxCapacity >= event.attendees &&
              s.maxCapacity < plenary.maxCapacity
          )
          .sort((a, b) => a.maxCapacity - b.maxCapacity)[0];
        if (better) {
          alternatives.push({
            issue: `${plenary.name} is very large for your group`,
            suggestion: `Consider ${better.name} (capacity ${better.maxCapacity}) for a more intimate setting`,
          });
        }
      }
    } else {
      errors.push(
        `No event space can accommodate ${event.attendees} attendees for plenary sessions. Largest space: ${config.eventSpaces.reduce((max, s) => (s.maxCapacity > max.maxCapacity ? s : max), config.eventSpaces[0]).name} (${config.eventSpaces.reduce((max, s) => (s.maxCapacity > max.maxCapacity ? s : max), config.eventSpaces[0]).maxCapacity} capacity).`
      );
    }
  }

  // --- Resolve breakout rooms ---
  if (meeting.breakoutRooms > 0) {
    const availableBreakouts = config.eventSpaces
      .filter(
        (s) =>
          !resolvedSpaces.some((rs) => rs.id === s.id) &&
          s.maxCapacity < event.attendees * 2 // Not the main plenary
      )
      .sort((a, b) => a.maxCapacity - b.maxCapacity);

    const needed = meeting.breakoutRooms;
    const assigned = availableBreakouts.slice(0, needed);
    if (assigned.length < needed) {
      warnings.push(
        `Requested ${needed} breakout rooms but only ${assigned.length} suitable spaces available.`
      );
    }
    for (const space of assigned) {
      resolvedSpaces.push({
        id: space.id,
        name: space.name,
        purpose: "breakout",
      });
    }
  }

  // --- Validate catering items ---
  for (const item of catering.items) {
    const cateringOption = config.cateringOptions.find(
      (c) => c.id === item.itemId
    );
    if (!cateringOption) {
      errors.push(
        `Catering item "${item.itemId}" not found. Available: ${config.cateringOptions.map((c) => c.id).join(", ")}`
      );
    } else if (
      cateringOption.minimumGuests &&
      item.guests < cateringOption.minimumGuests
    ) {
      errors.push(
        `${cateringOption.name} requires minimum ${cateringOption.minimumGuests} guests. You specified ${item.guests}.`
      );
    }
  }

  // --- Validate packages ---
  for (const pkgId of reqPackages.packageIds) {
    const pkg = config.packages.find((p) => p.id === pkgId);
    if (!pkg) {
      errors.push(
        `Package "${pkgId}" not found. Available: ${config.packages.map((p) => p.id).join(", ")}`
      );
    } else if (pkg.minimumGuests && event.attendees < pkg.minimumGuests) {
      errors.push(
        `${pkg.name} requires minimum ${pkg.minimumGuests} guests. You have ${event.attendees} attendees.`
      );
    }
  }

  // --- Recommendations ---
  // Suggest packages if none selected and catering items would be replaced
  if (reqPackages.packageIds.length === 0 && config.packages.length > 0) {
    for (const pkg of config.packages) {
      if (
        !pkg.minimumGuests ||
        event.attendees >= pkg.minimumGuests
      ) {
        const replaceable = catering.items.filter((ci) =>
          pkg.replaces.includes(ci.itemId)
        );
        if (replaceable.length > 0) {
          recommendations.push(
            `Consider the ${pkg.name} ($${pkg.pricePerPerson}/person) — it includes ${pkg.includes.join(", ")} and may offer savings over individual items.`
          );
        }
      }
    }
  }

  // Suggest upsells
  for (const upsellId of config.upsellPriorities.slice(0, 2)) {
    const addOn = config.addOns.find((a) => a.id === upsellId);
    const space = config.eventSpaces.find((s) => s.id === upsellId);
    const roomType = config.roomTypes.find((r) => r.id === upsellId);
    if (
      addOn &&
      !requirements.addOns.itemIds.includes(upsellId)
    ) {
      recommendations.push(
        `${addOn.name}: ${addOn.description} ($${addOn.price}/${addOn.pricingModel.replace("per_", "")})`
      );
    } else if (space && !resolvedSpaces.some((rs) => rs.id === upsellId)) {
      recommendations.push(
        `${space.name}: ${space.description} ($${space.ratePerDay}/${space.pricingModel.replace("per_", "")})`
      );
    } else if (roomType && resolvedRoom && roomType.id !== resolvedRoom.id && roomType.ratePerNight > resolvedRoom.ratePerNight) {
      recommendations.push(
        `Upgrade to ${roomType.name}: ${roomType.description} ($${roomType.ratePerNight}/night)`
      );
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    alternatives,
    recommendations,
    resolvedSelections: {
      roomTypeId: resolvedRoom?.id ?? "",
      roomTypeName: resolvedRoom?.name ?? "",
      eventSpaceIds: resolvedSpaces,
    },
  };
}

// --- Helpers ---

export function calculateNights(startDate: string, endDate: string): number {
  const start = new Date(startDate);
  const end = new Date(endDate);
  const diffMs = end.getTime() - start.getTime();
  return Math.round(diffMs / (1000 * 60 * 60 * 24));
}

/**
 * Resolves a preferred room type string to an actual RoomType.
 * Matches by ID first, then by partial name match, then defaults to cheapest.
 */
function resolveRoomType(
  preferredType: string | undefined,
  config: HotelConfig
) {
  if (!preferredType) {
    // Default to cheapest room type
    return config.roomTypes.reduce((cheapest, r) =>
      r.ratePerNight < cheapest.ratePerNight ? r : cheapest
    );
  }

  // Exact ID match
  const byId = config.roomTypes.find((r) => r.id === preferredType);
  if (byId) return byId;

  // Partial name match (case-insensitive)
  const lower = preferredType.toLowerCase();
  const byName = config.roomTypes.find(
    (r) =>
      r.name.toLowerCase().includes(lower) ||
      r.id.toLowerCase().includes(lower)
  );
  if (byName) return byName;

  // Explicit unsupported room preference: return null so validation flags it
  return null;
}

/**
 * Find the smallest event space that fits the given attendee count.
 */
function findSmallestSuitableSpace(attendees: number, config: HotelConfig) {
  return config.eventSpaces
    .filter((s) => s.maxCapacity >= attendees)
    .sort((a, b) => a.maxCapacity - b.maxCapacity)[0];
}
