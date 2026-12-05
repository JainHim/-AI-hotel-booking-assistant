"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export default function Navbar() {
  const pathname = usePathname();

  return (
    <nav className="bg-white border-b border-gray-200 px-6 py-3">
      <div className="max-w-7xl mx-auto flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-xl font-bold text-gray-900">🏨</span>
          <span className="text-lg font-semibold text-gray-900">
            Hotel Proposal Agent
          </span>
        </div>
        <div className="flex gap-1">
          <Link
            href="/"
            className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
              pathname === "/"
                ? "bg-blue-100 text-blue-700"
                : "text-gray-600 hover:bg-gray-100"
            }`}
          >
            💬 Chat
          </Link>
          <Link
            href="/config"
            className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
              pathname === "/config"
                ? "bg-blue-100 text-blue-700"
                : "text-gray-600 hover:bg-gray-100"
            }`}
          >
            ⚙️ Configuration
          </Link>
        </div>
      </div>
    </nav>
  );
}
