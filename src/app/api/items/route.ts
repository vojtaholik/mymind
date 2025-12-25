import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { randomUUID } from "crypto";
import { listItems, saveBookmark, deleteItem } from "@/skills";
import { addPending, removePending, getPending, hasPending } from "@/lib/pending-store";

export const dynamic = "force-dynamic";

const SaveBookmarkSchema = z.object({
  url: z.string().url(),
  tags: z.array(z.string()).optional(),
  notes: z.string().optional(),
});

const DeleteItemSchema = z
  .object({
    itemId: z.string().uuid().optional(),
    url: z.string().optional(),
  })
  .refine((data) => data.itemId || data.url, {
    message: "Either itemId or url must be provided",
  });

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const limit = parseInt(searchParams.get("limit") || "20", 10);
  const offset = parseInt(searchParams.get("offset") || "0", 10);
  const tag = searchParams.get("tag") || undefined;
  const type = searchParams.get("type") as
    | "bookmark"
    | "note"
    | "image"
    | undefined;
  const sortBy =
    (searchParams.get("sortBy") as "created" | "updated" | "title") ||
    "created";
  const sortOrder = (searchParams.get("sortOrder") as "asc" | "desc") || "desc";

  const result = await listItems.execute({
    limit,
    offset,
    tag,
    type: type || undefined,
    sortBy,
    sortOrder,
  });

  if (!result.success) {
    return NextResponse.json(
      { success: false, error: result.error },
      { status: 500 }
    );
  }

  // Include pending items in response
  const pending = getPending();

  return NextResponse.json({
    success: true,
    items: result.data.items,
    pending,
    total: result.data.total,
    hasMore: result.data.hasMore,
  });
}

export async function POST(request: NextRequest) {
  const pendingId = randomUUID();
  
  try {
    const body = await request.json();
    const params = SaveBookmarkSchema.parse(body);

    // Check if this URL is already being processed
    if (hasPending(params.url)) {
      return NextResponse.json(
        { success: false, error: "This URL is already being processed" },
        { status: 409 }
      );
    }

    // Add to pending store so UI can show loading card
    addPending({
      id: pendingId,
      type: "bookmark",
      url: params.url,
    });

    const result = await saveBookmark.execute(params);

    // Remove from pending store
    removePending(pendingId);

    if (!result.success) {
      return NextResponse.json(
        { success: false, error: result.error },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      item: result.data.item,
      isNew: result.data.isNew,
      tags: result.data.tags,
      message: result.message,
    });
  } catch (error) {
    // Always clean up pending state on error
    removePending(pendingId);
    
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

export async function DELETE(request: NextRequest) {
  try {
    const body = await request.json();
    const params = DeleteItemSchema.parse(body);

    const result = await deleteItem.execute(params);

    if (!result.success) {
      return NextResponse.json(
        { success: false, error: result.error },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      ...result.data,
      message: result.message,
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
