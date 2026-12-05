import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { getLLMModel, validateLLMCredentials } from "../src/lib/llm-provider";

describe("LLM Provider & Antigravity/OpenAI Configuration", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    delete process.env.LLM_PROVIDER;
    delete process.env.LLM_MODEL;
    delete process.env.GEMINI_API_KEY;
    delete process.env.ANTIGRAVITY_API_KEY;
    delete process.env.GOOGLE_GENERATIVE_AI_API_KEY;
    delete process.env.GOOGLE_API_KEY;
    delete process.env.OPENAI_API_KEY;
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it("1. Defaults to Antigravity (Google Gemini) provider and gemini-2.5-flash model", () => {
    const resolved = getLLMModel();
    assert.equal(resolved.provider, "antigravity");
    assert.equal(resolved.modelName, "gemini-2.5-flash");
  });

  it("2. Explicitly configures Antigravity provider", () => {
    process.env.LLM_PROVIDER = "antigravity";
    const resolved = getLLMModel();
    assert.equal(resolved.provider, "antigravity");
  });

  it("3. Configures custom model for Antigravity (e.g. gemini-1.5-pro)", () => {
    process.env.LLM_PROVIDER = "antigravity";
    process.env.LLM_MODEL = "gemini-1.5-pro";
    const resolved = getLLMModel();
    assert.equal(resolved.provider, "antigravity");
    assert.equal(resolved.modelName, "gemini-1.5-pro");
  });

  it("4. Configures OpenAI provider when LLM_PROVIDER=openai", () => {
    process.env.LLM_PROVIDER = "openai";
    const resolved = getLLMModel();
    assert.equal(resolved.provider, "openai");
    assert.equal(resolved.modelName, "gpt-4o");
  });

  it("5. Auto-detects OpenAI if only OPENAI_API_KEY is present", () => {
    process.env.OPENAI_API_KEY = "sk-test-key";
    const resolved = getLLMModel();
    assert.equal(resolved.provider, "openai");
  });

  it("6. Favors Antigravity when GEMINI_API_KEY is present even if OPENAI_API_KEY is present unless forced", () => {
    process.env.GEMINI_API_KEY = "gemini-test-key";
    process.env.OPENAI_API_KEY = "sk-test-key";
    const resolved = getLLMModel();
    assert.equal(resolved.provider, "antigravity");
  });

  it("7. Validates credentials and returns informative error when no key is set", () => {
    const credCheck = validateLLMCredentials();
    assert.equal(credCheck.valid, false);
    assert.match(credCheck.error || "", /GEMINI_API_KEY|ANTIGRAVITY_API_KEY|OPENAI_API_KEY/);
  });

  it("8. Validates credentials successfully when GEMINI_API_KEY is present", () => {
    process.env.GEMINI_API_KEY = "AIzaSy...";
    const credCheck = validateLLMCredentials();
    assert.equal(credCheck.valid, true);
    assert.equal(credCheck.provider, "antigravity");
  });

  it("9. Validates credentials successfully when OPENAI_API_KEY is present and selected", () => {
    process.env.LLM_PROVIDER = "openai";
    process.env.OPENAI_API_KEY = "sk-test...";
    const credCheck = validateLLMCredentials();
    assert.equal(credCheck.valid, true);
    assert.equal(credCheck.provider, "openai");
  });
});
