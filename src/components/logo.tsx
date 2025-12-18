export function Logo() {
  return (
    <div className="flex items-center gap-2">
      <div className="relative h-8 w-8">
        {/* Brain-like icon using CSS */}
        <div className="absolute inset-0 rounded-lg bg-gradient-to-br from-accent to-accent-muted opacity-20" />
        <div className="absolute inset-0 flex items-center justify-center">
          <svg
            className="text-accent"
            xmlns="http://www.w3.org/2000/svg"
            width="24"
            height="24"
            fill="none"
            viewBox="0 0 24 24"
          >
            <path
              stroke="currentColor"
              strokeWidth="1.5"
              d="M11.538 8.322a.493.493 0 0 1 .924 0l.712 1.922c.1.27.312.483.582.582l1.922.712a.493.493 0 0 1 0 .924l-1.922.712a.986.986 0 0 0-.582.582l-.712 1.922a.493.493 0 0 1-.924 0l-.712-1.922a.986.986 0 0 0-.582-.582l-1.922-.712a.493.493 0 0 1 0-.924l1.922-.712c.27-.1.483-.312.582-.582l.712-1.922Z"
            />
            <path
              stroke="currentColor"
              strokeLinecap="round"
              strokeWidth="1.5"
              d="M22 12c0 5.523-4.477 10-10 10m10-10c0-5.523-4.477-10-10-10m10 10h-2.5M12 22C6.477 22 2 17.523 2 12m10 10c-1.79 0-3.327-2.468-4-6m4 6c1.79 0 3.327-2.468 4-6M2 12C2 6.477 6.477 2 12 2M2 12h2.5M12 2c-1.79 0-3.327 2.468-4 6m4-6c1.79 0 3.327 2.468 4 6"
              opacity=".4"
            />
          </svg>
        </div>
      </div>
      <span className="font-semibold tracking-tight">
        <span className="text-text-primary">my</span>
        <span className="text-accent">mind</span>
      </span>
    </div>
  );
}
