import { describe, it, expect } from "bun:test";
import { hashUrl } from "./capture";

describe("capture", () => {
	describe("hashUrl", () => {
		it("generates consistent hashes for the same URL", () => {
			const url = "https://example.com/test";
			const hash1 = hashUrl(url);
			const hash2 = hashUrl(url);
			expect(hash1).toBe(hash2);
		});

		it("generates 16-character hex strings", () => {
			const hash = hashUrl("https://example.com");
			expect(hash).toHaveLength(16);
			expect(hash).toMatch(/^[a-f0-9]+$/);
		});

		it("generates different hashes for different URLs", () => {
			const hash1 = hashUrl("https://example.com/a");
			const hash2 = hashUrl("https://example.com/b");
			expect(hash1).not.toBe(hash2);
		});
	});

	// NOTE: captureUrl() uses puppeteer which is hard to mock in bun:test
	// The key protection against the page.thumbnail() bug is TypeScript itself.
	// TypeScript will error if you call a method that doesn't exist on Page.
	// Run `bun run typecheck` to catch these errors at build time.
});
