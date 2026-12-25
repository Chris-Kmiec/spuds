import { cn } from "@/lib/utils";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";

/**
 * The one way back on secondary screens: a round icon button. `overlay`
 * is for sitting on a photo (party and clan covers).
 */
export function BackLink({
  href,
  label = "Back",
  overlay = false,
  className,
}: {
  href: string;
  /** Where it goes, for screen readers: "Back to host dashboard". */
  label?: string;
  overlay?: boolean;
  className?: string;
}) {
  return (
    <Link
      href={href}
      aria-label={label}
      className={cn(
        "flex size-10 shrink-0 items-center justify-center rounded-full bg-surface shadow-sm shadow-soil-800/5 transition-colors hover:bg-cream-100",
        overlay && "bg-surface/90 shadow backdrop-blur",
        className
      )}
    >
      <ArrowLeft className="size-5" />
    </Link>
  );
}
