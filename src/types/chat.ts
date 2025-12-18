import { z } from "zod";

// Tool call status
export const ToolCallStatusSchema = z.enum([
  "pending",
  "running",
  "done",
  "error",
]);
export type ToolCallStatus = z.infer<typeof ToolCallStatusSchema>;

// Tool call representation
export const ToolCallSchema = z.object({
  id: z.string(),
  name: z.string(),
  input: z.unknown(),
  result: z.unknown().optional(),
  error: z.string().optional(),
  status: ToolCallStatusSchema,
});
export type ToolCall = z.infer<typeof ToolCallSchema>;

// Multimodal content types (for images)
export const ImageMediaTypeSchema = z.enum([
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
]);
export type ImageMediaType = z.infer<typeof ImageMediaTypeSchema>;

export const ImageContentSchema = z.object({
  type: z.literal("image"),
  source: z.object({
    type: z.literal("base64"),
    media_type: ImageMediaTypeSchema,
    data: z.string(),
  }),
});
export type ImageContent = z.infer<typeof ImageContentSchema>;

export const TextContentSchema = z.object({
  type: z.literal("text"),
  text: z.string(),
});
export type TextContent = z.infer<typeof TextContentSchema>;

export const ContentBlockSchema = z.discriminatedUnion("type", [
  TextContentSchema,
  ImageContentSchema,
]);
export type ContentBlock = z.infer<typeof ContentBlockSchema>;

// Chat message types
export const UserMessageSchema = z.object({
  role: z.literal("user"),
  content: z.union([z.string(), z.array(ContentBlockSchema)]),
});

export const AssistantMessageSchema = z.object({
  role: z.literal("assistant"),
  content: z.string(),
  toolCalls: z.array(ToolCallSchema).optional(),
});

export const ChatMessageSchema = z.discriminatedUnion("role", [
  UserMessageSchema,
  AssistantMessageSchema,
]);
export type ChatMessage = z.infer<typeof ChatMessageSchema>;

// SSE event types for streaming
export const SSEEventTypeSchema = z.enum([
  "text", // Text chunk from assistant
  "tool_call_start", // Tool call initiated
  "tool_call_result", // Tool call completed
  "error", // Error occurred
  "done", // Stream complete
]);
export type SSEEventType = z.infer<typeof SSEEventTypeSchema>;

export const SSETextEventSchema = z.object({
  type: z.literal("text"),
  content: z.string(),
});

export const SSEToolCallStartEventSchema = z.object({
  type: z.literal("tool_call_start"),
  toolCall: z.object({
    id: z.string(),
    name: z.string(),
    input: z.unknown(),
  }),
});

export const SSEToolCallResultEventSchema = z.object({
  type: z.literal("tool_call_result"),
  toolCallId: z.string(),
  result: z.unknown().optional(),
  error: z.string().optional(),
});

export const SSEErrorEventSchema = z.object({
  type: z.literal("error"),
  error: z.string(),
});

export const SSEDoneEventSchema = z.object({
  type: z.literal("done"),
});

export const SSEEventSchema = z.discriminatedUnion("type", [
  SSETextEventSchema,
  SSEToolCallStartEventSchema,
  SSEToolCallResultEventSchema,
  SSEErrorEventSchema,
  SSEDoneEventSchema,
]);
export type SSEEvent = z.infer<typeof SSEEventSchema>;

// Request payload for chat API
export const ChatRequestSchema = z.object({
  messages: z.array(ChatMessageSchema),
});
export type ChatRequest = z.infer<typeof ChatRequestSchema>;
