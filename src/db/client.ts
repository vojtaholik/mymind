import { PGlite } from "@electric-sql/pglite";
import { vector } from "@electric-sql/pglite/vector";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "./schema";
import { join } from "path";

function createDb(pglite: PGlite) {
  return drizzle(pglite, { schema });
}

// Determine storage path based on environment
function getDataDir(): string {
  // For Node.js, use file system
  if (typeof window === "undefined") {
    const dataPath =
      process.env.MYMIND_DATA_DIR || join(process.cwd(), ".mymind-data");
    return dataPath;
  }
  // For browser, use IndexedDB
  return "idb://mymind";
}

const SCHEMA_SQL = `
  CREATE TABLE IF NOT EXISTS items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    type TEXT NOT NULL DEFAULT 'bookmark',
    url TEXT NOT NULL UNIQUE,
    title TEXT,
    description TEXT,
    content TEXT,
    embedding vector(1536),
    metadata JSONB,
    created_at TIMESTAMP DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMP DEFAULT NOW() NOT NULL
  );

  CREATE TABLE IF NOT EXISTS tags (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL UNIQUE,
    created_at TIMESTAMP DEFAULT NOW() NOT NULL
  );

  CREATE TABLE IF NOT EXISTS item_tags (
    item_id UUID NOT NULL REFERENCES items(id) ON DELETE CASCADE,
    tag_id UUID NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
    PRIMARY KEY (item_id, tag_id)
  );

  CREATE INDEX IF NOT EXISTS items_url_idx ON items(url);
  CREATE INDEX IF NOT EXISTS items_type_idx ON items(type);
  CREATE INDEX IF NOT EXISTS items_created_at_idx ON items(created_at);
  CREATE INDEX IF NOT EXISTS tags_name_idx ON tags(name);
  CREATE INDEX IF NOT EXISTS item_tags_item_idx ON item_tags(item_id);
  CREATE INDEX IF NOT EXISTS item_tags_tag_idx ON item_tags(tag_id);
  
  CREATE INDEX IF NOT EXISTS items_embedding_idx 
    ON items USING hnsw (embedding vector_cosine_ops);
`;

// Opens a fresh PGLite connection, runs the callback, then closes.
// This ensures we always read fresh data and don't leak connections.
export async function withDb<T>(
  fn: (ctx: { db: ReturnType<typeof createDb>; pglite: PGlite }) => Promise<T>
): Promise<T> {
  const dataDir = getDataDir();

  const pglite = new PGlite({
    dataDir,
    extensions: { vector },
  });

  try {
    await pglite.waitReady;
    await pglite.exec("CREATE EXTENSION IF NOT EXISTS vector;");
    await pglite.exec(SCHEMA_SQL);

    const db = createDb(pglite);
    return await fn({ db, pglite });
  } finally {
    await pglite.close();
  }
}

// Legacy exports for backward compatibility - but prefer withDb
export async function getDb() {
  const dataDir = getDataDir();

  const pglite = new PGlite({
    dataDir,
    extensions: { vector },
  });

  await pglite.waitReady;
  await pglite.exec("CREATE EXTENSION IF NOT EXISTS vector;");

  const db = createDb(pglite);

  return { db, pglite };
}

export async function initializeSchema() {
  await withDb(async ({ pglite }) => {
    await pglite.exec(SCHEMA_SQL);
  });
}

// Export types
export type Database = Awaited<ReturnType<typeof getDb>>["db"];
