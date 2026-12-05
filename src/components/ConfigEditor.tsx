"use client";

import { useState } from "react";
import type { HotelConfig } from "@/types";
import { hotelConfigSchema, validateConfigBusinessRules } from "@/lib/schemas";

interface ConfigEditorProps {
  initialConfig: HotelConfig | null;
  isNew?: boolean;
  onSaved: (savedConfig: HotelConfig) => void;
  onCancel: () => void;
}

const STARTER_CONFIG_TEMPLATE: Partial<HotelConfig> = {
  id: "new-hotel",
  hotelName: "New Hotel & Suites",
  description: "A premier destination hotel with comprehensive meeting facilities.",
  currency: "USD",
  agentPersonality: "You are a professional and courteous hotel group sales specialist.",
  upsellPriorities: ["deluxe-room", "av-standard"],
  roomTypes: [
    {
      id: "deluxe-room",
      name: "Deluxe King Room",
      description: "Comfortable 350 sq ft room with king bed",
      maxAvailable: 50,
      ratePerNight: 200,
      amenities: ["WiFi", "Coffee Maker"],
      maxOccupancy: 2,
    },
  ],
  eventSpaces: [
    {
      id: "meeting-hall",
      name: "Main Meeting Hall",
      description: "Spacious hall for conferences",
      maxCapacity: 150,
      ratePerDay: 1500,
      pricingModel: "per_day",
      setupStyles: ["theater", "classroom", "banquet"],
      features: ["Built-in projector", "Stage"],
    },
  ],
  cateringOptions: [
    {
      id: "lunch-buffet",
      name: "Executive Lunch Buffet",
      description: "Hot entrees, salads, and beverages",
      pricePerPerson: 45,
      category: "lunch",
    },
  ],
  addOns: [
    {
      id: "av-standard",
      name: "Standard AV Package",
      description: "Projector, screen, and wireless microphone",
      pricingModel: "per_day",
      price: 350,
    },
  ],
  packages: [],
  pricingRules: {
    volumeDiscounts: [
      {
        id: "room-vol-30",
        description: "10% discount on rooms for 30+ room-nights",
        itemType: "rooms",
        minQuantity: 30,
        discountPercent: 10,
      },
    ],
    seasonalMultipliers: [],
    lengthOfStayDiscounts: [],
    complimentaryRooms: {
      enabled: true,
      paidRoomNightsPerComp: 40,
    },
    fees: {
      serviceChargePercent: 0.2,
      resortFeePerRoomPerNight: 0,
      serviceChargeAppliesTo: ["catering"],
    },
    tax: {
      rate: 0.12,
      appliesTo: ["rooms", "event_spaces", "catering", "addons", "service_charge"],
    },
  },
  negotiation: {
    enabled: true,
    maxAdditionalDiscountPercent: 5,
    rules: [],
  },
  policies: {
    minimumRooms: 10,
    attritionAllowancePercent: 20,
    cancellationPolicy: "Full refund if cancelled 30+ days prior.",
    depositRequired: "25% deposit upon contract signing.",
    checkInTime: "3:00 PM",
    checkOutTime: "11:00 AM",
  },
};

