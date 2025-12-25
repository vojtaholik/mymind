"use client";

import { useState, useCallback, useEffect } from "react";

interface TagSuggestion {
  itemId: string;
  title: string | null;
  url: string;
  type: string;
  thumbnail: string | null;
  currentTags: string[];
  suggestedTags: string[];
  reasoning: string;
  hasChanges: boolean;
}

interface TagPolisherModalProps {
  isOpen: boolean;
  onClose: () => void;
  onComplete: () => void;
}

type AnalysisState = "idle" | "analyzing" | "reviewing" | "applying" | "done";

// Convert local file path to API route
function getImageUrl(localPath: string | undefined | null): string | null {
  if (!localPath) return null;
  const match = localPath.match(/\/data\/(.+)$/);
  if (match) {
    return `/api/images/${match[1]}`;
  }
  return null;
}

export function TagPolisherModal({
  isOpen,
  onClose,
  onComplete,
}: TagPolisherModalProps) {
  const [state, setState] = useState<AnalysisState>("idle");
  const [progress, setProgress] = useState({ current: 0, total: 0 });
  const [suggestions, setSuggestions] = useState<TagSuggestion[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [applyingProgress, setApplyingProgress] = useState({
    current: 0,
    total: 0,
  });
  const [error, setError] = useState<string | null>(null);

  // Reset state when modal opens
  useEffect(() => {
    if (isOpen) {
      setState("idle");
      setProgress({ current: 0, total: 0 });
      setSuggestions([]);
      setSelectedIds(new Set());
      setApplyingProgress({ current: 0, total: 0 });
      setError(null);
    }
  }, [isOpen]);

  // Start analysis
  const startAnalysis = useCallback(async () => {
    setState("analyzing");
    setError(null);
    setSuggestions([]);

    try {
      const response = await fetch("/api/items/analyze-tags", {
        method: "POST",
      });

      if (!response.ok) {
        throw new Error(`HTTP error: ${response.status}`);
      }

      const reader = response.body?.getReader();
      if (!reader) throw new Error("No response body");

      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (line.startsWith("data: ")) {
            const data = JSON.parse(line.slice(6));

            if (data.type === "progress") {
              setProgress({ current: data.current, total: data.total });
            } else if (data.type === "suggestion") {
              setSuggestions((prev) => [...prev, data.suggestion]);
              // Auto-select all suggestions
              setSelectedIds((prev) => new Set([...prev, data.suggestion.itemId]));
            } else if (data.type === "error") {
              setError(data.error);
              setState("idle");
              return;
            } else if (data.type === "done") {
              setState("reviewing");
            }
          }
        }
      }

      // Handle any remaining buffer
      if (buffer.startsWith("data: ")) {
        const data = JSON.parse(buffer.slice(6));
        if (data.type === "done") {
          setState("reviewing");
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Analysis failed");
      setState("idle");
    }
  }, []);

  // Toggle selection
  const toggleSelection = useCallback((itemId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(itemId)) {
        next.delete(itemId);
      } else {
        next.add(itemId);
      }
      return next;
    });
  }, []);

  // Select/deselect all
  const toggleAll = useCallback(() => {
    if (selectedIds.size === suggestions.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(suggestions.map((s) => s.itemId)));
    }
  }, [selectedIds.size, suggestions]);

  // Apply selected changes
  const applyChanges = useCallback(async () => {
    const toApply = suggestions.filter((s) => selectedIds.has(s.itemId));
    if (toApply.length === 0) return;

    setState("applying");
    setApplyingProgress({ current: 0, total: toApply.length });

    let successCount = 0;

    for (let i = 0; i < toApply.length; i++) {
      const suggestion = toApply[i];
      setApplyingProgress({ current: i + 1, total: toApply.length });

      try {
        const res = await fetch(`/api/items/${suggestion.itemId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ tags: suggestion.suggestedTags }),
        });

        if (res.ok) {
          successCount++;
        }
      } catch {
        // Continue with next item
      }
    }

    setState("done");

    // Wait a moment then close and refresh
    setTimeout(() => {
      onComplete();
      onClose();
    }, 1500);
  }, [suggestions, selectedIds, onComplete, onClose]);

  // Handle ESC key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen && state !== "applying") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose, state]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
        onClick={state !== "applying" ? onClose : undefined}
      />

      {/* Modal */}
      <div className="relative w-full max-w-3xl max-h-[85vh] mx-4 bg-bg-secondary border border-border rounded-xl shadow-2xl flex flex-col animate-fade-in">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent/10">
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                className="text-accent"
              >
                <path d="M12 3l1.912 5.813a2 2 0 001.272 1.272L21 12l-5.816 1.915a2 2 0 00-1.272 1.272L12 21l-1.912-5.813a2 2 0 00-1.272-1.272L3 12l5.816-1.915a2 2 0 001.272-1.272L12 3z" />
              </svg>
            </div>
            <div>
              <h2 className="text-lg font-medium text-text-primary">
                Tag Polisher
              </h2>
              <p className="text-xs text-text-muted">
                AI-powered tag cleanup and optimization
              </p>
            </div>
          </div>
          {state !== "applying" && (
            <button
              onClick={onClose}
              className="p-2 text-text-muted hover:text-text-primary transition-colors rounded-lg hover:bg-bg-tertiary"
              title="Close (ESC)"
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          )}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6">
          {state === "idle" && (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-accent/10 mb-4">
                <svg
                  width="32"
                  height="32"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  className="text-accent"
                >
                  <path d="M12 3l1.912 5.813a2 2 0 001.272 1.272L21 12l-5.816 1.915a2 2 0 00-1.272 1.272L12 21l-1.912-5.813a2 2 0 00-1.272-1.272L3 12l5.816-1.915a2 2 0 001.272-1.272L12 3z" />
                </svg>
              </div>
              <h3 className="text-lg font-medium text-text-primary mb-2">
                Ready to polish your tags
              </h3>
              <p className="text-sm text-text-muted max-w-md mb-6">
                AI will analyze each item in your library and suggest
                improvements to make your tags more consistent and searchable.
              </p>
              {error && (
                <div className="mb-4 px-4 py-2 bg-red-500/10 border border-red-500/20 rounded-lg text-sm text-red-400">
                  {error}
                </div>
              )}
              <button
                onClick={startAnalysis}
                className="flex items-center gap-2 px-6 py-3 bg-accent text-bg-primary font-medium rounded-lg hover:bg-accent-muted transition-colors"
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <path d="M12 3l1.912 5.813a2 2 0 001.272 1.272L21 12l-5.816 1.915a2 2 0 00-1.272 1.272L12 21l-1.912-5.813a2 2 0 00-1.272-1.272L3 12l5.816-1.915a2 2 0 001.272-1.272L12 3z" />
                </svg>
                Start Analysis
              </button>
            </div>
          )}

          {state === "analyzing" && (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <div className="relative mb-6">
                <div className="h-16 w-16 rounded-full border-4 border-bg-tertiary" />
                <div
                  className="absolute inset-0 h-16 w-16 rounded-full border-4 border-accent border-t-transparent animate-spin"
                  style={{ animationDuration: "1s" }}
                />
              </div>
              <h3 className="text-lg font-medium text-text-primary mb-2">
                Analyzing your library...
              </h3>
              <p className="text-sm text-text-muted mb-4">
                {progress.current} of {progress.total} items analyzed
              </p>
              {/* Progress bar */}
              <div className="w-64 h-2 bg-bg-tertiary rounded-full overflow-hidden">
                <div
                  className="h-full bg-accent transition-all duration-300"
                  style={{
                    width: `${
                      progress.total > 0
                        ? (progress.current / progress.total) * 100
                        : 0
                    }%`,
                  }}
                />
              </div>
              {suggestions.length > 0 && (
                <p className="text-xs text-accent mt-4">
                  Found {suggestions.length} item(s) with suggested changes
                </p>
              )}
            </div>
          )}

          {state === "reviewing" && (
            <>
              {suggestions.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-center">
                  <div className="flex h-16 w-16 items-center justify-center rounded-full bg-green-500/10 mb-4">
                    <svg
                      width="32"
                      height="32"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      className="text-green-400"
                    >
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  </div>
                  <h3 className="text-lg font-medium text-text-primary mb-2">
                    All tags look great!
                  </h3>
                  <p className="text-sm text-text-muted">
                    No improvements needed for your current items.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Summary bar */}
                  <div className="flex items-center justify-between p-3 bg-bg-tertiary rounded-lg">
                    <div className="flex items-center gap-3">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={selectedIds.size === suggestions.length}
                          onChange={toggleAll}
                          className="w-4 h-4 rounded border-border bg-bg-secondary text-accent focus:ring-accent focus:ring-offset-0"
                        />
                        <span className="text-sm text-text-secondary">
                          {selectedIds.size === suggestions.length
                            ? "Deselect all"
                            : "Select all"}
                        </span>
                      </label>
                    </div>
                    <span className="text-sm text-text-muted">
                      {selectedIds.size} of {suggestions.length} selected
                    </span>
                  </div>

                  {/* Suggestions list */}
                  <div className="space-y-3">
                    {suggestions.map((suggestion) => (
                      <SuggestionCard
                        key={suggestion.itemId}
                        suggestion={suggestion}
                        isSelected={selectedIds.has(suggestion.itemId)}
                        onToggle={() => toggleSelection(suggestion.itemId)}
                      />
                    ))}
                  </div>
                </div>
              )}
            </>
          )}

          {state === "applying" && (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <div className="relative mb-6">
                <div className="h-16 w-16 rounded-full border-4 border-bg-tertiary" />
                <div
                  className="absolute inset-0 h-16 w-16 rounded-full border-4 border-accent border-t-transparent animate-spin"
                  style={{ animationDuration: "0.8s" }}
                />
              </div>
              <h3 className="text-lg font-medium text-text-primary mb-2">
                Applying changes...
              </h3>
              <p className="text-sm text-text-muted">
                {applyingProgress.current} of {applyingProgress.total} items
                updated
              </p>
            </div>
          )}

          {state === "done" && (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-green-500/10 mb-4">
                <svg
                  width="32"
                  height="32"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  className="text-green-400"
                >
                  <polyline points="20 6 9 17 4 12" />
                </svg>
              </div>
              <h3 className="text-lg font-medium text-text-primary mb-2">
                Tags polished!
              </h3>
              <p className="text-sm text-text-muted">
                Your library has been updated successfully.
              </p>
            </div>
          )}
        </div>

        {/* Footer */}
        {state === "reviewing" && suggestions.length > 0 && (
          <div className="flex items-center justify-between px-6 py-4 border-t border-border">
            <button
              onClick={onClose}
              className="px-4 py-2 text-sm text-text-muted hover:text-text-primary transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={applyChanges}
              disabled={selectedIds.size === 0}
              className="flex items-center gap-2 px-6 py-2 bg-accent text-bg-primary font-medium rounded-lg hover:bg-accent-muted transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <polyline points="20 6 9 17 4 12" />
              </svg>
              Apply {selectedIds.size} Change{selectedIds.size !== 1 ? "s" : ""}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

// Suggestion card component
function SuggestionCard({
  suggestion,
  isSelected,
  onToggle,
}: {
  suggestion: TagSuggestion;
  isSelected: boolean;
  onToggle: () => void;
}) {
  const thumbnailUrl = getImageUrl(suggestion.thumbnail);

  // Compute tag diff
  const currentSet = new Set(suggestion.currentTags);
  const suggestedSet = new Set(suggestion.suggestedTags);
  const added = suggestion.suggestedTags.filter((t) => !currentSet.has(t));
  const removed = suggestion.currentTags.filter((t) => !suggestedSet.has(t));
  const unchanged = suggestion.suggestedTags.filter((t) => currentSet.has(t));

  return (
    <div
      className={`p-4 rounded-lg border transition-colors cursor-pointer ${
        isSelected
          ? "border-accent/50 bg-accent/5"
          : "border-border bg-bg-tertiary hover:border-border-active"
      }`}
      onClick={onToggle}
    >
      <div className="flex items-start gap-4">
        {/* Checkbox */}
        <div className="pt-1">
          <input
            type="checkbox"
            checked={isSelected}
            onChange={onToggle}
            onClick={(e) => e.stopPropagation()}
            className="w-4 h-4 rounded border-border bg-bg-secondary text-accent focus:ring-accent focus:ring-offset-0"
          />
        </div>

        {/* Thumbnail */}
        {thumbnailUrl && (
          <div className="shrink-0 w-16 h-12 rounded-md overflow-hidden bg-bg-secondary">
            <img
              src={thumbnailUrl}
              alt=""
              className="w-full h-full object-cover"
            />
          </div>
        )}

        {/* Content */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <span className="text-xs px-1.5 py-0.5 rounded bg-bg-secondary text-text-muted">
              {suggestion.type}
            </span>
            <h4 className="text-sm font-medium text-text-primary truncate">
              {suggestion.title || "Untitled"}
            </h4>
          </div>

          {/* Tag changes */}
          <div className="flex flex-wrap gap-1.5 mt-2">
            {removed.map((tag) => (
              <span
                key={`remove-${tag}`}
                className="px-2 py-0.5 text-xs rounded-full bg-red-500/10 text-red-400 line-through"
              >
                {tag}
              </span>
            ))}
            {unchanged.map((tag) => (
              <span
                key={`keep-${tag}`}
                className="px-2 py-0.5 text-xs rounded-full bg-bg-secondary text-text-muted"
              >
                {tag}
              </span>
            ))}
            {added.map((tag) => (
              <span
                key={`add-${tag}`}
                className="px-2 py-0.5 text-xs rounded-full bg-green-500/10 text-green-400"
              >
                + {tag}
              </span>
            ))}
          </div>

          {/* Reasoning */}
          <p className="text-xs text-text-muted mt-2 italic">
            {suggestion.reasoning}
          </p>
        </div>
      </div>
    </div>
  );
}
