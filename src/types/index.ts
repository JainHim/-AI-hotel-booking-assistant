// ==================== HOTEL CONFIG ====================

export interface HotelConfig {
  id: string;
  hotelName: string;
  description: string;
  currency: string;
  agentPersonality: string;
  upsellPriorities: string[];

  roomTypes: RoomType[];
  eventSpaces: EventSpace[];
  cateringOptions: CateringOption[];
  addOns: AddOn[];
  packages: Package[];
  pricingRules: PricingRules;
  negotiation: NegotiationConfig;
  policies: Policies;
}

export interface RoomType {
  id: string;
  name: string;
  description: string;
  maxAvailable: number;
  ratePerNight: number;
  amenities: string[];
  maxOccupancy: number;
}

export interface EventSpace {
  id: string;
  name: string;
  description: string;
  maxCapacity: number;
  ratePerDay: number;
  pricingModel: "per_day" | "per_event";
  setupStyles: string[];
  features: string[];
}

export interface CateringOption {
  id: string;
  name: string;
  description: string;
  pricePerPerson: number;
  category: "breakfast" | "lunch" | "dinner" | "break" | "reception";
  minimumGuests?: number;
}

export interface AddOn {
  id: string;
  name: string;
  description: string;
  pricingModel: "per_day" | "per_person" | "per_event" | "flat";
  price: number;
}

export interface Package {
  id: string;
  name: string;
  description: string;
  pricePerPerson: number;
  includes: string[];
  replaces: string[];
  minimumGuests?: number;
}

export interface VolumeDiscount {
  id: string;
  description: string;
  itemType: "rooms" | "catering" | "all";
  minQuantity: number;
  discountPercent: number;
}

export interface SeasonalMultiplier {
  id: string;
  name: string;
  months: number[];
  multiplier: number;
  appliesTo: ("rooms" | "event_spaces" | "catering" | "addons")[];
}

export interface LengthOfStayDiscount {
  id: string;
  minNights: number;
  discountPercent: number;
  description: string;
}

export interface ComplimentaryRooms {
  enabled: boolean;
  paidRoomNightsPerComp: number;
}

export interface Fees {
  serviceChargePercent: number;
  resortFeePerRoomPerNight: number;
  serviceChargeAppliesTo: ("catering" | "addons")[];
}

export interface Tax {
  rate: number;
  appliesTo: (
    | "rooms"
    | "event_spaces"
    | "catering"
    | "addons"
    | "service_charge"
    | "resort_fee"
  )[];
}

export interface PricingRules {
  volumeDiscounts: VolumeDiscount[];
  seasonalMultipliers: SeasonalMultiplier[];
  lengthOfStayDiscounts: LengthOfStayDiscount[];
  complimentaryRooms: ComplimentaryRooms;
  fees: Fees;
  tax: Tax;
}

export interface NegotiationRule {
  id: string;
  description: string;
  trigger: {
    minRoomNights?: number;
    minTotalSpend?: number;
    minCateringSpend?: number;
  };
  benefit: {
    type: "percentage_discount" | "waive_item" | "comp_item";
    itemId?: string;
    discountPercent?: number;
    description: string;
  };
}

export interface NegotiationConfig {
  enabled: boolean;
  maxAdditionalDiscountPercent: number;
  rules: NegotiationRule[];
}

export interface Policies {
  minimumRooms: number;
  attritionAllowancePercent: number;
  cancellationPolicy: string;
  depositRequired: string;
  checkInTime: string;
  checkOutTime: string;
  groupContactEmail?: string;
}

// ==================== REQUIREMENTS ====================

export interface CateringRequirement {
  itemId: string;
  guests: number;
  quantity: number;
}

export interface Requirements {
  event: {
    startDate: string;
    endDate: string;
    attendees: number;
    eventType?: string;
  };
  rooms: {
    quantity: number;
    preferredType?: string;
  };
  meeting: {
    plenaryNeeded: boolean;
    breakoutRooms: number;
    setupStyle?: string;
  };
  catering: {
    items: CateringRequirement[];
  };
  addOns: {
    itemIds: string[];
  };
  packages: {
    packageIds: string[];
  };
}

// ==================== VALIDATION RESULT ====================

export interface ValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  alternatives: Array<{
    issue: string;
    suggestion: string;
  }>;
  recommendations: string[];
  resolvedSelections: {
    roomTypeId: string;
    roomTypeName: string;
    eventSpaceIds: Array<{ id: string; name: string; purpose: string }>;
  };
}

// ==================== PROPOSAL ====================

export interface LineItem {
  id: string;
  description: string;
  category?: "rooms" | "event_spaces" | "catering" | "addons" | "packages";
  quantity: number;
  unitPrice: number;
  unit: string;
  duration: number;
  durationUnit: string;
  subtotal: number;
  adjustments?: Adjustment[];
}

export interface Adjustment {
  type:
    | "seasonal_surcharge"
    | "seasonal_discount"
    | "volume_discount"
    | "los_discount"
    | "comp_rooms"
    | "negotiation_discount"
    | "negotiation_waiver";
  description: string;
  appliedTo: string;
  basis: number;
  rate?: number;
  amount: number;
}

export interface Fee {
  type: "service_charge" | "resort_fee";
  description: string;
  amount: number;
}

export interface TaxLine {
  description: string;
  rate: number;
  taxableAmount: number;
  amount: number;
}

export interface Proposal {
  lineItems: LineItem[];
  adjustments: Adjustment[];
  fees: Fee[];
  taxes: TaxLine[];
  subtotal: number;
  totalTax: number;
  total: number;
}

// ==================== NEGOTIATION ====================

export interface NegotiationRequest {
  requirements: Requirements;
  negotiationType: "lower_rate" | "add_value" | "general";
  targetItemType?: string;
}

export interface NegotiationResult {
  approved: boolean;
  concessionApplied?: {
    ruleId: string;
    description: string;
    saving: number;
  };
  revisedProposal?: Proposal;
  reason?: string;
  alternatives: string[];
}
