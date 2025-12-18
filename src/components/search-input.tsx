"use client";

import { useRef, useEffect } from "react";

interface SearchInputProps {
  value: string;
  onChange: (value: string) => void;
  onClear: () => void;
  loading?: boolean;
}

export function SearchInput({
  value,
  onChange,
  onClear,
  loading,
}: SearchInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  // Focus on "/" and handle ESC
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "/" && document.activeElement?.tagName !== "INPUT") {
        e.preventDefault();
        inputRef.current?.focus();
      }
      if (e.key === "Escape" && document.activeElement === inputRef.current) {
        onClear();
        inputRef.current?.blur();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClear]);

  return (
    <div className="group relative">
      {/* Search icon */}
      <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3">
        {loading ? (
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-accent border-t-transparent" />
        ) : (
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            className="text-text-muted transition-colors group-focus-within:text-accent"
          >
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.3-4.3" />
          </svg>
        )}
      </div>

      <input
        ref={inputRef}
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Search your mind..."
        className="w-full rounded-lg border border-border bg-bg-secondary py-2.5 pl-10 pr-20 text-sm text-text-primary placeholder:text-text-muted transition-all focus:border-accent focus:bg-bg-tertiary focus:outline-none"
      />

      {/* Keyboard shortcut hint */}
      <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3">
        {value ? (
          <button
            type="button"
            onClick={onClear}
            className="pointer-events-auto rounded px-1.5 py-0.5 text-xs text-text-muted hover:bg-bg-tertiary hover:text-text-secondary"
          >
            clear
          </button>
        ) : (
          <kbd className="rounded border border-border bg-bg-tertiary px-1.5 py-0.5 text-xs text-text-muted">
            /
          </kbd>
        )}
      </div>
    </div>
  );
}
