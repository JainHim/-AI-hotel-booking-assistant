/**
 * @fileoverview API route for individual hotel configuration operations (GET, PUT, DELETE).
 * Enforces dynamic execution with zero caching.
 */

import { NextResponse } from "next/server";
import { getConfig, saveConfig, deleteConfig } from "@/lib/config-io";
import { hotelConfigSchema, validateConfigBusinessRules } from "@/lib/schemas";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const NO_CACHE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
  Pragma: "no-cache",
  Expires: "0",
};

interface RouteParams {
  params: Promise<{ id: string }>;
}

/**
 * GET /api/configs/[id]
 * Loads a single configuration fresh from disk.
 */
export async function GET(
  _req: Request,
  { params }: RouteParams
): Promise<NextResponse> {
  const { id } = await params;
  try {
    const config = await getConfig(id);
    return NextResponse.json(config, { headers: NO_CACHE_HEADERS });
  } catch {
    return NextResponse.json(
      { error: `Configuration "${id}" not found` },
      { status: 404, headers: NO_CACHE_HEADERS }
    );
  }
}

/**
 * PUT /api/configs/[id]
 * Updates an existing hotel configuration with full schema and business rule validation.
 */
export async function PUT(
  req: Request,
  { params }: RouteParams
): Promise<NextResponse> {
  const { id } = await params;
  try {
    const body = await req.json();

    if (body.id && body.id !== id) {
      return NextResponse.json(
        { error: "Config ID in body does not match route ID" },
        { status: 400, headers: NO_CACHE_HEADERS }
      );
    }
    body.id = id;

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
    return NextResponse.json(parsed.data, { headers: NO_CACHE_HEADERS });
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json(
      { error: "Failed to update configuration", details: errorMessage },
      { status: 500, headers: NO_CACHE_HEADERS }
    );
  }
}

/**
 * DELETE /api/configs/[id]
 * Removes a hotel configuration from disk.
 */
export async function DELETE(
  _req: Request,
  { params }: RouteParams
): Promise<NextResponse> {
  const { id } = await params;
  try {
    await deleteConfig(id);
    return NextResponse.json({ deleted: true, id }, { headers: NO_CACHE_HEADERS });
  } catch {
    return NextResponse.json(
      { error: `Configuration "${id}" not found or could not be deleted` },
      { status: 404, headers: NO_CACHE_HEADERS }
    );
  }
}
