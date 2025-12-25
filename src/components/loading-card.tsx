"use client";

type PendingItemType = "bookmark" | "note" | "image";

interface PendingItem {
  id: string;
  type: PendingItemType;
  url?: string;
  title?: string;
}

interface LoadingCardProps {
  item: PendingItem;
}

export function LoadingCard({ item }: LoadingCardProps) {
  const isBookmark = item.type === "bookmark";
  const isNote = item.type === "note";
  const isImage = item.type === "image";

  // Extract domain from URL if available
  const domain = item.url ? getDomain(item.url) : null;

  return (
    <article className="group relative overflow-hidden rounded-xl border border-accent/30 bg-bg-secondary animate-pulse">
      {/* Shimmer overlay */}
      <div className="absolute inset-0 -translate-x-full animate-shimmer bg-gradient-to-r from-transparent via-white/5 to-transparent" />

      {/* Thumbnail skeleton for bookmarks */}
      {isBookmark && (
        <div className="relative aspect-video w-full bg-bg-tertiary">
          <div className="absolute inset-0 flex items-center justify-center">
            <svg
              className="w-8 h-8 text-accent/40 animate-spin"
              fill="none"
              viewBox="0 0 24 24"
            >
              <circle
                className="opacity-25"
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                strokeWidth="3"
              />
              <path
                className="opacity-75"
                fill="currentColor"
                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
              />
            </svg>
          </div>
          <div className="absolute inset-0 bg-gradient-to-t from-bg-secondary/80 to-transparent" />
        </div>
      )}

      <div className="p-4">
        <div className="flex items-start gap-3">
          {/* Icon */}
          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent/10">
            {isBookmark && (
              <svg
                className="w-4 h-4 text-accent animate-pulse"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
                strokeWidth="2"
              >
                <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
                <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
              </svg>
            )}
            {isNote && (
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                className="text-accent animate-pulse"
              >
                <path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z" />
                <polyline points="14 2 14 8 20 8" />
              </svg>
            )}
            {isImage && (
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                className="text-accent animate-pulse"
              >
                <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
                <circle cx="8.5" cy="8.5" r="1.5" />
                <polyline points="21 15 16 10 5 21" />
              </svg>
            )}
          </div>

          <div className="min-w-0 flex-1">
            {/* Title - show URL for bookmarks, "Saving..." for others */}
            <h2 className="font-medium text-text-primary leading-snug line-clamp-2 text-sm">
              {isBookmark ? (
                <span className="text-accent">Saving bookmark...</span>
              ) : isNote ? (
                <span className="text-accent">Saving note...</span>
              ) : (
                <span className="text-accent">Saving image...</span>
              )}
            </h2>

            {/* Domain or type indicator */}
            <div className="mt-1 flex items-center gap-2 text-xs text-text-muted">
              {domain && <span className="truncate max-w-[150px]">{domain}</span>}
              {!domain && (
                <span className="text-accent/60">
                  {isBookmark ? "fetching page..." : isNote ? "note" : "image"}
                </span>
              )}
            </div>

            {/* URL preview for bookmarks */}
            {item.url && (
              <p className="mt-2 text-xs text-text-muted truncate opacity-60">
                {item.url}
              </p>
            )}

            {/* Skeleton description */}
            <div className="mt-3 space-y-2">
              <div className="h-3 bg-bg-tertiary rounded w-full" />
              <div className="h-3 bg-bg-tertiary rounded w-3/4" />
            </div>

            {/* Skeleton tags */}
            <div className="mt-3 flex gap-1.5">
              <div className="h-5 w-12 bg-accent/10 rounded-full" />
              <div className="h-5 w-16 bg-accent/10 rounded-full" />
            </div>
          </div>
        </div>
      </div>

      {/* Loading indicator badge */}
      <div className="absolute top-3 right-3 flex items-center gap-1.5 px-2 py-1 bg-accent/20 rounded-full">
        <div className="w-1.5 h-1.5 rounded-full bg-accent animate-pulse" />
        <span className="text-[10px] text-accent font-medium">saving</span>
      </div>
    </article>
  );
}

function getDomain(url: string): string | null {
  try {
    return new URL(url).hostname.replace("www.", "");
  } catch {
    return null;
  }
}

export type { PendingItem };

