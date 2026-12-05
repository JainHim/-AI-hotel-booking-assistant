"use client";

import { useState } from "react";
import HotelSelector from "@/components/HotelSelector";
import ChatInterface from "@/components/ChatInterface";

export default function ChatPage() {
  const [selectedConfigId, setSelectedConfigId] = useState("grand-metropolitan");

  return (
    <div className="max-w-6xl mx-auto px-4 py-6 space-y-4">
      {/* Top selector bar */}
      <HotelSelector
        selectedId={selectedConfigId}
        onSelect={setSelectedConfigId}
      />

      {/* Main chat surface */}
      <ChatInterface configId={selectedConfigId} />
    </div>
  );
}
