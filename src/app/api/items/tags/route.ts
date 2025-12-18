import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { addTags } from "@/skills";

export const dynamic = "force-dynamic";

const AddTagsSchema = z
  .object({
    itemId: z.string().uuid().optional(),
    url: z.string().optional(),
    tags: z.array(z.string().min(1)).min(1),
  })
  .refine((data) => data.itemId || data.url, {
    message: "Either itemId or url must be provided",
  });

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const params = AddTagsSchema.parse(body);

    const result = await addTags.execute(params);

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
