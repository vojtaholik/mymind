import { Readability } from "@mozilla/readability";
import { parseHTML } from "linkedom";
import { z } from "zod";
import { captureUrl, hashUrl } from "./capture";

// Scrape options
export interface ScrapeOptions {
	/** Use Puppeteer for JS-rendered pages and capture screenshot/images */
	capture?: boolean;
	/** Bookmark ID for file naming (auto-generated from URL hash if not provided) */
	bookmarkId?: string;
}

// Zod schema for scraped content
export const ScrapedContentSchema = z.object({
	url: z.string().url(),
	title: z.string().nullable(),
	description: z.string().nullable(),
	content: z.string().nullable(),
	textContent: z.string().nullable(),
	author: z.string().nullable(),
	siteName: z.string().nullable(),
	publishedAt: z.string().nullable(),
	ogImage: z.string().nullable(),
	favicon: z.string().nullable(),
	lang: z.string().nullable(),
	// New fields for visual capture
	screenshot: z.string().nullable(),
	images: z.array(z.string()),
});

export type ScrapedContent = z.infer<typeof ScrapedContentSchema>;

// Extract metadata from meta tags
function extractMetadata(
	doc: Document,
	baseUrl: string,
): Partial<ScrapedContent> {
	const getMeta = (name: string): string | null => {
		const el =
			doc.querySelector(`meta[property="${name}"]`) ||
			doc.querySelector(`meta[name="${name}"]`);
		return el?.getAttribute("content") ?? null;
	};

	// Try to find favicon
	let favicon: string | null = null;
	const faviconEl =
		doc.querySelector('link[rel="icon"]') ||
		doc.querySelector('link[rel="shortcut icon"]');
	if (faviconEl) {
		const href = faviconEl.getAttribute("href");
		if (href) {
			favicon = href.startsWith("http") ? href : new URL(href, baseUrl).href;
		}
	} else {
		// Default to /favicon.ico
		try {
			favicon = new URL("/favicon.ico", baseUrl).href;
		} catch {
			favicon = null;
		}
	}

	return {
		title: getMeta("og:title") || doc.title || null,
		description:
			getMeta("og:description") ||
			getMeta("description") ||
			getMeta("twitter:description") ||
			null,
		author:
			getMeta("author") ||
			getMeta("article:author") ||
			getMeta("twitter:creator") ||
			null,
		siteName: getMeta("og:site_name") || null,
		publishedAt:
			getMeta("article:published_time") || getMeta("datePublished") || null,
		ogImage: getMeta("og:image") || getMeta("twitter:image") || null,
		lang: doc.documentElement.lang || getMeta("og:locale") || null,
		favicon,
	};
}

// Main scrape function
export async function scrapeUrl(
	url: string,
	options: ScrapeOptions = {},
): Promise<ScrapedContent> {
	// Validate URL
	const parsedUrl = z.string().url().parse(url);
	const { capture = true, bookmarkId } = options;

	let html: string;
	let screenshot: string | null = null;
	let images: string[] = [];

	if (capture) {
		// Use Puppeteer for full capture (JS rendering + screenshot + images)
		console.log("Capturing page with Puppeteer...");
		const captureResult = await captureUrl(
			parsedUrl,
			bookmarkId || hashUrl(parsedUrl),
		);
		html = captureResult.html;
		screenshot = captureResult.screenshot;
		images = captureResult.images;
	} else {
		// Simple fetch (faster but no JS rendering)
		const response = await fetch(parsedUrl, {
			headers: {
				"User-Agent":
					"Mozilla/5.0 (compatible; MyMind/1.0; +https://github.com/mymind)",
				Accept:
					"text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
			},
		});

		if (!response.ok) {
			throw new Error(
				`Failed to fetch ${url}: ${response.status} ${response.statusText}`,
			);
		}

		html = await response.text();
	}

	// Parse with linkedom (ESM compatible)
	const { document: doc } = parseHTML(html);

	// Extract metadata first
	const metadata = extractMetadata(doc as unknown as Document, parsedUrl);

	// Use Readability to extract main content
	// Clone the document for Readability (it modifies the DOM)
	const { document: clonedDoc } = parseHTML(html);
	const reader = new Readability(clonedDoc as unknown as Document);
	const article = reader.parse();

	// Build result
	const result: ScrapedContent = {
		url: parsedUrl,
		title: article?.title || metadata.title || null,
		description: metadata.description || article?.excerpt || null,
		content: article?.content || null, // HTML content
		textContent: article?.textContent || null, // Plain text
		author: metadata.author || article?.byline || null,
		siteName: metadata.siteName || article?.siteName || null,
		publishedAt: metadata.publishedAt || null,
		ogImage: metadata.ogImage || null,
		favicon: metadata.favicon || null,
		lang: metadata.lang || article?.lang || null,
		screenshot,
		images,
	};

	return ScrapedContentSchema.parse(result);
}

// Simplified text extraction for embedding
export function extractTextForEmbedding(scraped: ScrapedContent): string {
	const parts: string[] = [];

	if (scraped.title) {
		parts.push(scraped.title);
	}

	if (scraped.description) {
		parts.push(scraped.description);
	}

	if (scraped.textContent) {
		// Truncate if too long (voyage-3 handles up to 32k tokens but let's be reasonable)
		const maxLength = 8000;
		const text = scraped.textContent.slice(0, maxLength);
		parts.push(text);
	}

	return parts.join("\n\n");
}
