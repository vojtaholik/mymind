import { z } from "zod";
import { eq } from "drizzle-orm";
import { defineSkill, type SkillResult } from "./types";
import { withDb } from "../db/client";
import { items, tags, itemTags, type Item } from "../db/schema";
import { scrapeUrl, extractTextForEmbedding } from "../lib/scraper";
import { embed } from "../lib/embeddings";
import { summarizePage } from "../lib/summarize";
import { sanitizeUrl, sanitizeContent } from "../lib/sanitize";

const SaveBookmarkParamsSchema = z.object({
  url: z.string().url().describe("The URL to bookmark"),
  tags: z
    .array(z.string())
    .optional()
    .describe("Optional tags to categorize the bookmark"),
  notes: z
    .string()
    .optional()
    .describe("Optional personal notes about this bookmark"),
});

type SaveBookmarkParams = z.infer<typeof SaveBookmarkParamsSchema>;

interface SaveBookmarkResult {
  item: Item;
  isNew: boolean;
  tags: string[];
}

export const saveBookmark = defineSkill({
  name: "save_bookmark",
  description:
    "Save a URL as a bookmark. Automatically scrapes the page for title, description, and content, then generates an embedding for semantic search.",
  parameters: SaveBookmarkParamsSchema,

  async execute(
    params: SaveBookmarkParams
  ): Promise<SkillResult<SaveBookmarkResult>> {
    try {
      // Sanitize URL first - strip tracking params
      const cleanUrl = sanitizeUrl(params.url);
      if (cleanUrl !== params.url) {
        console.log(`Sanitized URL: ${params.url} → ${cleanUrl}`);
      }

      // Check if URL already exists first
      const existingItem = await withDb(async ({ db }) => {
        const existing = await db
          .select()
          .from(items)
          .where(eq(items.url, cleanUrl))
          .limit(1);
        return existing[0] ?? null;
      });

      if (existingItem) {
        // URL already bookmarked, add tags if provided
        if (params.tags && params.tags.length > 0) {
          await withDb(async ({ db }) => {
            await addTagsToItem(db, existingItem.id, params.tags!);
          });
        }

        return {
          success: true,
          data: {
            item: existingItem,
            isNew: false,
            tags: params.tags ?? [],
          },
          message: `Bookmark already exists: "${existingItem.title}"`,
        };
      }

      // Scrape the URL (outside DB connection)
      console.log(`Scraping ${cleanUrl}...`);
      const scraped = await scrapeUrl(cleanUrl);

      // Sanitize content - detect and null anti-bot garbage
      const sanitized = sanitizeContent({
        textContent: scraped.textContent,
        description: scraped.description,
        content: scraped.content,
      });

      // Generate AI summary and auto-tags only if we have valid content
      let summary = "";
      let autoTags: string[] = [];

      if (!sanitized.wasSanitized && sanitized.textContent) {
        console.log("Generating summary and tags...");
        const summarizeResult = await summarizePage({
          title: scraped.title,
          description: sanitized.description,
          textContent: sanitized.textContent,
          url: cleanUrl,
        });
        summary = summarizeResult.summary;
        autoTags = summarizeResult.tags;
      } else if (sanitized.wasSanitized) {
        console.log("Skipping summarization due to sanitized content");
      }

      // Merge user-provided tags with auto-generated tags (user tags take priority, deduped)
      const userTags = params.tags ?? [];
      const allTags = [...new Set([...userTags, ...autoTags])];

      // Generate embedding (outside DB connection)
      console.log("Generating embedding...");
      // Use sanitized content for embedding
      const sanitizedScraped = {
        ...scraped,
        textContent: sanitized.textContent,
        description: sanitized.description,
        content: sanitized.content,
      };
      const textForEmbedding = extractTextForEmbedding(sanitizedScraped);
      const textParts = [textForEmbedding];
      if (params.notes) {
        textParts.push(`Notes: ${params.notes}`);
      }
      if (allTags.length > 0) {
        textParts.push(`Tags: ${allTags.join(", ")}`);
      }
      const fullText = textParts.join("\n\n");
      const { embedding } = await embed(fullText);

      // Now save to DB
      return await withDb(async ({ db }) => {
        const metadata = {
          author: scraped.author ?? undefined,
          siteName: scraped.siteName ?? undefined,
          publishedAt: scraped.publishedAt ?? undefined,
          ogImage: scraped.ogImage ?? undefined,
          favicon: scraped.favicon ?? undefined,
          lang: scraped.lang ?? undefined,
          thumbnail: scraped.thumbnail ?? undefined,
          images: scraped.images.length > 0 ? scraped.images : undefined,
          ...(params.notes ? { notes: params.notes } : {}),
          ...(sanitized.wasSanitized ? { contentSanitized: true } : {}),
        };

        const [newItem] = await db
          .insert(items)
          .values({
            type: "bookmark",
            url: cleanUrl,
            title: scraped.title,
            description: summary || sanitized.description,
            content: sanitized.textContent,
            embedding,
            metadata,
          })
          .returning();

        if (allTags.length > 0) {
          await addTagsToItem(db, newItem.id, allTags);
        }

        return {
          success: true,
          data: {
            item: newItem,
            isNew: true,
            tags: allTags,
          },
          message: `Saved: "${newItem.title}"${
            allTags.length > 0 ? ` [${allTags.join(", ")}]` : ""
          }`,
        };
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return {
        success: false,
        error: `Failed to save bookmark: ${message}`,
      };
    }
  },
});

// Helper to add tags to an item (must be called within withDb context)
async function addTagsToItem(
  db: Parameters<Parameters<typeof withDb>[0]>[0]["db"],
  itemId: string,
  tagNames: string[]
): Promise<void> {
  for (const tagName of tagNames) {
    const normalizedName = tagName.toLowerCase().trim();

    let tag = await db
      .select()
      .from(tags)
      .where(eq(tags.name, normalizedName))
      .limit(1);

    let tagId: string;
    if (tag.length === 0) {
      const [newTag] = await db
        .insert(tags)
        .values({ name: normalizedName })
        .returning();
      tagId = newTag.id;
    } else {
      tagId = tag[0].id;
    }

    try {
      await db.insert(itemTags).values({
        itemId,
        tagId,
      });
    } catch {
      // Ignore duplicate key errors
    }
  }
}

export default saveBookmark;
