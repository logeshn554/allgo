'use client';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-10 text-foreground">
        <div className="flex w-full max-w-[420px] flex-col items-center gap-6">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent text-xs font-bold text-accent-foreground">
              AG
            </span>
            <span className="text-lg font-semibold tracking-tight">AllGo</span>
          </div>
          <div className="w-full rounded-2xl border border-border bg-surface p-6 shadow-surface">
            <span className="inline-flex rounded-full bg-danger/10 px-2.5 py-0.5 text-xs font-medium text-danger">
              Critical Application Error
            </span>
            <h1 className="mt-3 text-xl font-semibold tracking-tight">Something went wrong</h1>
            <p className="mt-1.5 text-sm leading-relaxed text-muted">
              {error.digest ? `Reference: ${error.digest}` : 'An unexpected error occurred.'}
            </p>
            <button
              type="button"
              onClick={reset}
              className="mt-5 w-full cursor-pointer rounded-xl bg-accent px-4 py-2.5 text-sm font-medium text-accent-foreground"
            >
              Reload Application
            </button>
          </div>
        </div>
      </body>
    </html>
  );
}
