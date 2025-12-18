import Anthropic from "@anthropic-ai/sdk";
import { getToolSchemas, executeSkill } from "@/skills";
import {
  ChatRequestSchema,
  type SSEEvent,
  type ImageContent,
} from "@/types/chat";

const anthropic = new Anthropic();

// Extract image from the most recent user message with an image
function extractImageFromMessages(
  messages: Anthropic.MessageParam[]
): ImageContent | null {
  // Look through messages in reverse to find the most recent image
  for (let i = messages.length - 1; i >= 0; i--) {
    const msg = messages[i];
    if (msg.role === "user" && Array.isArray(msg.content)) {
      for (const block of msg.content) {
        if (
          typeof block === "object" &&
          "type" in block &&
          block.type === "image"
        ) {
          return block as ImageContent;
        }
      }
    }
  }
  return null;
}

const SYSTEM_PROMPT = `# MyMind - Personal Second Brain Assistant

You are an AI assistant that helps manage a personal knowledge system called MyMind. You can save URLs as bookmarks, capture quick notes, save images, search through saved items using semantic search, and organize content with tags.

## Guidelines

1. **When the user shares a URL**: Use save_bookmark to save it. Ask if they want to add any tags or notes.

2. **When the user wants to jot down a thought**: Use save_note to capture it. Notes don't need a URL - they're just text.

3. **When the user shares an image**: Analyze the image carefully, then use save_image to store it. You only need to provide:
   - description: A detailed, searchable description of what's in the image (include any visible text)
   - tags: Relevant tags (3-6 tags covering subject, style, content type, etc.)
   - notes: (optional) Any context the user provided
   The image data (image_base64, media_type) is automatically provided - do NOT include these parameters.

4. **When the user asks about saved content**: Use search with a natural language query. The semantic search will find relevant bookmarks, notes, AND images even if the exact words don't match.

5. **When the user wants to browse**: Use list_items with appropriate filters. You can filter by type (bookmark/note/image) or tag.

6. **When organizing**: Use add_tags to categorize items.

7. **Always be helpful**: Summarize what was saved, show search results clearly, and suggest tags when appropriate.

## Output Format

When showing items, format them nicely:
- Title (with URL for bookmarks)
- Type (bookmark, note, or image)
- Description or excerpt
- Tags (if any)
- When it was saved

For search results, also show the relevance score as a percentage.

Keep responses concise and conversational.`;

function encodeSSE(event: SSEEvent): string {
  return `data: ${JSON.stringify(event)}\n\n`;
}

export async function POST(request: Request) {
  const body = await request.json();
  const parsed = ChatRequestSchema.safeParse(body);

  if (!parsed.success) {
    return new Response(JSON.stringify({ error: parsed.error.message }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const { messages } = parsed.data;

  // Convert our messages to Anthropic format
  const anthropicMessages: Anthropic.MessageParam[] = messages.map((msg) => ({
    role: msg.role,
    content: msg.content,
  }));

  // Get tool schemas
  const tools = getToolSchemas();

  const stream = new ReadableStream({
    async start(controller) {
      const encoder = new TextEncoder();

      const sendEvent = (event: SSEEvent) => {
        controller.enqueue(encoder.encode(encodeSSE(event)));
      };

      try {
        let currentMessages = anthropicMessages;
        let continueLoop = true;

        while (continueLoop) {
          // Use the stream helper to collect the full message
          const stream = anthropic.messages.stream({
            model: "claude-sonnet-4-20250514",
            max_tokens: 4096,
            system: SYSTEM_PROMPT,
            messages: currentMessages,
            tools: tools as Anthropic.Tool[],
          });

          // Stream text deltas to client
          stream.on("text", (text) => {
            sendEvent({ type: "text", content: text });
          });

          // Wait for the full message
          const finalMessage = await stream.finalMessage();

          // Extract tool use blocks from the final message
          const toolUseBlocks: Anthropic.ToolUseBlock[] = [];
          const contentBlocks: Anthropic.ContentBlock[] = [];

          for (const block of finalMessage.content) {
            contentBlocks.push(block);
            if (block.type === "tool_use") {
              toolUseBlocks.push(block);
            }
          }

          if (
            toolUseBlocks.length > 0 &&
            finalMessage.stop_reason === "tool_use"
          ) {
            // Execute tool calls
            const toolResults: Anthropic.ToolResultBlockParam[] = [];

            for (const toolUse of toolUseBlocks) {
              // Emit tool call start
              sendEvent({
                type: "tool_call_start",
                toolCall: {
                  id: toolUse.id,
                  name: toolUse.name,
                  input: toolUse.input,
                },
              });

              // Prepare input - inject image data for save_image calls
              let toolInput = toolUse.input as Record<string, unknown>;
              if (toolUse.name === "save_image") {
                const imageContent = extractImageFromMessages(currentMessages);
                if (imageContent) {
                  toolInput = {
                    ...toolInput,
                    image_base64: imageContent.source.data,
                    media_type: imageContent.source.media_type,
                  };
                }
              }

              // Execute the skill
              const result = await executeSkill(toolUse.name, toolInput);

              // Emit tool call result
              sendEvent({
                type: "tool_call_result",
                toolCallId: toolUse.id,
                result: result.success ? result.result : undefined,
                error: result.success ? undefined : result.error,
              });

              toolResults.push({
                type: "tool_result",
                tool_use_id: toolUse.id,
                content: JSON.stringify(
                  result.success ? result.result : { error: result.error }
                ),
              });
            }

            // Add assistant message with tool use and tool results
            currentMessages = [
              ...currentMessages,
              {
                role: "assistant" as const,
                content: contentBlocks,
              },
              {
                role: "user" as const,
                content: toolResults,
              },
            ];

            // Continue the loop to get the assistant's response after tool use
          } else {
            // No tool use or end_turn, we're done
            continueLoop = false;
          }
        }

        sendEvent({ type: "done" });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        sendEvent({ type: "error", error: message });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  });
}
