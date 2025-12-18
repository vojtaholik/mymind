import { z } from "zod";
import { desc, eq, inArray } from "drizzle-orm";
import { defineSkill, type SkillResult } from "./types";
import { withDb } from "../db/client";
import { items, tags, itemTags, type Item, type ItemType } from "../db/schema";

const ListItemsParamsSchema = z.object({
  limit: z
    .number()
    .int()
    .min(1)
    .max(100)
    .default(20)
    .describe("Maximum number of items to return"),
  offset: z
    .number()
    .int()
    .min(0)
    .default(0)
    .describe("Number of items to skip (for pagination)"),
  tag: z.string().optional().describe("Filter by tag name"),
  type: z
    .enum(["bookmark", "note", "image"])
    .optional()
    .describe("Filter by item type (bookmark, note, or image)"),
  sortBy: z
    .enum(["created", "updated", "title"])
    .default("created")
    .describe("Sort order"),
  sortOrder: z.enum(["asc", "desc"]).default("desc").describe("Sort direction"),
});

type ListItemsParams = z.infer<typeof ListItemsParamsSchema>;

interface ItemWithTags extends Omit<Item, "embedding"> {
  tags: string[];
}

interface ListItemsResult {
  items: ItemWithTags[];
  total: number;
  limit: number;
  offset: number;
  hasMore: boolean;
}

export const listItems = defineSkill({
  name: "list_items",
  description:
    "List items (bookmarks, notes, and images) with optional filtering by tag, type, and pagination support.",
  parameters: ListItemsParamsSchema,

  async execute(
    params: ListItemsParams
  ): Promise<SkillResult<ListItemsResult>> {
    try {
      return await withDb(async ({ db, pglite }) => {
        let itemIds: string[] | null = null;

        // If filtering by tag, first get matching item IDs
        if (params.tag) {
          const normalizedTag = params.tag.toLowerCase().trim();
          const tagResult = await db
            .select()
            .from(tags)
            .where(eq(tags.name, normalizedTag))
            .limit(1);

          if (tagResult.length === 0) {
            return {
              success: true,
              data: {
                items: [],
                total: 0,
                limit: params.limit,
                offset: params.offset,
                hasMore: false,
              },
              message: `No items found with tag "${params.tag}"`,
            };
          }

          const tagId = tagResult[0].id;
          const linkedItems = await db
            .select({ itemId: itemTags.itemId })
            .from(itemTags)
            .where(eq(itemTags.tagId, tagId));

          itemIds = linkedItems.map((i) => i.itemId);

          if (itemIds.length === 0) {
            return {
              success: true,
              data: {
                items: [],
                total: 0,
                limit: params.limit,
                offset: params.offset,
                hasMore: false,
              },
              message: `No items found with tag "${params.tag}"`,
            };
          }
        }

        const sortColumn =
          params.sortBy === "created"
            ? items.createdAt
            : params.sortBy === "updated"
            ? items.updatedAt
            : items.title;

        let query = db
          .select({
            id: items.id,
            type: items.type,
            url: items.url,
            title: items.title,
            description: items.description,
            content: items.content,
            metadata: items.metadata,
            createdAt: items.createdAt,
            updatedAt: items.updatedAt,
          })
          .from(items);

        if (itemIds) {
          query = query.where(inArray(items.id, itemIds)) as typeof query;
        }

        // Build count query with filters
        const whereConditions: string[] = [];
        const queryParams: unknown[] = [];
        let paramIndex = 1;

        if (itemIds) {
          whereConditions.push(`id = ANY($${paramIndex}::uuid[])`);
          queryParams.push(itemIds);
          paramIndex++;
        }

        if (params.type) {
          whereConditions.push(`type = $${paramIndex}`);
          queryParams.push(params.type);
          paramIndex++;
        }

        const whereClause =
          whereConditions.length > 0
            ? `WHERE ${whereConditions.join(" AND ")}`
            : "";

        const countResult = await pglite.query<{ count: string }>(
          `SELECT COUNT(*) as count FROM items ${whereClause}`,
          queryParams
        );
        const total = parseInt(countResult.rows[0]?.count ?? "0", 10);

        // Apply type filter to drizzle query
        if (params.type) {
          query = query.where(eq(items.type, params.type)) as typeof query;
        }

        const results = await query
          .orderBy(params.sortOrder === "desc" ? desc(sortColumn) : sortColumn)
          .limit(params.limit)
          .offset(params.offset);

        const itemsWithTags: ItemWithTags[] = await Promise.all(
          results.map(async (item) => {
            const itemTagLinks = await db
              .select({ tagId: itemTags.tagId })
              .from(itemTags)
              .where(eq(itemTags.itemId, item.id));

            const tagIds = itemTagLinks.map((it) => it.tagId);
            let tagNames: string[] = [];

            if (tagIds.length > 0) {
              const tagResults = await db
                .select({ name: tags.name })
                .from(tags)
                .where(inArray(tags.id, tagIds));
              tagNames = tagResults.map((t) => t.name);
            }

            return {
              ...item,
              type: item.type as ItemType,
              tags: tagNames,
            };
          })
        );

        const hasMore = params.offset + results.length < total;

        return {
          success: true,
          data: {
            items: itemsWithTags,
            total,
            limit: params.limit,
            offset: params.offset,
            hasMore,
          },
          message: `Found ${total} item(s)${
            params.tag ? ` with tag "${params.tag}"` : ""
          }${params.type ? ` of type "${params.type}"` : ""}`,
        };
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return {
        success: false,
        error: `Failed to list items: ${message}`,
      };
    }
  },
});

export default listItems;
