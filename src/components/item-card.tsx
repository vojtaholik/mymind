"use client";

import { useState, useMemo } from "react";
import { Lightbox } from "./lightbox";

interface ItemMetadata {
  author?: string;
  siteName?: string;
  favicon?: string;
  ogImage?: string;
  thumbnail?: string;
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
  similarity?: number;
}

interface ItemCardProps {
  item: Item;
  showSimilarity?: boolean;
  onDelete?: (id: string) => void;
  onEdit?: (item: Item) => void;
  onPreview?: (item: Item) => void;
}

// Convert local file path to API route
function getImageUrl(localPath: string | undefined): string | null {
  if (!localPath) return null;
  // Extract the path after /data/
  const match = localPath.match(/\/data\/(.+)$/);
  if (match) {
    return `/api/images/${match[1]}`;
  }
  return null;
}

// Generate a deterministic "random" number from a string (for consistent rotations)
function hashString(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash |= 0;
  }
  return hash;
}

// Generate rotation and offset for stacked images
function getStackTransform(imagePath: string, index: number): string {
  const hash = hashString(imagePath + index);
  // Rotation between -5 and 5 degrees
  const rotation = ((hash % 100) / 100) * 10 - 5;
  // Slight offset for depth effect
  const offsetX = ((hash % 50) / 50) * 6 - 3;
  const offsetY = ((hash % 30) / 30) * 4 - 2;
  return `rotate(${rotation}deg) translate(${offsetX}px, ${offsetY}px)`;
}

// Image stack component - shows images stacked behind the card
interface ImageStackProps {
  images: string[];
  maxVisible?: number;
}

function ImageStack({ images, maxVisible = 3 }: ImageStackProps) {
  // Only show up to maxVisible images in the stack
  const visibleImages = images.slice(0, maxVisible);
  const remainingCount = images.length - maxVisible;

  if (visibleImages.length === 0) return null;

  return (
    <div className="absolute inset-0 pointer-events-none">
      {visibleImages.map((img, index) => {
        // Stack from back to front: first images are furthest back
        const zIndex = -visibleImages.length + index;
        const transform = getStackTransform(img, index);
        // Each layer is slightly offset to create depth
        const offsetMultiplier = visibleImages.length - index;
        const bottomOffset = 4 + offsetMultiplier * 3;
        const rightOffset = 4 + offsetMultiplier * 2;

        return (
          <div
            key={img}
            className="absolute rounded-xl overflow-hidden border border-border/50 bg-bg-tertiary shadow-sm"
            style={{
              zIndex,
              transform,
              top: -bottomOffset,
              left: -rightOffset,
              right: rightOffset,
              bottom: bottomOffset,
              transformOrigin: "center center",
            }}
          >
            <img
              src={img}
              alt=""
              className="w-full h-full object-cover opacity-60"
              loading="lazy"
            />
          </div>
        );
      })}
      {/* Count indicator if there are more images */}
      {remainingCount > 0 && (
        <div
          className="absolute -top-2 -right-2 z-10 flex h-5 w-5 items-center justify-center rounded-full bg-accent text-[10px] font-medium text-bg-primary shadow-sm"
          title={`${images.length} images attached`}
        >
          +{remainingCount}
        </div>
      )}
    </div>
  );
}

