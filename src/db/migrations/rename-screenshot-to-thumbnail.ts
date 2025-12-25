/**
 * Migration: Rename metadata.screenshot to metadata.thumbnail
 * Run with: npx tsx src/db/migrations/rename-screenshot-to-thumbnail.ts
 */

import { withDb } from "../client";

async function migrate() {
  console.log("Running migration: screenshot → thumbnail...");

  await withDb(async ({ pglite }) => {
    // Rename the 'screenshot' key to 'thumbnail' in the metadata JSONB
    const result = await pglite.exec(`
      UPDATE items
      SET metadata = (metadata - 'screenshot') || jsonb_build_object('thumbnail', metadata->'screenshot')
      WHERE metadata ? 'screenshot'
      RETURNING id;
    `);

    const count = result[0]?.rows?.length || 0;
    console.log(`✓ Migrated ${count} items`);
  });

  console.log("Migration complete!");
}

migrate().catch((err) => {
  console.error("Migration failed:", err);
  process.exit(1);
});

