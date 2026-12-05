"use client";

import { useEffect, useState } from "react";
import type { HotelConfig } from "@/types";

interface HotelSelectorProps {
  selectedId: string;
  onSelect: (id: string) => void;
  disabled?: boolean;
}

export default function HotelSelector({
  selectedId,
  onSelect,
  disabled = false,
}: HotelSelectorProps) {
  const [configs, setConfigs] = useState<HotelConfig[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/configs", {
      cache: "no-store",
      headers: { "Cache-Control": "no-cache" },
    })
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) {
          setConfigs(data);
          if (!selectedId && data.length > 0) {
            onSelect(data[0].id);
          }
        }
      })
      .catch((err) => console.error("Failed to load hotel configs:", err))
      .finally(() => setLoading(false));
  }, [selectedId, onSelect]);

  const selectedConfig = configs.find((c) => c.id === selectedId);

  return (
    <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-xs">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center text-xl font-bold">
            🏨
          </div>
          <div>
            <label
              htmlFor="hotel-agent-select"
              className="block text-xs font-semibold text-gray-500 uppercase tracking-wider"
            >
              Select Hotel Agent
            </label>
            <div className="flex items-center gap-2 mt-0.5">
              {loading ? (
                <span className="text-sm text-gray-400">Loading hotels...</span>
              ) : (
                <select
                  id="hotel-agent-select"
                  value={selectedId}
                  onChange={(e) => onSelect(e.target.value)}
                  disabled={disabled}
                  aria-label="Select Hotel Agent"
                  className="bg-gray-50 border border-gray-300 text-gray-900 text-sm font-semibold rounded-lg focus:ring-blue-500 focus:border-blue-500 block p-2 pr-8 cursor-pointer disabled:opacity-50"
                >
                  {configs.map((config) => (
                    <option key={config.id} value={config.id}>
                      {config.hotelName} ({config.id})
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>
        </div>

        {selectedConfig && (
          <div className="text-xs text-gray-500 max-w-md bg-gray-50 p-2.5 rounded-lg border border-gray-100">
            <span className="font-semibold text-gray-700">Personality: </span>
            <span className="italic">{selectedConfig.agentPersonality}</span>
          </div>
        )}
      </div>
    </div>
  );
}
