import { z } from "zod";
import { eq } from "drizzle-orm";
import { defineSkill, type SkillResult } from "./types";
import { withDb } from "../db/client";
import { items, tags, itemTags } from "../db/schema";
import { regenerateEmbedding } from "../lib/embeddings";

const SetTagsParamsSchema = z
  .object({
    itemId: z.string().uuid().optional().describe("The item ID to set tags on"),
    url: z
      .string()
      .optional()
      .describe("The item URL to set tags on (alternative to itemId)"),
    tags: z
      .array(z.string().min(1))
      .describe("Tags to set on the item (replaces all existing tags)"),
  })
  .refine((data) => data.itemId || data.url, {
    message: "Either itemId or url must be provided",
  });

type SetTagsParams = z.infer<typeof SetTagsParamsSchema>;

interface SetTagsResult {
  itemId: string;
  previousTags: string[];
  newTags: string[];
}

export const setTags = defineSkill({
  name: "set_tags",
  description:
    "Set tags on an existing item, replacing all existing tags. Can identify the item by ID or URL.",
  parameters: SetTagsParamsSchema,

  async execute(params: SetTagsParams): Promise<SkillResult<SetTagsResult>> {
    try {
      const result = await withDb(async ({ db }) => {
        // Find the item
        let item;
        if (params.itemId) {
          const result = await db
            .select()
            .from(items)
            .where(eq(items.id, params.itemId))
            .limit(1);
          item = result[0];
        } else if (params.url) {
          const result = await db
            .select()
            .from(items)
            .where(eq(items.url, params.url))
            .limit(1);
          item = result[0];
        }

        if (!item) {
          return {
            found: false,
            error: `Item not found${
              params.url ? ` for URL: ${params.url}` : ""
            }`,
          } as const;
        }

        // Get existing tags for this item
        const existingTagLinks = await db
          .select({ tagId: itemTags.tagId })
          .from(itemTags)
          .where(eq(itemTags.itemId, item.id));

        const previousTagNames: string[] = [];
        for (const link of existingTagLinks) {
          const tag = await db
            .select()
            .from(tags)
            .where(eq(tags.id, link.tagId))
            .limit(1);
          if (tag[0]) {
            previousTagNames.push(tag[0].name);
          }
        }

        // Remove all existing tag links for this item
        await db.delete(itemTags).where(eq(itemTags.itemId, item.id));

        // Add new tags
        const newTagNames: string[] = [];
        for (const tagName of params.tags) {
          const normalizedName = tagName.toLowerCase().trim();
          if (!normalizedName) continue;

          // Find or create the tag
          let existingTag = await db
            .select()
            .from(tags)
            .where(eq(tags.name, normalizedName))
            .limit(1);

          let tagId: string;
          if (existingTag.length === 0) {
            const [newTag] = await db
              .insert(tags)
              .values({ name: normalizedName })
              .returning();
            tagId = newTag.id;
          } else {
            tagId = existingTag[0].id;
          }

          // Create the link
          await db.insert(itemTags).values({
            itemId: item.id,
            tagId,
          });

          newTagNames.push(normalizedName);
        }

        return {
          found: true,
          itemId: item.id,
          previousTagNames,
          newTagNames,
        } as const;
      });

      if (!result.found) {
        return {
          success: false,
          error: result.error,
        };
      }

      // Regenerate embedding outside DB transaction since tags affect search
      try {
        await regenerateEmbedding(result.itemId);
      } catch (err) {
        console.error("Failed to regenerate embedding:", err);
        // Don't fail - tags were set successfully
      }

      return {
        success: true,
        data: {
          itemId: result.itemId,
          previousTags: result.previousTagNames,
          newTags: result.newTagNames,
        },
        message:
          result.newTagNames.length > 0
            ? `Set ${result.newTagNames.length} tag(s): ${result.newTagNames.join(", ")}`
            : "Cleared all tags",
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return {
        success: false,
        error: `Failed to set tags: ${message}`,
      };
    }
  },
});

export default setTags;
