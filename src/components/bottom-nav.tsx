"use client";

import { Logo } from "@/components/brand";
import { cn } from "@/lib/utils";
import {
  Compass,
  MessageCircle,
  PlusCircle,
  UserRound,
  Users,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Suspense } from "react";
import {
  DiscoverSearchBar,
  DiscoverSearchCompact,
} from "@/components/discover-search";

const tabs = [
  { href: "/discover", label: "Discover", icon: Compass },
  { href: "/clans", label: "Clans", icon: Users },
  { href: "/create", label: "Host", icon: PlusCircle },
  { href: "/messages", label: "Messages", icon: MessageCircle },
  { href: "/profile", label: "Profile", icon: UserRound },
];

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(href + "/");
}

/**
 * A tab link that fetches its screen when a finger or pointer reaches it,
 * not as soon as it scrolls into view. Every tab is always in view, so the
 * default would render all five signed-in screens on every page load (each
 * one a full run of the layout: session check, profile, unread count) for
 * the one or none the person taps. On intent the fetch starts about a
 * hundred milliseconds before the tap and the navigation reuses it.
 */
function TabLink({
  href,
  ...props
}: Omit<React.ComponentProps<typeof Link>, "href" | "prefetch"> & { href: string }) {
  const router = useRouter();
  const warm = () => router.prefetch(href);
  return (
    <Link
      href={href}
      prefetch={false}
      onMouseEnter={warm}
      onTouchStart={warm}
      onFocus={warm}
      {...props}
    />
  );
}

/** Phones: tabs along the bottom, in thumb reach. Hidden from md up. */
export function BottomNav() {
  const pathname = usePathname();

  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-soil-800/5 bg-surface/90 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
      <div className="mx-auto flex max-w-xl items-stretch justify-around">
        {tabs.map(({ href, label, icon: Icon }) => {
          const active = isActive(pathname, href);
          return (
            <TabLink
              key={href}
              href={href}
              className={cn(
                "flex flex-1 flex-col items-center gap-1 py-2.5 text-[11px] font-semibold transition-colors",
                active ? "text-spud-500" : "text-soil-800/70 hover:text-soil-800"
              )}
            >
              <Icon
                className={cn("size-6", href === "/create" && "size-7")}
                strokeWidth={active ? 2.4 : 2}
              />
              {label}
            </TabLink>
          );
        })}
      </div>
    </nav>
  );
}

/**
 * Tablets and up: the same tabs in a top bar, with the bell. On Discover the
 * search and filters sit in this bar too, so the page has a single header.
 */
export function TopNav({ bell }: { bell?: React.ReactNode }) {
  const pathname = usePathname();

  return (
    <nav className="fixed inset-x-0 top-0 z-40 hidden h-(--top-nav-h) border-b border-soil-800/5 bg-surface/90 backdrop-blur md:block">
      <div className="flex h-full items-center gap-6 px-4 lg:px-6">
        <TabLink href="/discover" aria-label="Spuds home">
          <Logo />
        </TabLink>
        {pathname === "/discover" && (
          <Suspense>
            {/* Tablets get the phone's single Filters button; the two
                dropdowns need a laptop-width bar to fit beside the tabs. */}
            <div className="hidden min-w-0 flex-1 lg:flex">
              <DiscoverSearchBar />
            </div>
            <div className="min-w-0 max-w-sm flex-1 lg:hidden">
              <DiscoverSearchCompact />
            </div>
          </Suspense>
        )}
        <div className="ml-auto flex shrink-0 items-center gap-1">
          {tabs.map(({ href, label, icon: Icon }) => {
            const active = isActive(pathname, href);
            return (
              <TabLink
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                aria-label={label}
                title={label}
                className={cn(
                  "flex items-center gap-2 rounded-full px-3 py-2 text-sm font-semibold transition-colors xl:px-4",
                  active
                    ? "bg-spud-400/10 text-spud-500"
                    : "text-soil-800/70 hover:bg-soil-800/5 hover:text-soil-800"
                )}
              >
                <Icon className="size-5" strokeWidth={active ? 2.4 : 2} />
                {/* Labels when there's room; icons alone below xl. */}
                <span className="hidden xl:inline">{label}</span>
              </TabLink>
            );
          })}
        </div>
        {bell}
      </div>
    </nav>
  );
}
