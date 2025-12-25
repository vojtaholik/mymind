import Anthropic from "@anthropic-ai/sdk";
import { listItems } from "@/skills";

const anthropic = new Anthropic();

export const dynamic = "force-dynamic";
export const maxDuration = 300; // 5 minutes for large libraries

interface TagSuggestion {
  itemId: string;
  title: string | null;
  url: string;
  type: string;
  thumbnail: string | null;
  currentTags: string[];
  suggestedTags: string[];
  reasoning: string;
  hasChanges: boolean;
}

interface SSEEvent {
  type: "progress" | "suggestion" | "done" | "error";
  current?: number;
  total?: number;
  suggestion?: TagSuggestion;
  error?: string;
}

function encodeSSE(event: SSEEvent): string {
  return `data: ${JSON.stringify(event)}\n\n`;
}

const ANALYSIS_PROMPT = `You are a tag curator for a personal knowledge management system. Analyze the item below and suggest optimal tags.

Guidelines:
- Tags should be lowercase, single words or hyphenated phrases
- Aim for 3-6 tags per item
- Tags should capture: topic/subject, content type, technology/tools, domain/field
- Remove redundant or overly generic tags (like "article", "website" unless truly distinctive)
- Add missing tags that would help with searchability
- Consider the title, description, and content to understand what this item is really about

Current item:
Title: {{title}}
Type: {{type}}
URL: {{url}}
Description: {{description}}
Content excerpt: {{content}}
Current tags: {{currentTags}}

Respond with ONLY a JSON object (no markdown, no explanation outside the JSON):
{
  "suggestedTags": ["tag1", "tag2", "tag3"],
  "reasoning": "Brief explanation of changes made"
}

If the current tags are already good, return them unchanged with reasoning "Tags are already well-suited for this item."`;

async function analyzeItemTags(item: {
  id: string;
  title: string | null;
  type: string;
  url: string;
  description: string | null;
  content: string | null;
  tags: string[];
  metadata: { thumbnail?: string } | null;
}): Promise<TagSuggestion> {
  const prompt = ANALYSIS_PROMPT.replace("{{title}}", item.title || "Untitled")
    .replace("{{type}}", item.type)
    .replace("{{url}}", item.url)
    .replace("{{description}}", item.description || "No description")
    .replace(
      "{{content}}",
      item.content ? item.content.slice(0, 500) + "..." : "No content"
    )
    .replace(
      "{{currentTags}}",
      item.tags.length > 0 ? item.tags.join(", ") : "None"
    );

  try {
    const response = await anthropic.messages.create({
      model: "claude-sonnet-4-20250514",
      max_tokens: 256,
      messages: [{ role: "user", content: prompt }],
    });

    const text =
      response.content[0].type === "text" ? response.content[0].text : "";

    // Parse JSON response
    const parsed = JSON.parse(text);
    const suggestedTags: string[] = parsed.suggestedTags || [];
    const reasoning: string = parsed.reasoning || "No reasoning provided";

    // Check if tags actually changed
    const currentSet = new Set(item.tags.map((t) => t.toLowerCase()));
    const suggestedSet = new Set(suggestedTags.map((t) => t.toLowerCase()));
    const hasChanges =
      currentSet.size !== suggestedSet.size ||
      [...currentSet].some((t) => !suggestedSet.has(t));

    return {
      itemId: item.id,
      title: item.title,
      url: item.url,
      type: item.type,
      thumbnail: item.metadata?.thumbnail || null,
      currentTags: item.tags,
      suggestedTags,
      reasoning,
      hasChanges,
    };
  } catch (error) {
    // If analysis fails, return unchanged
    return {
      itemId: item.id,
      title: item.title,
      url: item.url,
      type: item.type,
      thumbnail: item.metadata?.thumbnail || null,
      currentTags: item.tags,
      suggestedTags: item.tags,
      reasoning: `Analysis failed: ${error instanceof Error ? error.message : "Unknown error"}`,
      hasChanges: false,
    };
  }
}

export async function POST() {
  // Fetch all items
  const result = await listItems.execute({
    limit: 100,
    offset: 0,
    sortBy: "created",
    sortOrder: "desc",
  });

  if (!result.success) {
    return new Response(JSON.stringify({ error: result.error }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }

  const items = result.data.items;

  const stream = new ReadableStream({
    async start(controller) {
      const encoder = new TextEncoder();

      const sendEvent = (event: SSEEvent) => {
        controller.enqueue(encoder.encode(encodeSSE(event)));
      };

      try {
        const total = items.length;

        for (let i = 0; i < items.length; i++) {
          const item = items[i];

          // Send progress
          sendEvent({
            type: "progress",
            current: i + 1,
            total,
          });

          // Analyze the item
          const suggestion = await analyzeItemTags({
            id: item.id,
            title: item.title,
            type: item.type,
            url: item.url,
            description: item.description,
            content: item.content,
            tags: item.tags,
            metadata: item.metadata,
          });

          // Only send suggestions with changes
          if (suggestion.hasChanges) {
            sendEvent({
              type: "suggestion",
              suggestion,
            });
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
