import { streamText, tool, stepCountIs, convertToModelMessages } from "ai";
import { getLLMModel, validateLLMCredentials } from "@/lib/llm-provider";
import { getConfig } from "@/lib/config-io";
import { buildSystemPrompt } from "@/lib/system-prompt";
import {
  validateRequirements,
  calculateProposal,
  negotiateProposal,
} from "@/lib/engine";
import { requirementsSchema, negotiationRequestSchema } from "@/lib/schemas";
import type { Requirements } from "@/types";

export const maxDuration = 60;
export const dynamic = "force-dynamic";
export const revalidate = 0;

function findLastRequirements(messages: unknown[]): Requirements | null {
  if (!Array.isArray(messages)) return null;
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i] as Record<string, unknown>;
    if (m && Array.isArray(m.parts)) {
      for (const part of m.parts as Record<string, unknown>[]) {
        if (
          part.type === "tool-calculateProposal" ||
          part.type === "tool-validateRequirements" ||
          part.type === "tool-negotiateProposal"
        ) {
          const input = (part.input as Record<string, unknown>) || {};
          const reqs = ((input.requirements || input) as unknown) as Requirements;
          if (reqs?.event?.startDate) return reqs;
        }
        if (part.toolInvocation) {
          const inv = part.toolInvocation as Record<string, unknown>;
          const args = (inv.args as Record<string, unknown>) || {};
          const reqs = ((args.requirements || args) as unknown) as Requirements;
          if (reqs?.event?.startDate) return reqs;
        }
      }
    }
    if (m && Array.isArray(m.toolInvocations)) {
      for (const inv of m.toolInvocations as Record<string, unknown>[]) {
        const args = (inv.args as Record<string, unknown>) || {};
        const reqs = ((args.requirements || args) as unknown) as Requirements;
        if (reqs?.event?.startDate) return reqs;
      }
    }
  }
  return null;
}

export async function POST(req: Request) {
  const { messages, configId } = await req.json();

  if (!configId) {
    return new Response("configId is required", { status: 400 });
  }

  // Validate API credentials before streaming
  const credCheck = validateLLMCredentials();
  if (!credCheck.valid) {
    return new Response(credCheck.error, { status: 500 });
  }

  // Server loads config from disk — never trust client-supplied config data
  let config;
  try {
    config = await getConfig(configId);
  } catch {
    return new Response(`Config "${configId}" not found`, { status: 404 });
  }

  const systemPrompt = buildSystemPrompt(config);

  const modelMessages = await convertToModelMessages(messages);

  const { model } = getLLMModel();

  const result = streamText({
    model,
    system: systemPrompt,
    messages: modelMessages,
    tools: {
      validateRequirements: tool({
        description:
          "Validate customer requirements against hotel inventory and constraints. Call this BEFORE generating a proposal to check feasibility, get space recommendations, and identify upsell opportunities.",
        inputSchema: requirementsSchema,
        execute: async (requirements: Requirements) => {
          return validateRequirements(requirements, config);
        },
      }),

      calculateProposal: tool({
        description:
          "Calculate a deterministic group proposal with line items, discounts, fees, and taxes. This is the ONLY source of pricing truth. Never calculate prices yourself — always use this tool.",
        inputSchema: requirementsSchema,
        execute: async (requirements: Requirements) => {
          return calculateProposal(requirements, config);
        },
      }),

      negotiateProposal: tool({
        description:
          "Handle automated price negotiation. Call this IMMEDIATELY whenever the customer asks for a better deal, lower room rates, discount, waiver, or expresses price sensitivity. You may omit requirements to reuse the active proposal. NEVER send filler text ('let me check') before calling this tool — invoke it directly.",
        inputSchema: negotiationRequestSchema,
        execute: async (request: {
          requirements?: Requirements;
          negotiationType?: "lower_rate" | "add_value" | "general";
          targetItemType?: string;
        }) => {
          let reqs = request.requirements;
          if (!reqs || !reqs.event?.startDate) {
            reqs = findLastRequirements(messages) || reqs;
          }
          if (!reqs) {
            return {
              approved: false,
              reason: "A proposal must be generated first before negotiating concessions.",
              alternatives: [],
            };
          }
          return negotiateProposal(
            {
              requirements: reqs,
              negotiationType: request.negotiationType || "general",
              targetItemType: request.targetItemType,
            },
            config
          );
        },
      }),
    },
    stopWhen: stepCountIs(5),
  });

  return result.toUIMessageStreamResponse();
}
