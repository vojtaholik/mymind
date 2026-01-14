/**
 * Demo script for AI-powered capture
 *
 * Run with: bun examples/ai-capture-demo.ts <url>
 *
 * Example:
 *   bun examples/ai-capture-demo.ts https://www.nytimes.com
 */

import { scrapeUrl } from "../src/lib/scraper";
import { captureUrlWithAI } from "../src/lib/capture-ai";

// Check for API key
if (!process.env.ANTHROPIC_API_KEY) {
	console.error("❌ Error: ANTHROPIC_API_KEY environment variable is required");
	console.log("\nSet it in your .env.local file:");
	console.log("  ANTHROPIC_API_KEY=sk-ant-...\n");
	process.exit(1);
}

// Get URL from command line
const url = process.argv[2];

if (!url) {
	console.error("❌ Error: Please provide a URL to capture");
	console.log("\nUsage:");
	console.log("  bun examples/ai-capture-demo.ts <url>\n");
	console.log("Example:");
	console.log("  bun examples/ai-capture-demo.ts https://www.nytimes.com\n");
	process.exit(1);
}

// Validate URL
try {
	new URL(url);
} catch {
	console.error(`❌ Error: Invalid URL: ${url}`);
	process.exit(1);
}

console.log("🤖 AI-Powered Capture Demo\n");
console.log(`📍 URL: ${url}\n`);

console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
console.log("Test 1: Direct AI Capture (capture-ai.ts)");
console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n");

try {
	const start1 = Date.now();
	const aiResult = await captureUrlWithAI(url);
	const duration1 = ((Date.now() - start1) / 1000).toFixed(2);

	console.log(`✅ Capture completed in ${duration1}s\n`);
	console.log("Results:");
	console.log(`  📸 Thumbnail: ${aiResult.thumbnail}`);
	console.log(`  📄 HTML length: ${aiResult.html.length.toLocaleString()} chars`);
	console.log(`  🖼️  Images: ${aiResult.images.length}`);

	if (aiResult.aiActions && aiResult.aiActions.length > 0) {
		console.log(`\n  🤖 AI Actions (${aiResult.aiActions.length}):`);
		for (const action of aiResult.aiActions) {
			console.log(`     • ${action}`);
		}
	} else {
		console.log("\n  ℹ️  No AI actions needed (clean page)");
	}
} catch (error) {
	console.error("❌ AI capture failed:", error);
}

console.log("\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
console.log("Test 2: Through Scraper API (scraper.ts)");
console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n");

try {
	const start2 = Date.now();
	const scraped = await scrapeUrl(url, {
		capture: true,
		aiCapture: true,
	});
	const duration2 = ((Date.now() - start2) / 1000).toFixed(2);

	console.log(`✅ Scrape completed in ${duration2}s\n`);
	console.log("Results:");
	console.log(`  📌 Title: ${scraped.title}`);
	console.log(`  📝 Description: ${scraped.description?.slice(0, 100)}...`);
	console.log(`  ✍️  Author: ${scraped.author || "N/A"}`);
	console.log(`  🌐 Site: ${scraped.siteName || "N/A"}`);
	console.log(`  📸 Thumbnail: ${scraped.thumbnail}`);
	console.log(`  🖼️  Images: ${scraped.images.length}`);
	console.log(`  📄 Content length: ${(scraped.textContent?.length || 0).toLocaleString()} chars`);
} catch (error) {
	console.error("❌ Scrape failed:", error);
}

console.log("\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
console.log("Test 3: Standard Capture (no AI)");
console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n");

try {
	const start3 = Date.now();
	const standard = await scrapeUrl(url, {
		capture: true,
		aiCapture: false, // Disable AI for comparison
	});
	const duration3 = ((Date.now() - start3) / 1000).toFixed(2);

	console.log(`✅ Standard capture completed in ${duration3}s\n`);
	console.log("Results:");
	console.log(`  📌 Title: ${standard.title}`);
	console.log(`  📸 Thumbnail: ${standard.thumbnail}`);
	console.log(`  📄 Content length: ${(standard.textContent?.length || 0).toLocaleString()} chars`);
} catch (error) {
	console.error("❌ Standard capture failed:", error);
}

console.log("\n✨ Demo complete!\n");

// Exit cleanly
process.exit(0);
