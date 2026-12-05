import { createGoogleGenerativeAI, google } from "@ai-sdk/google";
import { createOpenAI, openai } from "@ai-sdk/openai";
import type { LanguageModel } from "ai";

export type SupportedProvider = "antigravity" | "google" | "openai";

export interface ResolvedLLM {
  model: LanguageModel;
  provider: SupportedProvider;
  modelName: string;
}

/**
 * Resolves the configured LLM provider and model.
 * Defaults to Antigravity (Google Gemini) with full support for OpenAI.
 *
 * Configurable via:
 * - LLM_PROVIDER: "antigravity" | "google" | "openai" (default: "antigravity" if Gemini keys present, or auto-detected)
 * - LLM_MODEL: e.g. "gemini-2.5-flash", "gpt-4o"
 * - GEMINI_API_KEY / ANTIGRAVITY_API_KEY / GOOGLE_GENERATIVE_AI_API_KEY
 * - OPENAI_API_KEY
 */
export function getLLMModel(): ResolvedLLM {
  const configuredProvider = (process.env.LLM_PROVIDER || "").trim().toLowerCase();

  const isExplicitOpenAI = configuredProvider === "openai";
  const isExplicitAntigravity =
    configuredProvider === "antigravity" ||
    configuredProvider === "google" ||
    configuredProvider === "gemini";

  const googleKey =
    process.env.ANTIGRAVITY_API_KEY ||
    process.env.GEMINI_API_KEY ||
    process.env.GOOGLE_GENERATIVE_AI_API_KEY ||
    process.env.GOOGLE_API_KEY;

  const openaiKey = process.env.OPENAI_API_KEY;

  // If OpenAI is explicitly requested, or if only OpenAI key is present and Antigravity is not forced:
  const useOpenAI =
    isExplicitOpenAI ||
    (!isExplicitAntigravity && Boolean(openaiKey) && !googleKey);

  if (useOpenAI) {
    const modelName = process.env.LLM_MODEL || "gpt-4o";
    const client = openaiKey
      ? createOpenAI({
          apiKey: openaiKey,
          baseURL: process.env.OPENAI_BASE_URL,
        })
      : openai;

    return {
      model: client(modelName),
      provider: "openai",
      modelName,
    };
  }

  // Default: Antigravity / Google Gemini
  const modelName = process.env.LLM_MODEL || "gemini-2.5-flash";
  const client = googleKey
    ? createGoogleGenerativeAI({
        apiKey: googleKey,
        baseURL: process.env.ANTIGRAVITY_BASE_URL || process.env.GOOGLE_BASE_URL,
      })
    : google;

  return {
    model: client(modelName),
    provider: "antigravity",
    modelName,
  };
}

/**
 * Validates that required API credentials exist for the resolved provider.
 */
export function validateLLMCredentials(): { valid: boolean; error?: string; provider: SupportedProvider } {
  const { provider } = getLLMModel();

  if (provider === "openai") {
    const key = process.env.OPENAI_API_KEY;
    if (!key) {
      return {
        valid: false,
        provider: "openai",
        error: "OpenAI is configured (or detected) but OPENAI_API_KEY is not set in .env.local.",
      };
    }
    return { valid: true, provider: "openai" };
  }

  // Antigravity / Google
  const key =
    process.env.ANTIGRAVITY_API_KEY ||
    process.env.GEMINI_API_KEY ||
    process.env.GOOGLE_GENERATIVE_AI_API_KEY ||
    process.env.GOOGLE_API_KEY;

  if (!key && !process.env.OPENAI_API_KEY) {
    return {
      valid: false,
      provider: "antigravity",
      error:
        "No LLM API key detected. Please configure GEMINI_API_KEY (or ANTIGRAVITY_API_KEY) for Antigravity/Google, or OPENAI_API_KEY for OpenAI in .env.local.",
    };
  }

  return { valid: true, provider: "antigravity" };
}
