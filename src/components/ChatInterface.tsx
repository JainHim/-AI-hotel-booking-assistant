"use client";

import { useState, useRef, useEffect, useMemo } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import ProposalTable from "./ProposalTable";
import type { Proposal, NegotiationResult, ValidationResult } from "@/types";

interface ChatInterfaceProps {
  configId: string;
}

export default function ChatInterface({ configId }: ChatInterfaceProps) {
  const [input, setInput] = useState("");
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Re-create transport when configId changes
  const transport = useMemo(
    () =>
      new DefaultChatTransport<UIMessage>({
        api: "/api/chat",
        body: { configId },
      }),
    [configId]
  );

  const { messages, sendMessage, status, setMessages, stop } = useChat({
    transport,
  });

  // Reset messages when configId changes
  useEffect(() => {
    setMessages([]);
  }, [configId, setMessages]);

  // Scroll to bottom on new messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, status]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || status === "streaming" || status === "submitted") return;
    const userText = input.trim();
    setInput("");
    await sendMessage({ text: userText });
  };

  const handleQuickPrompt = async (promptText: string) => {
    if (status === "streaming" || status === "submitted") return;
    setInput("");
    await sendMessage({ text: promptText });
  };

  const isLoading = status === "streaming" || status === "submitted";

  return (
    <div className="flex flex-col h-[calc(100vh-140px)] bg-white border border-gray-200 rounded-xl shadow-xs overflow-hidden">
      {/* Messages area */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
        {messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center px-4 py-8">
            <div className="w-14 h-14 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center text-2xl mb-3">
              💼
            </div>
            <h3 className="text-lg font-semibold text-gray-800">
              Start Your Group Inquiry
            </h3>
            <p className="text-sm text-gray-500 max-w-md mt-1 mb-6">
              Tell the sales agent about your event dates, attendee count, room requirements, and meeting spaces. The agent will clarify details, suggest upgrades, and build an authoritative line-item proposal.
            </p>

            <div className="w-full max-w-lg space-y-2">
              <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider block mb-1">
                Try an example prompt:
              </span>
              <button
                onClick={() =>
                  handleQuickPrompt(
                    "We're hosting a 3-day sales conference in March. We'll need rooms for about 40 attendees, plus space for sessions and a closing dinner."
                  )
                }
                className="w-full text-left p-3 rounded-lg border border-gray-200 bg-gray-50 hover:bg-blue-50 hover:border-blue-200 text-sm text-gray-700 transition-colors"
              >
                &ldquo;We&apos;re hosting a 3-day sales conference in March. We&apos;ll need rooms for about 40 attendees, plus space for sessions and a closing dinner.&rdquo;
              </button>
              <button
                onClick={() =>
                  handleQuickPrompt(
                    "We're planning an executive leadership retreat for 20 people in July for 4 nights. We need meeting space, full catering, and team activities."
                  )
                }
                className="w-full text-left p-3 rounded-lg border border-gray-200 bg-gray-50 hover:bg-blue-50 hover:border-blue-200 text-sm text-gray-700 transition-colors"
              >
                &ldquo;We&apos;re planning an executive leadership retreat for 20 people in July for 4 nights. We need meeting space, full catering, and team activities.&rdquo;
              </button>
            </div>
          </div>
        ) : (
          messages.map((message) => (
            <div
              key={message.id}
              className={`flex gap-3 ${
                message.role === "user" ? "justify-end" : "justify-start"
              }`}
            >
              {message.role !== "user" && (
                <div className="w-8 h-8 rounded-full bg-blue-600 text-white flex items-center justify-center text-sm font-semibold shrink-0">
                  🏨
                </div>
              )}

              <div
                className={`max-w-3xl rounded-2xl px-4 py-3 text-sm ${
                  message.role === "user"
                    ? "bg-blue-600 text-white"
                    : "bg-gray-50 text-gray-900 border border-gray-200 shadow-2xs"
                }`}
              >
                {/* Render Parts */}
                {message.parts && message.parts.length > 0 ? (
                  message.parts.map((part, index) => {
                    // Text part
                    if (part.type === "text") {
                      return (
                        <div
                          key={index}
                          className="whitespace-pre-wrap leading-relaxed"
                        >
                          {part.text}
                        </div>
                      );
                    }

                    // Tool: validateRequirements
                    if (
                      part.type === "tool-validateRequirements" &&
                      part.state === "output-available"
                    ) {
                      const valResult = part.output as ValidationResult;
                      return (
                        <div
                          key={index}
                          className="my-2 p-2.5 rounded-lg bg-white border border-gray-200 text-xs text-gray-600"
                        >
                          <div className="flex items-center gap-1.5 font-medium text-gray-700">
                            <span>📋</span>
                            <span>
                              {valResult.valid
                                ? "Requirements verified against inventory & capacity"
                                : "Capacity / requirement issues noted"}
                            </span>
                          </div>
                          {valResult.errors && valResult.errors.length > 0 && (
                            <ul className="mt-1 list-disc list-inside text-red-600">
                              {valResult.errors.map((err, ei) => (
                                <li key={ei}>{err}</li>
                              ))}
                            </ul>
                          )}
                          {valResult.warnings && valResult.warnings.length > 0 && (
                            <ul className="mt-1 list-disc list-inside text-amber-600">
                              {valResult.warnings.map((warn, wi) => (
                                <li key={wi}>{warn}</li>
                              ))}
                            </ul>
                          )}
                        </div>
                      );
                    }

                    // Tool: calculateProposal
                    if (
                      part.type === "tool-calculateProposal" &&
                      part.state === "output-available"
                    ) {
                      const proposal = part.output as Proposal;
                      return (
                        <div key={index} className="my-2">
                          <div className="text-xs font-semibold text-blue-700 uppercase tracking-wider mb-1 flex items-center gap-1">
                            <span>📄</span>
                            <span>System Generated Proposal</span>
                          </div>
                          <ProposalTable proposal={proposal} />
                        </div>
                      );
                    }

                    // Tool: negotiateProposal
                    if (
                      part.type === "tool-negotiateProposal" &&
                      part.state === "output-available"
                    ) {
                      const negResult = part.output as NegotiationResult;
                      return (
                        <div key={index} className="my-2">
                          {negResult.approved && negResult.concessionApplied ? (
                            <div className="p-3 mb-2 rounded-lg bg-green-50 border border-green-200 text-green-800 text-xs">
                              <span className="font-bold">
                                🎉 Concession Approved:{" "}
                              </span>
                              {negResult.concessionApplied.description} (Saving:
                              $
                              {negResult.concessionApplied.saving.toLocaleString()}
                              )
                            </div>
                          ) : (
                            <div className="p-3 mb-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs">
                              <span className="font-bold">Notice: </span>
                              {negResult.reason}
                            </div>
                          )}

                          {negResult.revisedProposal && (
                            <ProposalTable proposal={negResult.revisedProposal} />
                          )}
                        </div>
                      );
                    }

                    return null;
                  })
                ) : (
                  <div className="whitespace-pre-wrap leading-relaxed">
                    {(message as unknown as { content?: string }).content || ""}
                  </div>
                )}
              </div>

              {message.role === "user" && (
                <div className="w-8 h-8 rounded-full bg-gray-700 text-white flex items-center justify-center text-sm font-semibold shrink-0">
                  👤
                </div>
              )}
            </div>
          ))
        )}

        {isLoading && (
          <div className="flex gap-3 justify-start items-center text-gray-500 text-sm">
            <div className="w-8 h-8 rounded-full bg-blue-600 text-white flex items-center justify-center text-sm font-semibold shrink-0 animate-pulse">
              🏨
            </div>
            <div className="flex items-center gap-1 bg-gray-50 border border-gray-200 rounded-full px-4 py-2">
              <span className="w-2 h-2 rounded-full bg-blue-600 animate-bounce"></span>
              <span className="w-2 h-2 rounded-full bg-blue-600 animate-bounce [animation-delay:0.2s]"></span>
              <span className="w-2 h-2 rounded-full bg-blue-600 animate-bounce [animation-delay:0.4s]"></span>
              <span className="ml-2 text-xs text-gray-500">Agent thinking...</span>
            </div>
            <button
              onClick={() => stop()}
              className="text-xs text-gray-400 hover:text-gray-600 underline ml-2"
            >
              Stop
            </button>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Input bar */}
      <div className="border-t border-gray-200 bg-gray-50 p-4">
        {/* Quick negotiation suggestions if proposal is present */}
        {messages.some((m) =>
          m.parts?.some(
            (p) =>
              p.type === "tool-calculateProposal" ||
              p.type === "tool-negotiateProposal"
          )
        ) && (
          <div className="flex items-center gap-2 mb-2 overflow-x-auto pb-1 text-xs">
            <span className="text-gray-500 font-medium shrink-0">
              Quick replies:
            </span>
            <button
              onClick={() =>
                handleQuickPrompt(
                  "That's a bit outside our budget. Can you offer a better group rate on the guest rooms?"
                )
              }
              className="px-2.5 py-1 rounded-full bg-white border border-gray-200 hover:bg-gray-100 text-gray-700 shrink-0 cursor-pointer"
            >
              💬 Negotiate room rate
            </button>
            <button
              onClick={() =>
                handleQuickPrompt(
                  "If we commit to the full closing dinner, can you waive the ballroom or meeting space rental?"
                )
              }
              className="px-2.5 py-1 rounded-full bg-white border border-gray-200 hover:bg-gray-100 text-gray-700 shrink-0 cursor-pointer"
            >
              💬 Request ballroom waiver
            </button>
            <button
              onClick={() =>
                handleQuickPrompt(
                  "Looks good! Can you confirm the deposit requirements and cancellation policies?"
                )
              }
              className="px-2.5 py-1 rounded-full bg-white border border-gray-200 hover:bg-gray-100 text-gray-700 shrink-0 cursor-pointer"
            >
              💬 Check policies & finalize
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Type your event requirements or questions..."
            disabled={isLoading}
            className="flex-1 bg-white border border-gray-300 rounded-lg px-4 py-2.5 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={isLoading || !input.trim()}
            className="bg-blue-600 hover:bg-blue-700 text-white font-medium text-sm px-5 py-2.5 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer flex items-center gap-1.5"
          >
            <span>Send</span>
            <span>➤</span>
          </button>
        </form>
      </div>
    </div>
  );
}
