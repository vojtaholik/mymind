import { z } from "zod";
import { defineSkill, type SkillResult } from "./types";
import { withDb } from "../db/client";
import { type Item } from "../db/schema";
import { embedQuery } from "../lib/embeddings";

const SearchParamsSchema = z.object({
  query: z
    .string()
    .min(1)
    .describe("The search query - can be natural language"),
  limit: z
    .number()
    .int()
    .min(1)
    .max(50)
    .default(10)
    .describe("Maximum number of results to return"),
  threshold: z
    .number()
    .min(0)
    .max(1)
    .default(0.15)
    .describe("Minimum similarity threshold (0-1, higher = more similar)"),
  type: z
    .enum(["bookmark", "note", "image"])
    .optional()
    .describe("Filter by item type"),
});

type SearchParams = z.infer<typeof SearchParamsSchema>;

interface SearchResult {
  item: Item;
  similarity: number;
}

interface SearchResults {
  results: SearchResult[];
  query: string;
  totalFound: number;
}

export const search = defineSkill({
  name: "search",
  description:
    "Search items using semantic similarity. Enter a natural language query and get the most relevant bookmarks, notes, and images.",
  parameters: SearchParamsSchema,

  async execute(params: SearchParams): Promise<SkillResult<SearchResults>> {
    try {
      // Generate embedding outside of DB connection
      console.log(`Searching for: "${params.query}"...`);
      const { embedding: queryEmbedding } = await embedQuery(params.query);
      const embeddingStr = `[${queryEmbedding.join(",")}]`;

      return await withDb(async ({ pglite }) => {
        const typeFilter = params.type ? `AND type = $4` : "";
        const queryParams = params.type
          ? [embeddingStr, params.threshold, params.limit, params.type]
          : [embeddingStr, params.threshold, params.limit];

        const result = await pglite.query<{
          id: string;
          type: string;
          url: string;
          title: string | null;
          description: string | null;
          content: string | null;
          metadata: unknown;
          created_at: string;
          updated_at: string;
          similarity: number;
        }>(
          `
          SELECT 
            id,
            type,
            url,
            title,
            description,
            content,
            metadata,
            created_at,
            updated_at,
            1 - (embedding <=> $1::vector) as similarity
          FROM items
          WHERE embedding IS NOT NULL
          AND 1 - (embedding <=> $1::vector) >= $2
          ${typeFilter}
          ORDER BY embedding <=> $1::vector
          LIMIT $3
        `,
          queryParams
        );

        const results: SearchResult[] = result.rows.map((row) => ({
          item: {
            id: row.id,
            type: row.type as Item["type"],
            url: row.url,
            title: row.title,
            description: row.description,
            content: row.content,
            embedding: null,
            metadata: row.metadata as Item["metadata"],
            createdAt: new Date(row.created_at),
            updatedAt: new Date(row.updated_at),
          },
          similarity: row.similarity,
        }));

        return {
          success: true,
          data: {
            results,
            query: params.query,
            totalFound: results.length,
          },
          message:
            results.length > 0
              ? `Found ${results.length} item(s) matching "${params.query}"`
              : `No items found matching "${params.query}"`,
        };
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return {
        success: false,
        error: `Search failed: ${message}`,
      };
    }
  },
});

export default search;