export default function ConfigEditor({
  initialConfig,
  isNew = false,
  onSaved,
  onCancel,
}: ConfigEditorProps) {
  const configToDisplay = isNew
    ? STARTER_CONFIG_TEMPLATE
    : initialConfig || STARTER_CONFIG_TEMPLATE;

  const [jsonText, setJsonText] = useState(() =>
    JSON.stringify(configToDisplay, null, 2)
  );
  const [errors, setErrors] = useState<string[]>([]);
  const [successMessage, setSuccessMessage] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const handleFormat = () => {
    try {
      const parsed = JSON.parse(jsonText);
      setJsonText(JSON.stringify(parsed, null, 2));
      setErrors([]);
    } catch (e) {
      setErrors([`JSON Syntax Error: ${(e as Error).message}`]);
    }
  };

  const handleValidate = (): HotelConfig | null => {
    setSuccessMessage("");
    setErrors([]);

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(jsonText);
    } catch (e) {
      setErrors([`Invalid JSON syntax: ${(e as Error).message}`]);
      return null;
    }

    const schemaResult = hotelConfigSchema.safeParse(parsedJson);
    if (!schemaResult.success) {
      const schemaErrors = schemaResult.error.issues.map(
        (issue) => `${issue.path.join(".")}: ${issue.message}`
      );
      setErrors(schemaErrors);
      return null;
    }

    const businessErrors = validateConfigBusinessRules(schemaResult.data);
    if (businessErrors.length > 0) {
      setErrors(businessErrors);
      return null;
    }

    return schemaResult.data as HotelConfig;
  };

  const handleManualValidate = () => {
    const validConfig = handleValidate();
    if (validConfig) {
      setSuccessMessage("✓ Configuration is valid and passes all schema & business rules!");
    }
  };

  const handleSave = async () => {
    const validConfig = handleValidate();
    if (!validConfig) return;

    setIsSaving(true);
    setErrors([]);

    try {
      const url = isNew ? "/api/configs" : `/api/configs/${validConfig.id}`;
      const method = isNew ? "POST" : "PUT";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validConfig),
      });

      if (!res.ok) {
        const data = await res.json();
        setErrors([data.error || "Failed to save configuration"]);
        return;
      }

      const savedData = await res.json();
      setSuccessMessage("✓ Configuration saved successfully!");
      onSaved(savedData);
    } catch (err) {
      setErrors([`Network error: ${(err as Error).message}`]);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="bg-white border border-gray-200 rounded-xl shadow-xs overflow-hidden flex flex-col">
      {/* Editor Header / Toolbar */}
      <div className="bg-gray-50 border-b border-gray-200 px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-gray-900">
            {isNew
              ? "Create New Hotel Configuration"
              : `Editing: ${initialConfig?.hotelName || "Hotel Config"}`}
          </h2>
          <p className="text-xs text-gray-500">
            Edit rates, inventory, packages, volume discounts, seasonal pricing, or negotiation rules.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleFormat}
            className="px-3 py-1.5 text-xs font-medium bg-white border border-gray-300 rounded-lg hover:bg-gray-100 text-gray-700 cursor-pointer"
          >
            Format JSON
          </button>
          <button
            type="button"
            onClick={handleManualValidate}
            className="px-3 py-1.5 text-xs font-medium bg-white border border-gray-300 rounded-lg hover:bg-gray-100 text-gray-700 cursor-pointer"
          >
            Validate
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="px-3 py-1.5 text-xs font-medium bg-white border border-gray-300 rounded-lg hover:bg-gray-100 text-gray-700 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving}
            className="px-4 py-1.5 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors disabled:opacity-50 cursor-pointer"
          >
            {isSaving ? "Saving..." : isNew ? "Create Config" : "Save Changes"}
          </button>
        </div>
      </div>

      {/* Validation Messages */}
      {errors.length > 0 && (
        <div className="bg-red-50 border-b border-red-200 p-4 text-xs text-red-700">
          <div className="font-semibold mb-1">
            Validation Errors ({errors.length}):
          </div>
          <ul className="list-disc list-inside space-y-0.5 max-h-36 overflow-y-auto font-mono">
            {errors.map((err, i) => (
              <li key={i}>{err}</li>
            ))}
          </ul>
        </div>
      )}

      {successMessage && (
        <div className="bg-green-50 border-b border-green-200 p-3 text-xs font-medium text-green-800">
          {successMessage}
        </div>
      )}

      {/* JSON Code Area */}
      <div className="relative flex-1 p-4 bg-gray-900">
        <textarea
          value={jsonText}
          onChange={(e) => {
            setJsonText(e.target.value);
            setErrors([]);
            setSuccessMessage("");
          }}
          rows={28}
          spellCheck={false}
          className="w-full h-full font-mono text-xs text-green-400 bg-transparent border-none outline-none resize-none leading-relaxed"
          placeholder="Enter hotel JSON configuration..."
        />
      </div>
    </div>
  );
}
