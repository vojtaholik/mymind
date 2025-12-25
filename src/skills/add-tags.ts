import { z } from "zod";
import { eq } from "drizzle-orm";
import { defineSkill, type SkillResult } from "./types";
import { withDb } from "../db/client";
import { items, tags, itemTags } from "../db/schema";
import { regenerateEmbedding } from "../lib/embeddings";

const AddTagsParamsSchema = z
  .object({
    itemId: z.string().uuid().optional().describe("The item ID to add tags to"),
    url: z
      .string()
      .optional()
      .describe("The item URL to add tags to (alternative to itemId)"),
    tags: z.array(z.string().min(1)).min(1).describe("Tags to add to the item"),
  })
  .refine((data) => data.itemId || data.url, {
    message: "Either itemId or url must be provided",
  });

type AddTagsParams = z.infer<typeof AddTagsParamsSchema>;

interface AddTagsResult {
  itemId: string;
  addedTags: string[];
  existingTags: string[];
  allTags: string[];
}

export const addTags = defineSkill({
  name: "add_tags",
  description:
    "Add tags to an existing item (bookmark or note). Can identify the item by ID or URL.",
  parameters: AddTagsParamsSchema,

  async execute(params: AddTagsParams): Promise<SkillResult<AddTagsResult>> {
    try {
      const result = await withDb(async ({ db }) => {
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

        const existingTagLinks = await db
          .select({ tagId: itemTags.tagId })
          .from(itemTags)
          .where(eq(itemTags.itemId, item.id));

        const existingTagIds = new Set(existingTagLinks.map((it) => it.tagId));

        const addedTags: string[] = [];
        const existingTags: string[] = [];
        const allTagIds: string[] = [...existingTagIds];

        for (const tagName of params.tags) {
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

          if (existingTagIds.has(tagId)) {
            existingTags.push(normalizedName);
          } else {
            await db.insert(itemTags).values({
              itemId: item.id,
              tagId,
            });
            addedTags.push(normalizedName);
            allTagIds.push(tagId);
          }
        }

        const allTags: string[] = [];
        for (const tagId of allTagIds) {
          const tag = await db
            .select()
            .from(tags)
            .where(eq(tags.id, tagId))
            .limit(1);
          if (tag[0]) {
            allTags.push(tag[0].name);
          }
        }

        return {
          found: true,
          itemId: item.id,
          addedTags,
          existingTags,
          allTags,
        } as const;
      });

      if (!result.found) {
        return {
          success: false,
          error: result.error,
        };
      }

      // Only regenerate if we actually added new tags
      if (result.addedTags.length > 0) {
        try {
          await regenerateEmbedding(result.itemId);
        } catch (err) {
          console.error("Failed to regenerate embedding:", err);
          // Don't fail - tags were added successfully
        }
      }

      return {
        success: true,
        data: {
          itemId: result.itemId,
          addedTags: result.addedTags,
          existingTags: result.existingTags,
          allTags: result.allTags,
        },
        message:
          result.addedTags.length > 0
            ? `Added ${result.addedTags.length} tag(s): ${result.addedTags.join(", ")}`
            : "No new tags added (all tags already existed)",
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return {
        success: false,
        error: `Failed to add tags: ${message}`,
      };
    }
  },
});

export default addTags;
