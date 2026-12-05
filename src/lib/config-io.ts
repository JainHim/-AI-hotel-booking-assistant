/**
 * @fileoverview Configuration I/O module.
 * Provides disk-backed persistence for hotel configuration files.
 *
 * CRITICAL ARCHITECTURAL GUARANTEE:
 * No pricing, rates, or inventory configurations are cached in-memory.
 * Every read operation reads directly from the filesystem to ensure
 * that updates take immediate effect and no stale data is served.
 */

import { promises as fs } from "node:fs";
import path from "node:path";
import type { HotelConfig } from "@/types";

const CONFIG_DIR = path.join(process.cwd(), "data", "configs");

/**
 * Validates that an ID is a safe identifier without directory traversal characters.
 * @param id The configuration identifier.
 * @throws {Error} If the ID contains illegal characters or path traversal.
 */
function sanitizeConfigId(id: string): string {
  const cleanId = path.basename(id.trim());
  if (!/^[a-z0-9-]+$/.test(cleanId)) {
    throw new Error(`Invalid configuration ID format: "${id}". Must be lowercase alphanumeric with hyphens.`);
  }
  return cleanId;
}

/**
 * Ensures the configuration directory exists on disk.
 */
async function ensureConfigDirectory(): Promise<void> {
  await fs.mkdir(CONFIG_DIR, { recursive: true });
}

/**
 * Retrieves all hotel configurations directly from disk without caching.
 * @returns Promise resolving to an array of all HotelConfig objects.
 */
export async function getAllConfigs(): Promise<HotelConfig[]> {
  await ensureConfigDirectory();
  const fileNames = await fs.readdir(CONFIG_DIR);
  const jsonFiles = fileNames.filter((name) => name.endsWith(".json"));

  const configs: HotelConfig[] = [];
  for (const fileName of jsonFiles) {
    const rawContent = await fs.readFile(path.join(CONFIG_DIR, fileName), "utf-8");
    configs.push(JSON.parse(rawContent) as HotelConfig);
  }

  return configs;
}

/**
 * Retrieves a single hotel configuration by ID directly from disk without caching.
 * @param id The unique hotel configuration ID.
 * @returns Promise resolving to the HotelConfig.
 */
export async function getConfig(id: string): Promise<HotelConfig> {
  const safeId = sanitizeConfigId(id);
  const filePath = path.join(CONFIG_DIR, `${safeId}.json`);
  const rawContent = await fs.readFile(filePath, "utf-8");
  return JSON.parse(rawContent) as HotelConfig;
}

/**
 * Persists a hotel configuration to disk.
 * @param config The complete HotelConfig object to save.
 */
export async function saveConfig(config: HotelConfig): Promise<void> {
  await ensureConfigDirectory();
  const safeId = sanitizeConfigId(config.id);
  const filePath = path.join(CONFIG_DIR, `${safeId}.json`);
  await fs.writeFile(filePath, JSON.stringify(config, null, 2), "utf-8");
}

/**
 * Deletes a hotel configuration from disk by ID.
 * @param id The hotel configuration ID to remove.
 */
export async function deleteConfig(id: string): Promise<void> {
  const safeId = sanitizeConfigId(id);
  const filePath = path.join(CONFIG_DIR, `${safeId}.json`);
  await fs.unlink(filePath);
}

/**
 * Lightweight listing of all available hotel IDs and display names.
 * Directly reads from disk on every invocation.
 */
export async function listConfigs(): Promise<Array<{ id: string; hotelName: string }>> {
  const configs = await getAllConfigs();
  return configs.map((c) => ({ id: c.id, hotelName: c.hotelName }));
}
