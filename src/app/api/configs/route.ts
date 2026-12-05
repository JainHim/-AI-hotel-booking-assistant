/**
 * @fileoverview API route for listing and creating hotel configurations.
 * Guarantees dynamic, uncached reads and writes for real-time consistency.
 */

import { NextResponse } from "next/server";
import { getAllConfigs, saveConfig } from "@/lib/config-io";
import { hotelConfigSchema, validateConfigBusinessRules } from "@/lib/schemas";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const NO_CACHE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
  Pragma: "no-cache",
  Expires: "0",
};

/**
 * GET /api/configs
 * Lists all hotel configurations fresh from disk.
 */
export async function GET(): Promise<NextResponse> {
  try {
    const configs = await getAllConfigs();
    return NextResponse.json(configs, { headers: NO_CACHE_HEADERS });
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json(
      { error: "Failed to load hotel configurations", details: errorMessage },
      { status: 500, headers: NO_CACHE_HEADERS }
    );
  }
}

/**
 * POST /api/configs
 * Creates a brand-new hotel configuration after validating schema and business rules.
 */
export async function POST(req: Request): Promise<NextResponse> {
  try {
    const body = await req.json();

    const parsed = hotelConfigSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Schema validation failed", details: parsed.error.issues },
        { status: 400, headers: NO_CACHE_HEADERS }
      );
    }

    const businessErrors = validateConfigBusinessRules(parsed.data);
    if (businessErrors.length > 0) {
      return NextResponse.json(
        { error: "Business rule validation failed", details: businessErrors },
        { status: 400, headers: NO_CACHE_HEADERS }
      );
    }

    await saveConfig(parsed.data);
    return NextResponse.json(parsed.data, { status: 201, headers: NO_CACHE_HEADERS });
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json(
      { error: "Failed to create configuration", details: errorMessage },
      { status: 500, headers: NO_CACHE_HEADERS }
    );
  }
}
