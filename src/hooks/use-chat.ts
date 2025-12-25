"use client";

import { useState, useCallback, useRef } from "react";
import type {
  ChatMessage,
  ToolCall,
  SSEEvent,
  ImageMediaType,
  ContentBlock,
} from "@/types/chat";
import { SSEEventSchema } from "@/types/chat";

export interface ImageAttachment {
  base64: string;
  mediaType: ImageMediaType;
}

export interface ToolCallStartEvent {
  id: string;
  name: string;
  input: unknown;
}

interface UseChatOptions {
  onError?: (error: string) => void;
  onToolCallStart?: (toolCall: ToolCallStartEvent) => void;
  onToolCallResult?: (toolCallId: string, success: boolean) => void;
}

interface UseChatReturn {
  messages: ChatMessage[];
  isLoading: boolean;
  error: string | null;
  sendMessage: (content: string, image?: ImageAttachment) => Promise<void>;
  clearMessages: () => void;
}

export function useChat(options: UseChatOptions = {}): UseChatReturn {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const sendMessage = useCallback(
    async (content: string, image?: ImageAttachment) => {
      if ((!content.trim() && !image) || isLoading) return;

      // Build user message content - multimodal if image attached
      let messageContent: string | ContentBlock[];
      if (image) {
        const contentBlocks: ContentBlock[] = [
          {
            type: "image",
            source: {
              type: "base64",
              media_type: image.mediaType,
              data: image.base64,
            },
          },
        ];
        if (content.trim()) {
          contentBlocks.push({
            type: "text",
            text: content,
          });
        }
        messageContent = contentBlocks;
      } else {
        messageContent = content;
      }

      // Add user message
      const userMessage: ChatMessage = {
        role: "user",
        content: messageContent,
      };
      const updatedMessages = [...messages, userMessage];
      setMessages(updatedMessages);
      setIsLoading(true);
      setError(null);

      // Create abort controller for this request
      abortControllerRef.current = new AbortController();

      try {
        const response = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ messages: updatedMessages }),
          signal: abortControllerRef.current.signal,
        });

        if (!response.ok) {
          throw new Error(`HTTP ${response.status}: ${response.statusText}`);
        }

        if (!response.body) {
          throw new Error("No response body");
        }

        // Initialize assistant message
        let assistantContent = "";
        const toolCalls: ToolCall[] = [];

        // Add placeholder assistant message
        setMessages((prev) => [
          ...prev,
          { role: "assistant", content: "", toolCalls: [] },
        ]);

        // Read SSE stream
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });

          // Parse SSE events from buffer
          const lines = buffer.split("\n");
          buffer = lines.pop() || ""; // Keep incomplete line in buffer

          for (const line of lines) {
            if (line.startsWith("data: ")) {
              const data = line.slice(6);
              if (data === "[DONE]") continue;

              try {
                const parsed = JSON.parse(data);
                const eventResult = SSEEventSchema.safeParse(parsed);

                if (!eventResult.success) {
                  console.warn("Invalid SSE event:", parsed);
                  continue;
                }

                const event: SSEEvent = eventResult.data;

                switch (event.type) {
                  case "text":
                    assistantContent += event.content;
                    setMessages((prev) => {
                      const updated = [...prev];
                      const lastIdx = updated.length - 1;
                      if (updated[lastIdx]?.role === "assistant") {
                        updated[lastIdx] = {
                          ...updated[lastIdx],
                          content: assistantContent,
                          toolCalls: [...toolCalls],
                        };
                      }
                      return updated;
                    });
                    break;

                  case "tool_call_start":
                    toolCalls.push({
                      id: event.toolCall.id,
                      name: event.toolCall.name,
                      input: event.toolCall.input,
                      status: "running",
                    });
                    setMessages((prev) => {
                      const updated = [...prev];
                      const lastIdx = updated.length - 1;
                      if (updated[lastIdx]?.role === "assistant") {
                        updated[lastIdx] = {
                          ...updated[lastIdx],
                          content: assistantContent,
                          toolCalls: [...toolCalls],
                        };
                      }
                      return updated;
                    });
                    // Notify parent of tool call start
                    options.onToolCallStart?.(event.toolCall);
                    break;

                  case "tool_call_result": {
                    const idx = toolCalls.findIndex(
                      (tc) => tc.id === event.toolCallId
                    );
                    if (idx !== -1) {
                      toolCalls[idx] = {
                        ...toolCalls[idx],
                        result: event.result,
                        error: event.error,
                        status: event.error ? "error" : "done",
                      };
                      setMessages((prev) => {
                        const updated = [...prev];
                        const lastIdx = updated.length - 1;
                        if (updated[lastIdx]?.role === "assistant") {
                          updated[lastIdx] = {
                            ...updated[lastIdx],
                            content: assistantContent,
                            toolCalls: [...toolCalls],
                          };
                        }
                        return updated;
                      });
                      // Notify parent of tool call result
                      options.onToolCallResult?.(event.toolCallId, !event.error);
                    }
                    break;
                  }

                  case "error":
                    setError(event.error);
                    options.onError?.(event.error);
                    break;

                  case "done":
                    // Stream complete
                    break;
                }
              } catch {
                // Ignore parse errors for incomplete data
              }
            }
          }
        }
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") {
          // Request was aborted, ignore
          return;
        }
        const message = err instanceof Error ? err.message : String(err);
        setError(message);
        options.onError?.(message);
      } finally {
        setIsLoading(false);
        abortControllerRef.current = null;
      }
    },
    [messages, isLoading, options]
  );

  const clearMessages = useCallback(() => {
    // Abort any in-flight request
    abortControllerRef.current?.abort();
    setMessages([]);
    setError(null);
  }, []);

  return {
    messages,
    isLoading,
    error,
    sendMessage,
    clearMessages,
  };
}
