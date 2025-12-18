interface EmptyStateProps {
	isSearch: boolean;
	query: string;
}

export function EmptyState({ isSearch, query }: EmptyStateProps) {
	if (isSearch) {
		return (
			<div className="flex flex-col items-center justify-center py-20 text-center">
				<div className="mb-4 rounded-full bg-bg-secondary p-4">
					<svg
						width="32"
						height="32"
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						strokeWidth="1.5"
						className="text-text-muted"
					>
						<circle cx="11" cy="11" r="8" />
						<path d="m21 21-4.3-4.3" />
						<path d="M8 11h6" />
					</svg>
				</div>
				<h3 className="text-lg font-medium text-text-primary">No results found</h3>
				<p className="mt-1 max-w-sm text-sm text-text-muted">
					No bookmarks match "{query}". Try a different search or save some new
					links.
				</p>
			</div>
		);
	}

	return (
		<div className="flex flex-col items-center justify-center py-20 text-center">
			<div className="mb-4 rounded-full bg-bg-secondary p-4">
				<svg
					width="32"
					height="32"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					strokeWidth="1.5"
					className="text-accent"
				>
					<path d="M12 2a4 4 0 0 0-4 4v2a4 4 0 0 0 0 8v2a4 4 0 0 0 8 0v-2a4 4 0 0 0 0-8V6a4 4 0 0 0-4-4Z" />
					<path d="M8 10a2 2 0 1 1 0 4" />
					<path d="M16 10a2 2 0 1 0 0 4" />
				</svg>
			</div>
			<h3 className="text-lg font-medium text-text-primary">Your mind is empty</h3>
			<p className="mt-1 max-w-sm text-sm text-text-muted">
				Start saving bookmarks using the CLI to build your second brain.
			</p>
			<div className="mt-6 rounded-lg border border-border bg-bg-secondary px-4 py-3 text-left">
				<code className="text-xs text-text-secondary">
					<span className="text-accent">claude</span>{" "}
					<span className="text-text-muted">--system-prompt</span>{" "}
					"$(cat cli/system-prompt.md)"
					<br />
					<span className="text-text-muted pl-4">"Save https://example.com"</span>
				</code>
			</div>
		</div>
	);
}

