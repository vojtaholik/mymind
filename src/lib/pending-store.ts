/**
 * Simple in-memory store for tracking items that are currently being processed.
 * This allows the UI to show loading cards while bookmarks are being scraped/embedded.
 */

export interface PendingItem {
  id: string;
  type: "bookmark" | "note" | "image";
  url?: string;
  title?: string;
  startedAt: Date;
}

// In-memory store - survives hot reloads in dev, cleared on server restart (which is fine)
const pendingItems = new Map<string, PendingItem>();

export function addPending(item: Omit<PendingItem, "startedAt">): void {
  pendingItems.set(item.id, { ...item, startedAt: new Date() });
}

export function removePending(id: string): void {
  pendingItems.delete(id);
}

export function getPending(): PendingItem[] {
  // Clean up stale items (older than 5 minutes - something probably went wrong)
  const fiveMinutesAgo = Date.now() - 5 * 60 * 1000;
  for (const [id, item] of pendingItems) {
    if (item.startedAt.getTime() < fiveMinutesAgo) {
      pendingItems.delete(id);
    }
  }
  
  return Array.from(pendingItems.values()).sort(
    (a, b) => b.startedAt.getTime() - a.startedAt.getTime()
  );
}

export function hasPending(url: string): boolean {
  for (const item of pendingItems.values()) {
    if (item.url === url) return true;
  }
  return false;
}

