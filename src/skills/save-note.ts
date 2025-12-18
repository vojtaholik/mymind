import { z } from "zod";
import { nanoid } from "nanoid";
import { defineSkill, type SkillResult } from "./types";
import { withDb } from "../db/client";
import { items, tags, itemTags, type Item } from "../db/schema";
import { eq } from "drizzle-orm";
import { embed } from "../lib/embeddings";

const SaveNoteParamsSchema = z.object({
  content: z.string().min(1).describe("The note content/text"),
  title: z
    .string()
    .optional()
    .describe(
      "Optional title for the note. If not provided, one will be generated from the content."
    ),
  tags: z
    .array(z.string())
    .optional()
    .describe("Optional tags to categorize the note"),
});

type SaveNoteParams = z.infer<typeof SaveNoteParamsSchema>;

interface SaveNoteResult {
  item: Item;
  tags: string[];
}

export const saveNote = defineSkill({
  name: "save_note",
  description:
    "Save a quick note or thought. Notes are searchable alongside bookmarks using semantic search.",
  parameters: SaveNoteParamsSchema,

  async execute(params: SaveNoteParams): Promise<SkillResult<SaveNoteResult>> {
    try {
      const noteId = nanoid(12);
      const syntheticUrl = `note://${noteId}`;

      // Generate title from content if not provided
      const title = params.title ?? generateTitleFromContent(params.content);

      // Generate embedding from the note content + tags
      console.log("Generating embedding for note...");
      const textParts = [params.content];
      if (params.tags && params.tags.length > 0) {
        textParts.push(`Tags: ${params.tags.join(", ")}`);
      }
      const { embedding } = await embed(textParts.join("\n\n"));

      return await withDb(async ({ db }) => {
        const metadata = {
          notes: params.content, // Store full content in notes for display
        };

        const [newItem] = await db
          .insert(items)
          .values({
            type: "note",
            url: syntheticUrl,
            title,
            description:
              params.content.slice(0, 300) +
              (params.content.length > 300 ? "..." : ""),
            content: params.content,
            embedding,
            metadata,
          })
          .returning();

        if (params.tags && params.tags.length > 0) {
          await addTagsToItem(db, newItem.id, params.tags);
        }

        return {
          success: true,
          data: {
            item: newItem,
            tags: params.tags ?? [],
          },
          message: `Note saved: "${title}"`,
        };
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return {
        success: false,
        error: `Failed to save note: ${message}`,
      };
    }
  },
});

// Generate a short title from the content
function generateTitleFromContent(content: string): string {
  // Take first line or first ~50 chars
  const firstLine = content.split("\n")[0].trim();
  if (firstLine.length <= 50) {
    return firstLine;
  }
  // Truncate at word boundary
  const truncated = firstLine.slice(0, 50);
  const lastSpace = truncated.lastIndexOf(" ");
  return lastSpace > 20
    ? truncated.slice(0, lastSpace) + "..."
    : truncated + "...";
}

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

export default saveNote;