export function ItemCard({
  item,
  showSimilarity,
  onDelete,
  onEdit,
  onPreview,
}: ItemCardProps) {
  const [imageError, setImageError] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const handleDelete = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (deleting) return;
    setDeleting(true);
    onDelete?.(item.id);
  };

  const handleEdit = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    onEdit?.(item);
  };

  const handlePreview = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    onPreview?.(item);
  };

  const isNote = item.type === "note";
  const isImage = item.type === "image";
  const domain =
    isNote || isImage ? null : new URL(item.url).hostname.replace("www.", "");
  const timeAgo = formatTimeAgo(new Date(item.createdAt));
  const similarityPercent = item.similarity
    ? Math.round(item.similarity * 100)
    : null;

  // For thumbnails: prefer local file, fallback to ogImage URL
  const thumbnailUrl =
    isNote || isImage
      ? null
      : getImageUrl(item.metadata?.thumbnail) || item.metadata?.ogImage || null;
  const imagePath = item.metadata?.imagePath;

  // Additional images for the stack effect
  const additionalImages = useMemo(() => {
    return item.metadata?.images || [];
  }, [item.metadata?.images]);
  const hasImageStack = additionalImages.length > 0;

  // Image card variant
  if (isImage) {
    return (
      <>
        <div className={`relative ${hasImageStack ? "mt-3 ml-3" : ""}`}>
          {hasImageStack && <ImageStack images={additionalImages} />}
          <article
            className="group h-full flex flex-col justify-between relative overflow-hidden rounded-xl border border-border bg-bg-secondary transition-all hover:border-border-active hover:bg-bg-tertiary cursor-pointer"
            onClick={handlePreview}
          >
          {/* Action buttons */}
          <div className="absolute right-3 top-3 z-10 flex gap-1.5 opacity-0 transition-opacity group-hover:opacity-100">
            <button
              type="button"
              onClick={handleEdit}
              className="flex h-7 w-7 items-center justify-center rounded-lg bg-bg-primary/80 text-text-muted transition-all hover:bg-accent/20 hover:text-accent"
              title="Edit item"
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
            </button>
            <button
              type="button"
              onClick={handleDelete}
              disabled={deleting}
              className="flex h-7 w-7 items-center justify-center rounded-lg bg-bg-primary/80 text-text-muted transition-all hover:bg-red-500/20 hover:text-red-400 disabled:opacity-50"
              title="Delete item"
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
            </button>
          </div>

          {/* Similarity indicator */}
          {showSimilarity && similarityPercent !== null && (
            <div className="absolute left-3 top-3 z-10 rounded-full bg-accent/10 px-2 py-0.5 text-xs font-medium text-accent">
              {similarityPercent}% match
            </div>
          )}

          {/* Image preview - clicking opens lightbox */}
          {imagePath && !imageError && (
            <div
              className="relative aspect-video w-full overflow-hidden bg-bg-tertiary"
              onClick={(e) => {
                e.stopPropagation();
                setLightboxOpen(true);
              }}
            >
              <img
                src={imagePath}
                alt={item.title || "Saved image"}
                className="h-full w-full object-cover"
                loading="lazy"
                onError={() => setImageError(true)}
              />
            </div>
          )}

          <div className="p-4 flex-1">
            <div className="flex items-start gap-3">
              {/* Image icon */}
              <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent/10">
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  className="text-accent"
                >
                  <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
                  <circle cx="8.5" cy="8.5" r="1.5" />
                  <polyline points="21 15 16 10 5 21" />
                </svg>
              </div>

              <div className="min-w-0 flex-1">
                {/* Title */}
                <h2 className="font-medium text-text-primary leading-snug line-clamp-2">
                  {item.title || "Untitled image"}
                </h2>

                {/* Meta */}
                <div className="mt-1 flex items-center gap-2 text-xs text-text-muted">
                  <span className="text-accent">image</span>
                  <span className="opacity-30">·</span>
                  <span>{timeAgo}</span>
                </div>

                {/* Description */}
                {item.description && (
                  <p className="mt-2 text-sm text-text-secondary line-clamp-3">
                    {item.description}
                  </p>
                )}

                {/* Tags */}
                {item.tags.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {item.tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-full bg-accent/10 px-2 py-0.5 text-xs text-accent"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </article>
        </div>

        {/* Lightbox */}
        {lightboxOpen && imagePath && (
          <Lightbox
            src={imagePath}
            alt={item.title || "Saved image"}
            onClose={() => setLightboxOpen(false)}
          />
        )}
      </>
    );
  }

  // Note card variant - clicking opens preview
  if (isNote) {
    return (
      <div className={`relative ${hasImageStack ? "mt-3 ml-3" : ""}`}>
        {hasImageStack && <ImageStack images={additionalImages} />}
        <article
          className="group h-full flex flex-col justify-between relative overflow-hidden rounded-xl border border-border bg-bg-secondary transition-all hover:border-border-active hover:bg-bg-tertiary cursor-pointer"
          onClick={handlePreview}
        >
        {/* Action buttons */}
        <div className="absolute right-3 top-3 z-10 flex gap-1.5 opacity-0 transition-opacity group-hover:opacity-100">
          <button
            type="button"
            onClick={handleEdit}
            className="flex h-7 w-7 items-center justify-center rounded-lg bg-bg-primary/80 text-text-muted transition-all hover:bg-accent/20 hover:text-accent"
            title="Edit item"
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
          </button>
          <button
            type="button"
            onClick={handleDelete}
            disabled={deleting}
            className="flex h-7 w-7 items-center justify-center rounded-lg bg-bg-primary/80 text-text-muted transition-all hover:bg-red-500/20 hover:text-red-400 disabled:opacity-50"
            title="Delete item"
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
          </button>
        </div>

        {/* Similarity indicator */}
        {showSimilarity && similarityPercent !== null && (
          <div className="absolute left-3 top-3 rounded-full bg-accent/10 px-2 py-0.5 text-xs font-medium text-accent">
            {similarityPercent}% match
          </div>
        )}

        <div className="p-4 flex-1">
          <div className="flex items-start gap-3">
            {/* Note icon */}
            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent/10">
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                className="text-accent"
              >
                <path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z" />
                <polyline points="14 2 14 8 20 8" />
                <line x1="16" x2="8" y1="13" y2="13" />
                <line x1="16" x2="8" y1="17" y2="17" />
                <line x1="10" x2="8" y1="9" y2="9" />
              </svg>
            </div>

            <div className="min-w-0 flex-1">
              {/* Title */}
              <h2 className="font-medium text-text-primary leading-snug line-clamp-2">
                {item.title || "Untitled note"}
              </h2>

              {/* Meta */}
              <div className="mt-1 flex items-center gap-2 text-xs text-text-muted">
                <span className="text-accent">note</span>
                <span className="opacity-30">·</span>
                <span>{timeAgo}</span>
              </div>

              {/* Content preview */}
              {item.description && (
                <p className="mt-2 text-sm text-text-secondary line-clamp-3">
                  {item.description}
                </p>
              )}

              {/* Tags */}
              {item.tags.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {item.tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-full bg-accent/10 px-2 py-0.5 text-xs text-accent"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </article>
      </div>
    );
  }

  // Bookmark card variant
  // Thumbnail clicks → external URL
  // Rest of card clicks → preview
  return (
    <div className={`relative ${hasImageStack ? "mt-3 ml-3" : ""}`}>
      {hasImageStack && <ImageStack images={additionalImages} />}
      <article
        className="group h-full flex flex-col justify-between relative overflow-hidden rounded-xl border border-border bg-bg-secondary transition-all hover:border-border-active hover:bg-bg-tertiary cursor-pointer"
        onClick={handlePreview}
      >
      {/* Action buttons */}
      <div className="absolute right-3 top-3 z-10 flex gap-1.5 opacity-0 transition-opacity group-hover:opacity-100">
        <button
          type="button"
          onClick={handleEdit}
          className="flex h-7 w-7 items-center justify-center rounded-lg bg-bg-primary/80 text-text-muted transition-all hover:bg-accent/20 hover:text-accent"
          title="Edit item"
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
        </button>
        <button
          type="button"
          onClick={handleDelete}
          disabled={deleting}
          className="flex h-7 w-7 items-center justify-center rounded-lg bg-bg-primary/80 text-text-muted transition-all hover:bg-red-500/20 hover:text-red-400 disabled:opacity-50"
          title="Delete item"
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
        </button>
      </div>

      {/* Similarity indicator */}
      {showSimilarity && similarityPercent !== null && (
        <div className="absolute left-3 top-3 z-10 rounded-full bg-accent/10 px-2 py-0.5 text-xs font-medium text-accent">
          {similarityPercent}% match
        </div>
      )}

      {/* Thumbnail preview - clicking opens external URL */}
      {thumbnailUrl && !imageError && (
        <a
          href={item.url}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          className="relative aspect-video w-full overflow-hidden bg-bg-tertiary block"
        >
          <img
            src={thumbnailUrl}
            alt=""
            className="h-full w-full object-cover object-top"
            loading="lazy"
            onError={() => setImageError(true)}
          />
          <div className="absolute inset-0 bg-linear-to-t from-bg-secondary/80 to-transparent" />
          {/* External link indicator on hover */}
          <div className="absolute inset-0 flex items-center justify-center opacity-0 hover:opacity-100 transition-opacity bg-bg-primary/40">
            <div className="flex items-center gap-2 rounded-lg bg-bg-primary/90 px-3 py-1.5 text-sm text-text-primary">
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
            </div>
          </div>
        </a>
      )}

      <div className="p-4 flex-1">
        <div className="flex items-start gap-3">
          {/* Favicon */}
          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-bg-tertiary">
            {item.metadata?.favicon ? (
              <img
                src={item.metadata.favicon}
                alt=""
                className="h-4 w-4"
                onError={(e) => {
                  (e.target as HTMLImageElement).style.display = "none";
                }}
              />
            ) : (
              <span className="text-xs font-medium text-text-muted uppercase">
                {domain?.charAt(0)}
              </span>
            )}
          </div>

          <div className="min-w-0 flex-1">
            {/* Title */}
            <h2 className="font-medium text-text-primary leading-snug group-hover:text-accent transition-colors line-clamp-2">
              {item.title || item.url}
            </h2>

            {/* Domain & meta */}
            <div className="mt-1 flex items-center gap-2 text-xs text-text-muted">
              <span>{domain}</span>
              <span className="opacity-30">·</span>
              <span>{timeAgo}</span>
            </div>

            {/* Description */}
            {item.description && (
              <p className="mt-2 text-sm text-text-secondary line-clamp-2">
                {item.description}
              </p>
            )}

            {/* Tags */}
            {item.tags.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {item.tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full bg-accent/10 px-2 py-0.5 text-xs text-accent"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </article>
    </div>
  );
}

function formatTimeAgo(date: Date): string {
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return "just now";
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays < 7) return `${diffDays}d ago`;
  if (diffDays < 30) return `${Math.floor(diffDays / 7)}w ago`;
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}
