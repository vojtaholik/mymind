import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";

const client = new Anthropic();

const SummarizeResponseSchema = z.object({
  summary: z.string(),
  tags: z.array(z.string()),
});

export interface SummarizeResult {
  summary: string;
  tags: string[];
}

/**
 * Generate a concise summary and relevant tags for a webpage using Claude
 */
export async function summarizePage(content: {
  title: string | null;
  description: string | null;
  textContent: string | null;
  url: string;
}): Promise<SummarizeResult> {
  // Build context from available content
  const parts: string[] = [];

  if (content.title) {
    parts.push(`Title: ${content.title}`);
  }

  if (content.description) {
    parts.push(`Original description: ${content.description}`);
  }

  if (content.textContent) {
    // Truncate to ~4k chars to keep costs down
    const truncated = content.textContent.slice(0, 4000);
    parts.push(`Page content:\n${truncated}`);
  }

  if (parts.length === 0) {
    // Nothing to summarize
    return { summary: content.description || "", tags: [] };
  }

  const message = await client.messages.create({
    model: "claude-sonnet-4-20250514",
    max_tokens: 300,
    messages: [
      {
        role: "user",
        content: `Analyze this webpage for a personal bookmark collection and return JSON.

Guidelines for summary:
- 1-2 sentences max
- Keep specific details (names, brands, key terms) if useful
- Add context about what it is and why it's worth saving
- Don't start with "This page" or "This is"

Guidelines for tags:
- 3-6 lowercase tags that help with future search
- Include: topic/category, content type (article, tool, docs, video, etc.), key technologies or concepts
- No generic tags like "website" or "page"
- Single words or short hyphenated phrases (e.g. "machine-learning", "typescript")

Return only valid JSON in this format:
{"summary": "...", "tags": ["tag1", "tag2", ...]}

${parts.join("\n\n")}`,
      },
    ],
  });

  const textBlock = message.content.find((block) => block.type === "text");
  const text = textBlock?.text || "";

  // Parse JSON response
  try {
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = SummarizeResponseSchema.parse(JSON.parse(jsonMatch[0]));
      return parsed;
    }
  } catch {
    // Fall back to treating entire response as summary if JSON parsing fails
  }

  return { summary: text || content.description || "", tags: [] };
}
