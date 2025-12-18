"use client";

import { useEffect, useCallback, useState } from "react";

interface ItemMetadata {
  author?: string;
  siteName?: string;
  favicon?: string;
  ogImage?: string;
  screenshot?: string;
  images?: string[];
  imagePath?: string;
  mediaType?: string;
  notes?: string;
}

type ItemType = "bookmark" | "note" | "image";

interface Item {
  id: string;
  type: ItemType;
  url: string;
  title: string | null;
  description: string | null;
  content: string | null;
  metadata: ItemMetadata | null;
  createdAt: string;
  tags: string[];
}

interface PreviewItemModalProps {
  item: Item;
  isOpen: boolean;
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

// Convert local file path to API route
function getImageUrl(localPath: string | undefined): string | null {
  if (!localPath) return null;
  const match = localPath.match(/\/data\/(.+)$/);
  if (match) {
    return `/api/images/${match[1]}`;
  }
  return null;
}

function formatDate(dateString: string): string {
  const date = new Date(dateString);
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function PreviewItemModal({
  item,
  isOpen,
  onClose,
  onEdit,
  onDelete,
}: PreviewItemModalProps) {
  const [copied, setCopied] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const isBookmark = item.type === "bookmark";
  const isNote = item.type === "note";
  const isImage = item.type === "image";

  const domain = isBookmark
    ? new URL(item.url).hostname.replace("www.", "")
    : null;

  const screenshotUrl = getImageUrl(item.metadata?.screenshot);
  const imagePath = item.metadata?.imagePath;

  // Handle keyboard shortcuts
  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      } else if (e.key === "e" && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        onEdit();
      }
    },
    [onClose, onEdit]
  );

  useEffect(() => {
    if (!isOpen) return;

    document.addEventListener("keydown", handleKeyDown);
    document.body.style.overflow = "hidden";

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = "";
    };
  }, [isOpen, handleKeyDown]);

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(item.url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error("Failed to copy:", err);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    onDelete();
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-bg-primary/90 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-2xl max-h-[90vh] overflow-hidden rounded-xl border border-border bg-bg-secondary flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Screenshot/Image header */}
        {(screenshotUrl || imagePath) && (
          <div className="relative w-full shrink-0">
            <img
              src={isImage ? imagePath! : screenshotUrl!}
              alt={item.title || "Preview"}
              className="w-full max-h-72 object-cover object-top"
            />
            <div className="absolute inset-0 bg-linear-to-t from-bg-secondary via-transparent to-transparent" />
          </div>
        )}

        {/* Close button */}
        <button
          type="button"
          onClick={onClose}
          className="absolute right-3 top-3 z-10 flex h-8 w-8 items-center justify-center rounded-lg bg-bg-primary/80 text-text-muted transition-colors hover:bg-bg-tertiary hover:text-text-primary"
          title="Close (Esc)"
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6">
          {/* Type badge and metadata */}
          <div className="flex items-center gap-3 text-xs text-text-muted mb-3">
            <span className="rounded-full bg-accent/10 px-2 py-0.5 text-accent font-medium">
              {item.type}
            </span>
            {domain && (
              <>
                <span className="opacity-30">·</span>
                <div className="flex items-center gap-1.5">
                  {item.metadata?.favicon && (
                    <img
                      src={item.metadata.favicon}
                      alt=""
                      className="h-3.5 w-3.5"
                      onError={(e) => {
                        (e.target as HTMLImageElement).style.display = "none";
                      }}
                    />
                  )}
                  <span>{domain}</span>
                </div>
              </>
            )}
            <span className="opacity-30">·</span>
            <span>{formatDate(item.createdAt)}</span>
            {item.metadata?.author && (
              <>
                <span className="opacity-30">·</span>
                <span>by {item.metadata.author}</span>
              </>
            )}
          </div>

          {/* Title */}
          <h2 className="text-xl font-medium text-text-primary leading-snug mb-4">
            {item.title ||
              (isNote
                ? "Untitled note"
                : isImage
                ? "Untitled image"
                : item.url)}
          </h2>

          {/* Description */}
          {item.description && (
            <div className="mb-4">
              <p className="text-sm text-text-secondary leading-relaxed">
                {item.description}
              </p>
            </div>
          )}

          {/* Full content */}
          {item.content && (
            <div className="mb-4">
              <h3 className="text-xs font-medium text-text-muted mb-2 uppercase tracking-wide">
                Content
              </h3>
              <div className="rounded-lg bg-bg-tertiary p-4 max-h-60 overflow-y-auto">
                <p className="text-sm text-text-secondary leading-relaxed whitespace-pre-wrap">
                  {item.content}
                </p>
              </div>
            </div>
          )}

          {/* Personal notes */}
          {item.metadata?.notes && (
            <div className="mb-4">
              <h3 className="text-xs font-medium text-text-muted mb-2 uppercase tracking-wide">
                Your Notes
              </h3>
              <div className="rounded-lg border border-accent/20 bg-accent/5 p-4">
                <p className="text-sm text-text-secondary leading-relaxed whitespace-pre-wrap">
                  {item.metadata.notes}
                </p>
              </div>
            </div>
          )}

          {/* Tags */}
          {item.tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {item.tags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-full bg-accent/10 px-2.5 py-1 text-xs text-accent"
                >
                  {tag}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Action bar */}
        <div className="shrink-0 border-t border-border px-6 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {/* Visit URL (bookmarks only) */}
            {isBookmark && (
              <a
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-medium text-bg-primary transition-colors hover:bg-accent-muted"
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
                  <polyline points="15 3 21 3 21 9" />
                  <line x1="10" x2="21" y1="14" y2="3" />
                </svg>
                Visit
              </a>
            )}

            {/* Copy URL */}
            {(isBookmark || isImage) && (
              <button
                type="button"
                onClick={handleCopyUrl}
                className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm text-text-secondary transition-colors hover:border-border-active hover:text-text-primary"
              >
                {copied ? (
                  <>
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      className="text-success"
                    >
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                    Copied
                  </>
                ) : (
                  <>
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                    >
                      <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                    </svg>
                    Copy URL
                  </>
                )}
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {/* Edit */}
            <button
              type="button"
              onClick={onEdit}
              className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm text-text-secondary transition-colors hover:border-border-active hover:text-text-primary"
              title="Edit (e)"
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
              </svg>
              Edit
            </button>

            {/* Delete */}
            <button
              type="button"
              onClick={handleDelete}
              disabled={deleting}
              className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm text-text-secondary transition-colors hover:border-red-500/30 hover:bg-red-500/10 hover:text-red-400 disabled:opacity-50"
            >
              {deleting ? (
                <div className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" />
              ) : (
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <polyline points="3 6 5 6 21 6" />
                  <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                </svg>
              )}
              Delete
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
