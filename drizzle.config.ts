import { defineConfig } from "drizzle-kit";

export default defineConfig({
	schema: "./src/db/schema.ts",
	out: "./src/db/migrations",
	dialect: "postgresql",
	dbCredentials: {
		// pglite uses a local file/idb, but drizzle-kit needs this for generation
		url: "postgresql://localhost/mymind",
	},
});

