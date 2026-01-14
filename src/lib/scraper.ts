import { Readability } from "@mozilla/readability";
import { parseHTML } from "linkedom";
import { z } from "zod";
import { captureUrl, hashUrl } from "./capture";
import { captureUrlWithAI } from "./capture-ai";

// GitHub URL patterns
const GITHUB_REPO_REGEX =
	/^https?:\/\/github\.com\/([^/]+)\/([^/]+)\/?(?:#.*)?$/;

// GitHub API response types
interface GitHubRepo {
	name: string;
	full_name: string;
	description: string | null;
	html_url: string;
	homepage: string | null;
	stargazers_count: number;
	forks_count: number;
	language: string | null;
	topics: string[];
	owner: {
		login: string;
		avatar_url: string;
	};
	default_branch: string;
}

// Fetch README content from GitHub API
async function fetchGitHubReadme(
	owner: string,
	repo: string,
): Promise<string | null> {
	try {
		// Try to get README content via raw URL (no auth needed)
		const branches = ["main", "master"];
		const filenames = ["README.md", "readme.md", "Readme.md", "README"];

		for (const branch of branches) {
			for (const filename of filenames) {
				const rawUrl = `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${filename}`;
				const response = await fetch(rawUrl);
				if (response.ok) {
					return response.text();
				}
			}
		}

		return null;
	} catch {
		return null;
	}
}

// Fetch repo metadata from GitHub API
async function fetchGitHubRepoInfo(
	owner: string,
	repo: string,
): Promise<GitHubRepo | null> {
	try {
		const response = await fetch(
			`https://api.github.com/repos/${owner}/${repo}`,
			{
				headers: {
					Accept: "application/vnd.github.v3+json",
					"User-Agent": "MyMind/1.0",
				},
			},
		);

		if (!response.ok) return null;
		return response.json() as Promise<GitHubRepo>;
	} catch {
		return null;
	}
}

// Special scraper for GitHub repos
async function scrapeGitHubRepo(
	url: string,
	owner: string,
	repo: string,
	options: ScrapeOptions,
): Promise<ScrapedContent> {
	const { capture = true, bookmarkId } = options;

	// Fetch repo info and README in parallel
	const [repoInfo, readmeContent] = await Promise.all([
		fetchGitHubRepoInfo(owner, repo),
		fetchGitHubReadme(owner, repo),
	]);

	// Build title from repo info
	const title = repoInfo
		? `${repoInfo.full_name}${repoInfo.description ? ` - ${repoInfo.description}` : ""}`
		: `${owner}/${repo}`;

	// Build description with key stats
	let description = repoInfo?.description || null;
	if (repoInfo) {
		const stats: string[] = [];
		if (repoInfo.language) stats.push(repoInfo.language);
		if (repoInfo.stargazers_count > 0)
			stats.push(`${repoInfo.stargazers_count.toLocaleString()} stars`);
		if (repoInfo.forks_count > 0)
			stats.push(`${repoInfo.forks_count.toLocaleString()} forks`);
		if (stats.length > 0 && description) {
			description = `${description} (${stats.join(", ")})`;
		} else if (stats.length > 0) {
			description = stats.join(", ");
		}
	}

	// Build text content from README + topics for better search
	const textParts: string[] = [];
	if (repoInfo?.topics && repoInfo.topics.length > 0) {
		textParts.push(`Topics: ${repoInfo.topics.join(", ")}`);
	}
	if (readmeContent) {
		textParts.push(readmeContent);
	} else if (repoInfo?.description) {
		textParts.push(repoInfo.description);
	}
	const textContent = textParts.length > 0 ? textParts.join("\n\n") : null;

	// Use GitHub's og:image - it's a nice card with repo info, skip Puppeteer entirely
	const ogImage = `https://opengraph.githubassets.com/1/${owner}/${repo}`;

	return {
		url,
		title,
		description,
		content: readmeContent, // Store raw markdown as content
		textContent,
		author: repoInfo?.owner.login || owner,
		siteName: "GitHub",
		publishedAt: null,
		ogImage,
		favicon: "https://github.githubassets.com/favicons/favicon.svg",
		lang: null,
		thumbnail: null, // No Puppeteer screenshot for GitHub
		images: [],
	};
}

// Scrape options
export interface ScrapeOptions {
	/** Use Puppeteer for JS-rendered pages and capture thumbnail/images */
	capture?: boolean;
	/** Use AI-powered capture (requires ANTHROPIC_API_KEY) - intelligently dismisses modals/popups */
	aiCapture?: boolean;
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
	thumbnail: z.string().nullable(),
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

	// Check for GitHub repo URLs - use special scraper
	const githubMatch = parsedUrl.match(GITHUB_REPO_REGEX);
	if (githubMatch) {
		const [, owner, repo] = githubMatch;
		console.log(`Detected GitHub repo: ${owner}/${repo}, using GitHub API...`);
		return scrapeGitHubRepo(parsedUrl, owner, repo, options);
	}

	const { capture = true, aiCapture = false, bookmarkId } = options;

	let html: string;
	let thumbnail: string | null = null;
	let images: string[] = [];

	if (capture) {
		// Use AI-powered capture if enabled (chromancer-inspired intelligent automation)
		if (aiCapture && process.env.ANTHROPIC_API_KEY) {
			console.log("Capturing page with AI-powered automation...");
			const captureResult = await captureUrlWithAI(
				parsedUrl,
				bookmarkId || hashUrl(parsedUrl),
			);
			html = captureResult.html;
			thumbnail = captureResult.thumbnail;
			images = captureResult.images;
			if (captureResult.aiActions && captureResult.aiActions.length > 0) {
				console.log(`AI executed ${captureResult.aiActions.length} actions`);
			}
		} else {
			// Use standard Puppeteer for full capture (JS rendering + thumbnail + images)
			console.log("Capturing page with Puppeteer...");
			const captureResult = await captureUrl(
				parsedUrl,
				bookmarkId || hashUrl(parsedUrl),
			);
			html = captureResult.html;
			thumbnail = captureResult.thumbnail;
			images = captureResult.images;
		}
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
		thumbnail,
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
