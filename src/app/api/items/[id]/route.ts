import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { mkdir, writeFile, unlink } from "node:fs/promises";
import { join, extname } from "node:path";
import { nanoid } from "nanoid";
import { withDb } from "@/db/client";
import { items, tags, itemTags, type ItemMetadata } from "@/db/schema";
import { regenerateEmbedding } from "@/lib/embeddings";

const DATA_DIR = join(process.cwd(), "data");
const THUMBNAILS_DIR = join(DATA_DIR, "thumbnails");
const IMAGES_DIR = join(DATA_DIR, "images");

// Schema for image input - can be base64 data or a URL
const ImageInputSchema = z.union([
  z.object({
    type: z.literal("base64"),
    data: z.string(),
    mediaType: z.enum(["image/jpeg", "image/png", "image/gif", "image/webp"]),
  }),
  z.object({
    type: z.literal("url"),
    url: z.string().url(),
  }),
]);

const UpdateItemSchema = z.object({
  title: z.string().optional(),
  description: z.string().optional(),
  url: z.string().url().optional(),
  notes: z.string().optional(),
  tags: z.array(z.string()).optional(),
  // For thumbnail replacement - base64 encoded image
  thumbnail: z
    .object({
      data: z.string(), // base64
      mediaType: z.enum(["image/jpeg", "image/png", "image/gif", "image/webp"]),
    })
    .optional()
    .nullable(), // null means remove existing thumbnail
  // For additional images - array of base64 data or URLs to add
  addImages: z.array(ImageInputSchema).optional(),
  // Images to remove (by their paths)
  removeImages: z.array(z.string()).optional(),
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

function getExtensionFromContentType(contentType: string | null): string {
  if (!contentType) return ".jpg";
  const match = contentType.match(/image\/(jpeg|jpg|png|gif|webp)/i);
  if (match) {
    return match[1] === "jpeg" ? ".jpg" : `.${match[1]}`;
  }
  return ".jpg";
}

function getExtensionFromUrl(url: string): string {
  try {
    const pathname = new URL(url).pathname;
    const ext = extname(pathname).toLowerCase();
    if ([".jpg", ".jpeg", ".png", ".gif", ".webp"].includes(ext)) {
      return ext === ".jpeg" ? ".jpg" : ext;
    }
  } catch {
    // Invalid URL
  }
  return ".jpg";
}

// Fetch an image from a URL and return its buffer and media type
async function fetchImageFromUrl(
  url: string
): Promise<{ buffer: Buffer; mediaType: string } | null> {
  try {
    const response = await fetch(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36",
      },
    });

    if (!response.ok) return null;

    const contentType = response.headers.get("content-type");
    if (!contentType?.startsWith("image/")) return null;

    const buffer = Buffer.from(await response.arrayBuffer());
    const ext = getExtensionFromContentType(contentType);
    const mediaType =
      ext === ".jpg"
        ? "image/jpeg"
        : (`image/${ext.slice(1)}` as
            | "image/jpeg"
            | "image/png"
            | "image/gif"
            | "image/webp");

    return { buffer, mediaType };
  } catch {
    return null;
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();
    const updates = UpdateItemSchema.parse(body);

    const result = await withDb(async ({ db }) => {
      // Get the existing item
      const [existingItem] = await db
        .select()
        .from(items)
        .where(eq(items.id, id))
        .limit(1);

      if (!existingItem) {
        return { notFound: true } as const;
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

      // Handle metadata updates (notes, thumbnail)
      const currentMetadata = (existingItem.metadata || {}) as ItemMetadata;
      let metadataChanged = false;
      const newMetadata = { ...currentMetadata };

      if (updates.notes !== undefined) {
        newMetadata.notes = updates.notes || undefined;
        metadataChanged = true;
      }

      // Handle thumbnail update
      if (updates.thumbnail !== undefined) {
        // Remove old thumbnail file if it exists
        if (currentMetadata.thumbnail) {
          try {
            await unlink(currentMetadata.thumbnail);
          } catch {
            // File might not exist, that's ok
          }
        }

        if (updates.thumbnail === null) {
          // Remove thumbnail
          delete newMetadata.thumbnail;
          metadataChanged = true;
        } else {
          // Save new thumbnail
          await mkdir(THUMBNAILS_DIR, { recursive: true });
          const ext = getExtension(updates.thumbnail.mediaType);
          const filename = `${nanoid(16)}${ext}`;
          const filepath = join(THUMBNAILS_DIR, filename);

          const imageBuffer = Buffer.from(updates.thumbnail.data, "base64");
          await writeFile(filepath, imageBuffer);

          newMetadata.thumbnail = filepath;
          metadataChanged = true;
        }
      }

      // Handle additional images
      const itemImagesDir = join(IMAGES_DIR, id);

      // Remove specified images
      if (updates.removeImages && updates.removeImages.length > 0) {
        const currentImages = newMetadata.images || [];
        const pathsToRemove = new Set(updates.removeImages);

        // Delete files
        for (const imagePath of updates.removeImages) {
          try {
            // Convert API path to filesystem path
            const fsPath = imagePath.startsWith("/api/images/")
              ? join(DATA_DIR, imagePath.replace("/api/images/", ""))
              : imagePath;
            await unlink(fsPath);
          } catch {
            // File might not exist
          }
        }

        // Filter out removed paths from metadata
        newMetadata.images = currentImages.filter(
          (path) => !pathsToRemove.has(path)
        );
        metadataChanged = true;
      }

      // Add new images
      if (updates.addImages && updates.addImages.length > 0) {
        await mkdir(itemImagesDir, { recursive: true });
        const existingImages = newMetadata.images || [];
        const newImagePaths: string[] = [];

        for (const imageInput of updates.addImages) {
          try {
            let buffer: Buffer;
            let ext: string;

            if (imageInput.type === "base64") {
              buffer = Buffer.from(imageInput.data, "base64");
              ext = getExtension(imageInput.mediaType);
            } else {
              // URL - fetch the image
              const result = await fetchImageFromUrl(imageInput.url);
              if (!result) continue; // Skip failed fetches
              buffer = result.buffer;
              ext = getExtension(result.mediaType);
            }

            const filename = `${nanoid(12)}${ext}`;
            const filepath = join(itemImagesDir, filename);
            await writeFile(filepath, buffer);

            // Store as API-accessible path
            newImagePaths.push(`/api/images/images/${id}/${filename}`);
          } catch {
            // Skip failed image saves
          }
        }

        newMetadata.images = [...existingImages, ...newImagePaths];
        metadataChanged = true;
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

      return {
        notFound: false,
        updatedItem,
        tags: itemTagRecords.map((t) => t.tagName),
      } as const;
    });

    // Handle not found
    if (result.notFound) {
      return NextResponse.json(
        { success: false, error: "Item not found" },
        { status: 404 }
      );
    }

    // Determine if we need to regenerate embedding (text content changed)
    const shouldRegenerate =
      updates.title !== undefined ||
      updates.description !== undefined ||
      updates.notes !== undefined ||
      updates.tags !== undefined;

    // Regenerate embedding outside the DB transaction
    if (shouldRegenerate) {
      try {
        await regenerateEmbedding(id);
      } catch (err) {
        console.error("Failed to regenerate embedding:", err);
        // Don't fail the request - the update succeeded
      }
    }

    return NextResponse.json({
      success: true,
      item: {
        ...result.updatedItem,
        tags: result.tags,
      },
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
