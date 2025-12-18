import { NextRequest, NextResponse } from "next/server";
import { readFile, stat } from "node:fs/promises";
import { join, extname } from "node:path";

// Data directory - only serve from here
const DATA_DIR = join(process.cwd(), "data");

// MIME types for images
const MIME_TYPES: Record<string, string> = {
	".png": "image/png",
	".jpg": "image/jpeg",
	".jpeg": "image/jpeg",
	".gif": "image/gif",
	".webp": "image/webp",
	".svg": "image/svg+xml",
};

export async function GET(
	_request: NextRequest,
	{ params }: { params: Promise<{ path: string[] }> },
) {
	const { path: pathSegments } = await params;

	// Reconstruct the path
	const relativePath = pathSegments.join("/");

	// Security: prevent directory traversal
	if (relativePath.includes("..")) {
		return NextResponse.json({ error: "Invalid path" }, { status: 400 });
	}

	const fullPath = join(DATA_DIR, relativePath);

	// Ensure the path is within DATA_DIR
	if (!fullPath.startsWith(DATA_DIR)) {
		return NextResponse.json({ error: "Invalid path" }, { status: 400 });
	}

	try {
		// Check if file exists
		const stats = await stat(fullPath);
		if (!stats.isFile()) {
			return NextResponse.json({ error: "Not a file" }, { status: 400 });
		}

		// Get MIME type
		const ext = extname(fullPath).toLowerCase();
		const contentType = MIME_TYPES[ext];

		if (!contentType) {
			return NextResponse.json(
				{ error: "Unsupported file type" },
				{ status: 400 },
			);
		}

		// Read and serve the file
		const buffer = await readFile(fullPath);

		return new NextResponse(buffer, {
			headers: {
				"Content-Type": contentType,
				"Cache-Control": "public, max-age=31536000, immutable",
			},
		});
	} catch (error) {
		if (
			error instanceof Error &&
			"code" in error &&
			error.code === "ENOENT"
		) {
			return NextResponse.json({ error: "File not found" }, { status: 404 });
		}
		console.error("Error serving image:", error);
		return NextResponse.json(
			{ error: "Internal server error" },
			{ status: 500 },
		);
	}
}
