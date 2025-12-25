import { describe, it, expect } from "bun:test";
import { saveBookmark } from "./save-bookmark";

describe("saveBookmark", () => {
	it("should have correct skill metadata", () => {
		expect(saveBookmark.name).toBe("save_bookmark");
		expect(saveBookmark.description).toBeTruthy();
		expect(saveBookmark.parameters).toBeDefined();
	});

	it("validates URL parameter schema", () => {
		// Test the schema directly without executing the full skill
		const schema = saveBookmark.parameters;

		// Valid URL should pass
		const validResult = schema.safeParse({
			url: "https://example.com/test",
		});
		expect(validResult.success).toBe(true);

		// Invalid URL should fail
		const invalidResult = schema.safeParse({
			url: "not-a-valid-url",
		});
		expect(invalidResult.success).toBe(false);
	});

	it("accepts optional tags array", () => {
		const schema = saveBookmark.parameters;

		const result = schema.safeParse({
			url: "https://example.com",
			tags: ["tag1", "tag2"],
		});
		expect(result.success).toBe(true);
	});

	it("accepts optional notes string", () => {
		const schema = saveBookmark.parameters;

		const result = schema.safeParse({
			url: "https://example.com",
			notes: "Some notes about this bookmark",
		});
		expect(result.success).toBe(true);
	});

	// NOTE: Full integration tests for saveBookmark.execute() would require
	// mocking the DB, scraper, embeddings, and summarize modules.
	// These are better tested via integration tests or by running the actual
	// API endpoint with a test database.
});
