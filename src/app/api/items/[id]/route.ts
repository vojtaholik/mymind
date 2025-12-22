import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { mkdir, writeFile, unlink } from "node:fs/promises";
import { join } from "node:path";
import { nanoid } from "nanoid";
import { withDb } from "@/db/client";
import { items, tags, itemTags, type ItemMetadata } from "@/db/schema";

const DATA_DIR = join(process.cwd(), "data");
const SCREENSHOTS_DIR = join(DATA_DIR, "screenshots");

const UpdateItemSchema = z.object({
  title: z.string().optional(),
  description: z.string().optional(),
  url: z.string().url().optional(),
  notes: z.string().optional(),
  tags: z.array(z.string()).optional(),
  // For screenshot replacement - base64 encoded image
  screenshot: z
    .object({
      data: z.string(), // base64
      mediaType: z.enum(["image/jpeg", "image/png", "image/gif", "image/webp"]),
    })
    .optional()
    .nullable(), // null means remove existing screenshot
});

type UpdateItemParams = z.infer<typeof UpdateItemSchema>;

function getExtension(mediaType: string): string {
  const map: Record<string, string> = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/gif": ".gif",
    "image/webp": ".webp",
  };
  return map[mediaType] || ".png";
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();
    const updates = UpdateItemSchema.parse(body);

    return await withDb(async ({ db }) => {
      // Get the existing item
      const [existingItem] = await db
        .select()
        .from(items)
        .where(eq(items.id, id))
        .limit(1);

      if (!existingItem) {
        return NextResponse.json(
          { success: false, error: "Item not found" },
          { status: 404 }
        );
      }

      // Build the update object
      const updateData: {
        title?: string;
        description?: string;
        url?: string;
        metadata?: ItemMetadata;
        updatedAt: Date;
      } = {
        updatedAt: new Date(),
      };

      if (updates.title !== undefined) {
        updateData.title = updates.title;
      }

      if (updates.description !== undefined) {
        updateData.description = updates.description;
      }

      if (updates.url !== undefined) {
        updateData.url = updates.url;
      }

      // Handle metadata updates (notes, screenshot)
      const currentMetadata = (existingItem.metadata || {}) as ItemMetadata;
      let metadataChanged = false;
      const newMetadata = { ...currentMetadata };

      if (updates.notes !== undefined) {
        newMetadata.notes = updates.notes || undefined;
        metadataChanged = true;
      }

      // Handle screenshot update
      if (updates.screenshot !== undefined) {
        // Remove old screenshot file if it exists
        if (currentMetadata.screenshot) {
          try {
            await unlink(currentMetadata.screenshot);
          } catch {
            // File might not exist, that's ok
          }
        }

        if (updates.screenshot === null) {
          // Remove screenshot
          delete newMetadata.screenshot;
          metadataChanged = true;
        } else {
          // Save new screenshot
          await mkdir(SCREENSHOTS_DIR, { recursive: true });
          const ext = getExtension(updates.screenshot.mediaType);
          const filename = `${nanoid(16)}${ext}`;
          const filepath = join(SCREENSHOTS_DIR, filename);

          const imageBuffer = Buffer.from(updates.screenshot.data, "base64");
          await writeFile(filepath, imageBuffer);

          newMetadata.screenshot = filepath;
          metadataChanged = true;
        }
      }

      if (metadataChanged) {
        updateData.metadata = newMetadata;
      }

      // Update the item
      const [updatedItem] = await db
        .update(items)
        .set(updateData)
        .where(eq(items.id, id))
        .returning();

      // Handle tags update
      if (updates.tags !== undefined) {
        // Remove all existing tags
        await db.delete(itemTags).where(eq(itemTags.itemId, id));

        // Add new tags
        for (const tagName of updates.tags) {
          const normalizedName = tagName.toLowerCase().trim();
          if (!normalizedName) continue;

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

          try {
            await db.insert(itemTags).values({
              itemId: id,
              tagId,
            });
          } catch {
            // Ignore duplicate key errors
          }
        }
      }

      // Fetch updated tags
      const itemTagRecords = await db
        .select({ tagName: tags.name })
        .from(itemTags)
        .innerJoin(tags, eq(itemTags.tagId, tags.id))
        .where(eq(itemTags.itemId, id));

      return NextResponse.json({
        success: true,
        item: {
          ...updatedItem,
          tags: itemTagRecords.map((t) => t.tagName),
        },
      });
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { success: false, error: error.issues },
        { status: 400 }
      );
    }
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json(
      { success: false, error: message },
      { status: 500 }
    );
  }
}

// Also add GET for single item
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    return await withDb(async ({ db }) => {
      const [item] = await db
        .select()
        .from(items)
        .where(eq(items.id, id))
        .limit(1);

      if (!item) {
        return NextResponse.json(
          { success: false, error: "Item not found" },
          { status: 404 }
        );
      }

      // Fetch tags
      const itemTagRecords = await db
        .select({ tagName: tags.name })
        .from(itemTags)
        .innerJoin(tags, eq(itemTags.tagId, tags.id))
        .where(eq(itemTags.itemId, id));

      return NextResponse.json({
        success: true,
        item: {
          ...item,
          tags: itemTagRecords.map((t) => t.tagName),
        },
      });
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json(
      { success: false, error: message },
      { status: 500 }
    );
  }
}
