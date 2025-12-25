/**
 * Migration: Fix thumbnail paths from screenshots/ to thumbnails/
 * Run with: npx tsx src/db/migrations/fix-thumbnail-paths.ts
 */

import { withDb } from "../client";

async function migrate() {
  console.log("Running migration: fix thumbnail paths...");

  await withDb(async ({ pglite }) => {
    // Update paths in metadata.thumbnail from screenshots/ to thumbnails/
    const result = await pglite.exec(`
      UPDATE items
      SET metadata = jsonb_set(
        metadata,
        '{thumbnail}',
        to_jsonb(replace(metadata->>'thumbnail', '/screenshots/', '/thumbnails/'))
      )
      WHERE metadata->>'thumbnail' LIKE '%/screenshots/%'
      RETURNING id;
    `);

    const count = result[0]?.rows?.length || 0;
    console.log(`✓ Fixed ${count} thumbnail paths`);
  });

  console.log("Migration complete!");
}

migrate().catch((err) => {
  console.error("Migration failed:", err);
  process.exit(1);
});

