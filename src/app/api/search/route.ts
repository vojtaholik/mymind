import { NextRequest, NextResponse } from "next/server";
import { eq, inArray } from "drizzle-orm";
import { search } from "@/skills";
import { withDb } from "@/db/client";
import { tags, itemTags } from "@/db/schema";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const query = searchParams.get("q");
  const limit = parseInt(searchParams.get("limit") || "20", 10);
  const threshold = parseFloat(searchParams.get("threshold") || "0.15");
  const type = searchParams.get("type") as "bookmark" | "note" | undefined;

  if (!query) {
    return NextResponse.json(
      { success: false, error: "Query parameter 'q' is required" },
      { status: 400 }
    );
  }

  const result = await search.execute({
    query,
    limit,
    threshold,
    type: type || undefined,
  });

  if (!result.success) {
    return NextResponse.json(
      { success: false, error: result.error },
      { status: 500 }
    );
  }

  // Fetch tags for all results
  const results = await withDb(async ({ db }) => {
    return Promise.all(
      result.data.results.map(async (r) => {
        const itemTagLinks = await db
          .select({ tagId: itemTags.tagId })
          .from(itemTags)
          .where(eq(itemTags.itemId, r.item.id));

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
          ...r.item,
          similarity: r.similarity,
          tags: tagNames,
        };
      })
    );
  });

  return NextResponse.json({
    success: true,
    results,
    query: result.data.query,
    total: result.data.totalFound,
  });
}
