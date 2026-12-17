import { cn } from "@/lib/utils";

/** A soft pulsing block that holds a piece of content's place while it loads. */
export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={cn("animate-pulse rounded-xl bg-soil-800/[0.06]", className)}
    />
  );
}

/** Placeholder for a party card in a list. */
export function PartyCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-card bg-surface">
      <Skeleton className="h-36 rounded-none" />
      <div className="space-y-2 p-4">
        <Skeleton className="h-3 w-1/3" />
        <Skeleton className="h-5 w-3/4" />
        <Skeleton className="h-3 w-1/2" />
      </div>
    </div>
  );
}

/** Screen-reader text so a loading page isn't silent. */
export function LoadingLabel({ children = "Loading" }: { children?: string }) {
  return (
    <p role="status" className="sr-only">
      {children}…
    </p>
  );
}
