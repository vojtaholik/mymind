import { describe, test, expect } from "bun:test";
import { captureUrlWithAI } from "./capture-ai";
import { scrapeUrl } from "./scraper";

describe("AI-powered capture", () => {
	test.skip("should capture a page with AI assistance", async () => {
		// Skip by default - requires ANTHROPIC_API_KEY and live URL
		if (!process.env.ANTHROPIC_API_KEY) {
			console.log("Skipping AI capture test - no ANTHROPIC_API_KEY");
			return;
		}

		// Test with a page known to have popups/modals
		const url = "https://example.com";
		const result = await captureUrlWithAI(url);

		expect(result.thumbnail).toBeTruthy();
		expect(result.html).toBeTruthy();
		expect(result.html.length).toBeGreaterThan(0);

		if (result.aiActions) {
			console.log("AI actions executed:", result.aiActions);
		}
	}, 60000); // 60s timeout for network requests

	test.skip("should work through scraper API with aiCapture option", async () => {
		if (!process.env.ANTHROPIC_API_KEY) {
			console.log("Skipping AI scraper test - no ANTHROPIC_API_KEY");
			return;
		}

		const url = "https://example.com";
		const result = await scrapeUrl(url, {
			capture: true,
			aiCapture: true,
		});

		expect(result.url).toBe(url);
		expect(result.title).toBeTruthy();
		expect(result.thumbnail).toBeTruthy();
	}, 60000);

	test("should fall back gracefully without ANTHROPIC_API_KEY", async () => {
		// This test ensures the system works even without AI
		const originalKey = process.env.ANTHROPIC_API_KEY;
		delete process.env.ANTHROPIC_API_KEY;

		try {
			// Should still work, just without AI assistance
			const url = "https://example.com";
			const result = await scrapeUrl(url, {
				capture: true,
				aiCapture: true, // Requested but will fall back to standard capture
			});

			expect(result.url).toBe(url);
		} finally {
			// Restore original key
			if (originalKey) {
				process.env.ANTHROPIC_API_KEY = originalKey;
			}
		}
	}, 60000);
});
