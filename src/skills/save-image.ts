import { z } from "zod";
import { nanoid } from "nanoid";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { eq } from "drizzle-orm";
import { defineSkill, type SkillResult } from "./types";
import { withDb } from "../db/client";
import { items, tags, itemTags, type Item } from "../db/schema";
import { embed } from "../lib/embeddings";

// Data directory for images
const DATA_DIR = join(process.cwd(), "data");
const IMAGES_DIR = join(DATA_DIR, "images");

const MediaTypeSchema = z.enum([
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
]);

const SaveImageParamsSchema = z.object({
  // These are injected by the API route, not provided by Claude
  image_base64: z
    .string()
    .optional()
    .describe("The base64-encoded image data (automatically provided)"),
  media_type: MediaTypeSchema.optional().describe(
    "The MIME type of the image (automatically provided)"
  ),
  // These are provided by Claude
  description: z.string().describe("AI-generated description of the image"),
  tags: z.array(z.string()).describe("Tags for categorizing the image"),
  notes: z.string().optional().describe("Optional user notes about the image"),
});

type SaveImageParams = z.infer<typeof SaveImageParamsSchema>;

interface SaveImageResult {
  item: Item;
  tags: string[];
  imagePath: string;
}

// Get file extension from media type
function getExtension(mediaType: string): string {
  const map: Record<string, string> = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/gif": ".gif",
    "image/webp": ".webp",
  };
  return map[mediaType] || ".jpg";
}

export const saveImage = defineSkill({
  name: "save_image",
  description:
    "Save an image to the collection. Takes the base64 image data, a description, and tags. The image will be stored locally and indexed for semantic search.",
  parameters: SaveImageParamsSchema,

  async execute(
    params: SaveImageParams
  ): Promise<SkillResult<SaveImageResult>> {
    try {
      // Validate that image data was provided (injected by API route)
      if (!params.image_base64 || !params.media_type) {
        return {
          success: false,
          error:
            "Image data not available. Make sure an image was included in the message.",
        };
      }

      // Generate unique ID
      const imageId = nanoid(12);
      const ext = getExtension(params.media_type);
      const filename = `${imageId}${ext}`;
      const imagePath = join(IMAGES_DIR, filename);
      const syntheticUrl = `image://${imageId}`;

      // Ensure images directory exists
      await mkdir(IMAGES_DIR, { recursive: true });

      // Decode and save the image
      const imageBuffer = Buffer.from(params.image_base64, "base64");
      await writeFile(imagePath, imageBuffer);
      console.log(`Saved image to ${imagePath}`);

      // Generate a title from the description
      const title = generateTitleFromDescription(params.description);

      // Generate embedding from description + tags + notes
      console.log("Generating embedding for image...");
      const textParts = [params.description];
      if (params.tags.length > 0) {
        textParts.push(`Tags: ${params.tags.join(", ")}`);
      }
      if (params.notes) {
        textParts.push(`Notes: ${params.notes}`);
      }
      const { embedding } = await embed(textParts.join("\n\n"));

      // Save to database
      return await withDb(async ({ db }) => {
        const metadata = {
          imagePath: `/api/images/images/${filename}`,
          mediaType: params.media_type,
          ...(params.notes ? { notes: params.notes } : {}),
        };

        const [newItem] = await db
          .insert(items)
          .values({
            type: "image",
            url: syntheticUrl,
            title,
            description: params.description,
            content: params.description,
            embedding,
            metadata,
          })
          .returning();

        if (params.tags.length > 0) {
          await addTagsToItem(db, newItem.id, params.tags);
        }

        return {
          success: true,
          data: {
            item: newItem,
            tags: params.tags,
            imagePath: metadata.imagePath,
          },
          message: `Image saved: "${title}" [${params.tags.join(", ")}]`,
        };
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return {
        success: false,
        error: `Failed to save image: ${message}`,
      };
    }
  },
});

// Generate a short title from the description
function generateTitleFromDescription(description: string): string {
  const firstSentence = description.split(/[.!?]/)[0].trim();
  if (firstSentence.length <= 60) {
    return firstSentence;
  }
  const truncated = firstSentence.slice(0, 60);
  const lastSpace = truncated.lastIndexOf(" ");
  return lastSpace > 30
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

export default saveImage;
