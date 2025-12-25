import { describe, it, expect } from "bun:test";
import {
	extractTextForEmbedding,
	ScrapedContentSchema,
	type ScrapedContent,
} from "./scraper";

describe("scraper", () => {
	describe("ScrapedContentSchema", () => {
		it("validates a complete scraped content object", () => {
			const content = {
				url: "https://example.com",
				title: "Test Title",
				description: "Test description",
				content: "<p>HTML content</p>",
				textContent: "Plain text content",
				author: "Test Author",
				siteName: "Example Site",
				publishedAt: "2024-01-01",
				ogImage: "https://example.com/image.jpg",
				favicon: "https://example.com/favicon.ico",
				lang: "en",
				thumbnail: "/data/thumbnails/abc.png",
				images: ["/data/images/1.jpg"],
			};

			const result = ScrapedContentSchema.safeParse(content);
			expect(result.success).toBe(true);
		});

		it("allows null for optional fields", () => {
			const content = {
				url: "https://example.com",
				title: null,
				description: null,
				content: null,
				textContent: null,
				author: null,
				siteName: null,
				publishedAt: null,
				ogImage: null,
				favicon: null,
				lang: null,
				thumbnail: null,
				images: [],
			};

			const result = ScrapedContentSchema.safeParse(content);
			expect(result.success).toBe(true);
		});

		it("requires a valid URL", () => {
			const content = {
				url: "not-a-url",
				title: null,
				description: null,
				content: null,
				textContent: null,
				author: null,
				siteName: null,
				publishedAt: null,
				ogImage: null,
				favicon: null,
				lang: null,
				thumbnail: null,
				images: [],
			};

			const result = ScrapedContentSchema.safeParse(content);
			expect(result.success).toBe(false);
		});
	});

	describe("extractTextForEmbedding", () => {
		it("combines title, description, and content", () => {
			const scraped: ScrapedContent = {
				url: "https://example.com",
				title: "Test Title",
				description: "Test description",
				content: "<p>HTML content</p>",
				textContent: "Plain text content",
				author: null,
				siteName: null,
				publishedAt: null,
				ogImage: null,
				favicon: null,
				lang: null,
				thumbnail: null,
				images: [],
			};

			const result = extractTextForEmbedding(scraped);

			expect(result).toContain("Test Title");
			expect(result).toContain("Test description");
			expect(result).toContain("Plain text content");
		});

		it("handles missing fields gracefully", () => {
			const scraped: ScrapedContent = {
				url: "https://example.com",
				title: null,
				description: null,
				content: null,
				textContent: null,
				author: null,
				siteName: null,
				publishedAt: null,
				ogImage: null,
				favicon: null,
				lang: null,
				thumbnail: null,
				images: [],
			};

			const result = extractTextForEmbedding(scraped);

			expect(result).toBe("");
		});

		it("truncates very long content to 8000 chars", () => {
			const longContent = "x".repeat(10000);
			const scraped: ScrapedContent = {
				url: "https://example.com",
				title: null,
				description: null,
				content: null,
				textContent: longContent,
				author: null,
				siteName: null,
				publishedAt: null,
				ogImage: null,
				favicon: null,
				lang: null,
				thumbnail: null,
				images: [],
			};

			const result = extractTextForEmbedding(scraped);

			expect(result.length).toBeLessThanOrEqual(8000);
		});
	});
});
