import { BackLink } from "@/components/ui/back-link";
import { cn } from "@/lib/utils";
import type { ReactNode } from "react";

/**
 * The title row of a screen. Tab screens (Discover, Clans, Messages,
 * Profile) use the large title; a screen reached from one of them has a
 * back link and a smaller title, so the two levels read differently.
 * `meta` is one line under the title that the task needs (a date, a party
 * name), never a slogan. `action` sits at the right.
 */
export function PageHeader({
  title,
  as: Heading = "h1",
  back,
  meta,
  action,
  className,
}: {
  title: ReactNode;
  /** "h2" when something else on screen is the page's title. */
  as?: "h1" | "h2";
  back?: { href: string; label: string };
  meta?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <header className={cn("flex items-start gap-3 pt-2", className)}>
      {back && <BackLink href={back.href} label={back.label} />}
      {/* Centred against the back link on one line; a long title grows down. */}
      <div className="flex min-h-10 min-w-0 flex-1 flex-col justify-center">
        <Heading
          className={cn(
            "font-display font-extrabold tracking-tight",
            back ? "text-2xl" : "text-3xl"
          )}
        >
          {title}
        </Heading>
        {meta && <p className="truncate text-sm text-soil-800/70">{meta}</p>}
      </div>
      {action && <div className="shrink-0 self-start pt-0.5">{action}</div>}
    </header>
  );
}
