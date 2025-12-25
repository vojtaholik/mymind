import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { randomUUID } from "crypto";
import { saveNote } from "@/skills";
import { addPending, removePending } from "@/lib/pending-store";

export const dynamic = "force-dynamic";

const SaveNoteSchema = z.object({
  content: z.string().min(1),
  title: z.string().optional(),
  tags: z.array(z.string()).optional(),
});

export async function POST(request: NextRequest) {
  const pendingId = randomUUID();
  
  try {
    const body = await request.json();
    const params = SaveNoteSchema.parse(body);

    // Add to pending store so UI can show loading card
    addPending({
      id: pendingId,
      type: "note",
      title: params.title,
    });

    const result = await saveNote.execute(params);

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
