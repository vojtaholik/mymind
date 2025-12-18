import { z } from "zod";
import { eq } from "drizzle-orm";
import { unlink, rmdir, readdir } from "node:fs/promises";
import { join, dirname } from "node:path";
import { defineSkill, type SkillResult } from "./types";
import { withDb } from "../db/client";
import { items, type ItemMetadata } from "../db/schema";

const DeleteItemParamsSchema = z
  .object({
    itemId: z.string().uuid().optional().describe("The item ID to delete"),
    url: z
      .string()
      .optional()
      .describe("The item URL to delete (alternative to itemId)"),
  })
  .refine((data) => data.itemId || data.url, {
    message: "Either itemId or url must be provided",
  });

type DeleteItemParams = z.infer<typeof DeleteItemParamsSchema>;

interface DeleteItemResult {
  deletedId: string;
  deletedUrl: string;
  deletedTitle: string | null;
  type: string;
  deletedAssets: string[];
}

const DATA_DIR = join(process.cwd(), "data");

/**
 * Delete assets associated with an item (screenshot, images)
 * Returns list of deleted file paths
 */
async function deleteAssets(metadata: ItemMetadata | null): Promise<string[]> {
  if (!metadata) return [];

  const deleted: string[] = [];

  // Delete screenshot (stored as full path like data/screenshots/{id}.png)
  if (metadata.screenshot) {
    try {
      await unlink(metadata.screenshot);
      deleted.push(metadata.screenshot);
    } catch {
      // File might not exist, that's fine
    }
  }

  // Delete captured images from page (stored as full paths in array)
  if (metadata.images && Array.isArray(metadata.images)) {
    for (const imagePath of metadata.images) {
      try {
        await unlink(imagePath);
        deleted.push(imagePath);
      } catch {
        // File might not exist
      }
    }

    // Try to clean up the images subdirectory if it's now empty
    if (metadata.images.length > 0) {
      const imageDir = dirname(metadata.images[0]);
      try {
        const remaining = await readdir(imageDir);
        if (remaining.length === 0) {
          await rmdir(imageDir);
        }
      } catch {
        // Directory might not exist or not be empty
      }
    }
  }

  // Delete saved image (stored as URL path like /api/images/images/{filename})
  if (metadata.imagePath) {
    // Convert URL path to filesystem path
    const filename = metadata.imagePath.replace("/api/images/images/", "");
    const fsPath = join(DATA_DIR, "images", filename);
    try {
      await unlink(fsPath);
      deleted.push(fsPath);
    } catch {
      // File might not exist
    }
  }

  return deleted;
}

export const deleteItem = defineSkill({
  name: "delete_item",
  description:
    "Delete an item (bookmark or note) by ID or URL. This action cannot be undone.",
  parameters: DeleteItemParamsSchema,

  async execute(
    params: DeleteItemParams
  ): Promise<SkillResult<DeleteItemResult>> {
    try {
      return await withDb(async ({ db }) => {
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
            success: false,
            error: `Item not found${
              params.url ? ` for URL: ${params.url}` : ""
            }`,
          };
        }

        // Delete associated assets first
        const deletedAssets = await deleteAssets(item.metadata);

        // Delete from database
        await db.delete(items).where(eq(items.id, item.id));

        const assetMsg =
          deletedAssets.length > 0
            ? ` (cleaned up ${deletedAssets.length} asset${
                deletedAssets.length > 1 ? "s" : ""
              })`
            : "";

        return {
          success: true,
          data: {
            deletedId: item.id,
            deletedUrl: item.url,
            deletedTitle: item.title,
            type: item.type,
            deletedAssets,
          },
          message: `Deleted ${item.type}: "${
            item.title || item.url
          }"${assetMsg}`,
        };
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return {
        success: false,
        error: `Failed to delete item: ${message}`,
      };
    }
  },
});

export default deleteItem;
