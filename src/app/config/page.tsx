"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import type { HotelConfig } from "@/types";
import ConfigEditor from "@/components/ConfigEditor";

export default function ConfigPage() {
  const [configs, setConfigs] = useState<HotelConfig[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingConfig, setEditingConfig] = useState<HotelConfig | null>(null);
  const [isCreatingNew, setIsCreatingNew] = useState(false);
  const [actionMessage, setActionMessage] = useState("");

  const refreshConfigs = async () => {
    try {
      const res = await fetch("/api/configs", {
        cache: "no-store",
        headers: { "Cache-Control": "no-cache" },
      });
      const data = await res.json();
      if (Array.isArray(data)) {
        setConfigs(data);
      }
    } catch (err) {
      console.error("Failed to load configs:", err);
    }
  };

  useEffect(() => {
    let ignore = false;
    async function fetchConfigs() {
      try {
        const res = await fetch("/api/configs", {
          cache: "no-store",
          headers: { "Cache-Control": "no-cache" },
        });
        const data = await res.json();
        if (!ignore && Array.isArray(data)) {
          setConfigs(data);
        }
      } catch (err) {
        console.error("Failed to load configs:", err);
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    }
    fetchConfigs();
    return () => {
      ignore = true;
    };
  }, []);

  const handleDelete = async (id: string, name: string) => {
    if (!confirm(`Are you sure you want to delete "${name}" (${id})?`)) return;

    try {
      const res = await fetch(`/api/configs/${id}`, { method: "DELETE" });
      if (res.ok) {
        setActionMessage(`Deleted config "${name}".`);
        if (editingConfig?.id === id) {
          setEditingConfig(null);
        }
        await refreshConfigs();
      } else {
        alert("Failed to delete config");
      }
    } catch (err) {
      alert(`Error: ${(err as Error).message}`);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            Hotel Agent Configurations
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            Configure inventory, pricing rules, seasonal rates, packages, and negotiation authority. Each configuration represents a distinct agent.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
          >
            ← Back to Chat
          </Link>
          <button
            onClick={() => {
              setEditingConfig(null);
              setIsCreatingNew(true);
            }}
            className="px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors cursor-pointer"
          >
            + Add New Config
          </button>
        </div>
      </div>

      {actionMessage && (
        <div className="p-3 bg-blue-50 border border-blue-200 text-blue-800 text-xs rounded-lg flex justify-between items-center">
          <span>{actionMessage}</span>
          <button
            onClick={() => setActionMessage("")}
            className="text-blue-600 hover:text-blue-800 font-bold"
          >
            ✕
          </button>
        </div>
      )}

      {/* Main View: Editor or List */}
      {isCreatingNew || editingConfig ? (
        <ConfigEditor
          initialConfig={editingConfig}
          isNew={isCreatingNew}
          onSaved={(saved) => {
            setIsCreatingNew(false);
            setEditingConfig(saved);
            setActionMessage(`Saved config "${saved.hotelName}" (${saved.id}).`);
            refreshConfigs();
          }}
          onCancel={() => {
            setIsCreatingNew(false);
            setEditingConfig(null);
          }}
        />
      ) : (
        <div className="space-y-4">
          {loading ? (
            <div className="text-center py-12 text-gray-400">
              Loading configurations...
            </div>
          ) : configs.length === 0 ? (
            <div className="text-center py-12 bg-white rounded-xl border border-gray-200">
              <p className="text-gray-500">No hotel configurations found.</p>
              <button
                onClick={() => setIsCreatingNew(true)}
                className="mt-3 text-sm text-blue-600 font-semibold underline"
              >
                Create your first configuration
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {configs.map((config) => (
                <div
                  key={config.id}
                  className="bg-white border border-gray-200 rounded-xl p-5 shadow-xs flex flex-col justify-between hover:border-blue-300 transition-colors"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-2xl">🏨</span>
                        <div>
                          <h2 className="text-lg font-bold text-gray-900">
                            {config.hotelName}
                          </h2>
                          <span className="inline-block px-2 py-0.5 bg-gray-100 text-gray-600 text-xs font-mono rounded">
                            {config.id}
                          </span>
                        </div>
                      </div>
                      <span className="px-2 py-1 bg-green-50 text-green-700 text-xs font-medium rounded-md border border-green-200">
                        Active
                      </span>
                    </div>

                    <p className="text-xs text-gray-600 mt-3 line-clamp-2">
                      {config.description}
                    </p>

                    {/* Stats pills */}
                    <div className="grid grid-cols-3 gap-2 my-4 text-center">
                      <div className="bg-gray-50 p-2 rounded-lg">
                        <div className="text-xs text-gray-400 font-medium">
                          Room Types
                        </div>
                        <div className="text-sm font-bold text-gray-800 mt-0.5">
                          {config.roomTypes?.length || 0}
                        </div>
                      </div>
                      <div className="bg-gray-50 p-2 rounded-lg">
                        <div className="text-xs text-gray-400 font-medium">
                          Event Spaces
                        </div>
                        <div className="text-sm font-bold text-gray-800 mt-0.5">
                          {config.eventSpaces?.length || 0}
                        </div>
                      </div>
                      <div className="bg-gray-50 p-2 rounded-lg">
                        <div className="text-xs text-gray-400 font-medium">
                          Packages
                        </div>
                        <div className="text-sm font-bold text-gray-800 mt-0.5">
                          {config.packages?.length || 0}
                        </div>
                      </div>
                    </div>

                    {/* Rules summary */}
                    <div className="text-xs text-gray-500 space-y-1 border-t border-gray-100 pt-3">
                      <div>
                        <span className="font-semibold text-gray-700">
                          Tax Rate:
                        </span>{" "}
                        {((config.pricingRules?.tax?.rate || 0) * 100).toFixed(1)}%
                      </div>
                      <div>
                        <span className="font-semibold text-gray-700">
                          Service Charge:
                        </span>{" "}
                        {((config.pricingRules?.fees?.serviceChargePercent || 0) * 100).toFixed(0)}%
                      </div>
                      <div>
                        <span className="font-semibold text-gray-700">
                          Resort Fee:
                        </span>{" "}
                        ${config.pricingRules?.fees?.resortFeePerRoomPerNight || 0}/room/night
                      </div>
                      <div>
                        <span className="font-semibold text-gray-700">
                          Volume Discounts:
                        </span>{" "}
                        {config.pricingRules?.volumeDiscounts?.length || 0} rule(s)
                      </div>
                      <div>
                        <span className="font-semibold text-gray-700">
                          Negotiation:
                        </span>{" "}
                        {config.negotiation?.enabled ? "Enabled" : "Disabled"} (max{" "}
                        {config.negotiation?.maxAdditionalDiscountPercent || 0}%)
                      </div>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center justify-end gap-2 mt-5 pt-3 border-t border-gray-100">
                    <button
                      onClick={() => handleDelete(config.id, config.hotelName)}
                      className="px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 rounded-md transition-colors cursor-pointer"
                    >
                      Delete
                    </button>
                    <button
                      onClick={() => {
                        setIsCreatingNew(false);
                        setEditingConfig(config);
                      }}
                      className="px-4 py-1.5 text-xs font-semibold text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-md transition-colors cursor-pointer"
                    >
                      Inspect & Edit
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
