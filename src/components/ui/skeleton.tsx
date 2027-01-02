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

/** Placeholder for a party card in a list. Row for row the size of
 *  `EventCard`, so the list doesn't move when the parties arrive. */
export function PartyCardSkeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "overflow-hidden rounded-card border border-soil-800/5 bg-surface",
        className
      )}
    >
      <Skeleton className="h-36 rounded-none" />
      <div className="flex flex-col gap-2.5 p-4">
        <div className="h-11">
          <Skeleton className="h-5 w-3/4" />
        </div>
        <Skeleton className="h-6 w-2/5 rounded-full" />
        <div className="h-[4.25rem] space-y-1">
          <Skeleton className="h-5 w-1/2" />
          <Skeleton className="h-5 w-2/3" />
        </div>
        <div className="flex items-center gap-2 border-t border-soil-800/5 pt-2.5">
          <Skeleton className="size-8 rounded-full" />
          <Skeleton className="h-4 w-24" />
        </div>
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
