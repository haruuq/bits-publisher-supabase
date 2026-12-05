import type { ReactNode } from "react";

export function Loading({ label = "Loading…", rows = 0 }: { label?: string; rows?: number }) {
  if (rows > 0) {
    return (
      <div role="status" aria-live="polite" className="s-skeleton-grid">
        <span className="s-visually-hidden">{label}</span>
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="s-skeleton" style={{ height: 320 }} />
        ))}
      </div>
    );
  }
  return (
    <div className="s-state" role="status" aria-live="polite">
      <div className="s-spinner" aria-hidden="true" />
      <p>{label}</p>
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="s-state s-state--error" role="alert">
      <h3>Something went wrong</h3>
      <p>{message}</p>
      {onRetry && (
        <button type="button" className="s-btn s-btn--ghost" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="s-state">
      <h3>{title}</h3>
      {children && <div>{children}</div>}
    </div>
  );
}
