import { z } from "zod";
import { eq } from "drizzle-orm";
import { withDb } from "@/db/client";
import { items, tags, itemTags, type Item, type ItemMetadata } from "@/db/schema";

// OpenAI embedding model
const EMBEDDING_MODEL = "text-embedding-3-small" as const;
const EMBEDDING_DIMENSIONS = 1536;

// Response schema for validation
const EmbeddingResponseSchema = z.object({
  data: z.array(
    z.object({
      embedding: z.array(z.number()),
      index: z.number(),
    })
  ),
  model: z.string(),
  usage: z.object({
    prompt_tokens: z.number(),
    total_tokens: z.number(),
  }),
});

export interface EmbeddingResult {
  embedding: number[];
  tokensUsed: number;
}

export interface BatchEmbeddingResult {
  embeddings: number[][];
  tokensUsed: number;
}

async function callOpenAI(texts: string[]): Promise<BatchEmbeddingResult> {
  const response = await fetch("https://api.openai.com/v1/embeddings", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
    },
    body: JSON.stringify({
      model: EMBEDDING_MODEL,
      input: texts,
    }),
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`OpenAI API error: ${response.status} ${error}`);
  }

  const data = await response.json();
  const validated = EmbeddingResponseSchema.parse(data);

  // Sort by index to ensure correct order
  const sorted = validated.data.sort((a, b) => a.index - b.index);

  return {
    embeddings: sorted.map((d) => d.embedding),
    tokensUsed: validated.usage.total_tokens,
  };
}

// Embed a single text
export async function embed(text: string): Promise<EmbeddingResult> {
  const result = await embedBatch([text]);
  return {
    embedding: result.embeddings[0],
    tokensUsed: result.tokensUsed,
  };
}

// Embed multiple texts in a batch (more efficient)
export async function embedBatch(
  texts: string[]
): Promise<BatchEmbeddingResult> {
  if (texts.length === 0) {
    return { embeddings: [], tokensUsed: 0 };
  }

  return callOpenAI(texts);
}

// Embed a query - OpenAI doesn't distinguish query vs document, same call
export async function embedQuery(query: string): Promise<EmbeddingResult> {
  return embed(query);
}

// Export constants
export { EMBEDDING_MODEL, EMBEDDING_DIMENSIONS };

/**
 * Regenerate embedding for an existing item.
 * Call this when title, description, notes, or tags change.
 */
export async function regenerateEmbedding(itemId: string): Promise<void> {
  await withDb(async ({ db }) => {
    // Fetch the item
    const [item] = await db
      .select()
      .from(items)
      .where(eq(items.id, itemId))
      .limit(1);

    if (!item) {
      throw new Error(`Item not found: ${itemId}`);
    }

    // Fetch tags for this item
    const tagRecords = await db
      .select({ name: tags.name })
      .from(itemTags)
      .innerJoin(tags, eq(itemTags.tagId, tags.id))
      .where(eq(itemTags.itemId, itemId));

    const tagNames = tagRecords.map((t) => t.name);

    // Build text for embedding based on item type
    const text = buildEmbeddingText(item, tagNames);

    // Generate new embedding
    console.log(`Regenerating embedding for item ${itemId}...`);
    const { embedding } = await embed(text);

    // Update the item
    await db
      .update(items)
      .set({ embedding, updatedAt: new Date() })
      .where(eq(items.id, itemId));

    console.log(`Embedding regenerated for item ${itemId}`);
  });
}

/**
 * Build the text string used for embedding based on item type.
 */
function buildEmbeddingText(item: Item, tagNames: string[]): string {
  const metadata = (item.metadata || {}) as ItemMetadata;
  const parts: string[] = [];

  switch (item.type) {
    case "bookmark":
      // Title + description/summary + content excerpt
      if (item.title) parts.push(item.title);
      if (item.description) parts.push(item.description);
      if (item.content) {
        // Use first ~2000 chars of content
        parts.push(item.content.slice(0, 2000));
      }
      break;

    case "image":
      // Description is the main text for images
      if (item.description) parts.push(item.description);
      break;

    case "note":
      // Full content for notes
      if (item.content) parts.push(item.content);
      break;
  }

  // Add notes if present
  if (metadata.notes) {
    parts.push(`Notes: ${metadata.notes}`);
  }

  // Add tags
  if (tagNames.length > 0) {
    parts.push(`Tags: ${tagNames.join(", ")}`);
  }

  return parts.join("\n\n");
}
