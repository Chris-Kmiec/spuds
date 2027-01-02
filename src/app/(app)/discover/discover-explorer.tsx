"use client";

import dynamic from "next/dynamic";
import { PartyCover } from "@/components/party-cover";
import { EventCard, type EventCardData } from "@/components/event-card";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { EVENT_TYPE_LABELS } from "@/lib/constants";
import {
  partiesInView,
  settleSnap,
  snapHeights,
  tapSnap,
  type Bounds,
  type Snap,
} from "@/lib/discover-sheet";
import {
  fullness,
  isLive,
  mapPill,
  nearbySummary,
  pulsingIds,
  yourGame,
} from "@/lib/map-pins";
import { cn, formatEventDate, formatEventTime, roughCoordinate } from "@/lib/utils";
import { CalendarDays, Heart, MapPin, Plus, Users, X } from "lucide-react";
import Link from "next/link";
import { saveMyLocation } from "./actions";
import { AreaPicker } from "@/components/area-picker";
import type { PartiesMap as PartiesMapComponent } from "@/components/parties-map";
import type { PickedArea } from "@/lib/place-search";
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

type MapProps = React.ComponentProps<typeof PartiesMapComponent>;

// If the map's code never arrives (the connection dropped while it was
// downloading), the map stays blank and the list simply shows every party,
// rather than the whole screen failing.
function MapUnavailable({ className }: MapProps) {
  return <div className={cn("bg-cream-100", className)} />;
}

// The map library is by far the heaviest thing on this screen (about 500 KB).
// Loading it separately lets the list and search appear and respond first;
// the map fills in behind them a moment later.
const PartiesMap = dynamic<MapProps>(
  () =>
    import("@/components/parties-map")
      .then((m) => m.PartiesMap)
      .catch(() => MapUnavailable),
  { ssr: false, loading: () => <div className="size-full bg-cream-100" /> },
);

const DESKTOP = "(min-width: 768px)";

function useIsDesktop() {
  return useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia(DESKTOP);
      mq.addEventListener("change", cb);
      return () => mq.removeEventListener("change", cb);
    },
    () => window.matchMedia(DESKTOP).matches,
    () => false,
  );
}

type Viewer = { latitude: number | null; longitude: number | null } | null;

/**
 * Discover, map-first: the map fills the screen, a search band sits on top,
 * and the party list lives in a bottom sheet you drag between peek (map),
 * half, and full (list). The list follows the map: pan or zoom and it shows
 * what's in view. On wide screens the sheet becomes a side panel.
 */
export function DiscoverExplorer({
  parties,
  forYouIds,
  favoriteGames,
  viewer: savedViewer,
  center: savedCenter,
  areaLabel,
  token,
  filtering,
  initialSnap,
  topBar,
  footnote,
}: {
  parties: EventCardData[];
  forYouIds: string[];
  /** the viewer's own games, for the "your game" marker */
  favoriteGames: string[];
  viewer: Viewer;
  center: { lat: number; lng: number };
  /** the place name on their profile, e.g. "Corktown, Detroit" */
  areaLabel: string | null;
  token: string | null;
  filtering: boolean;
  initialSnap: Snap;
  topBar: React.ReactNode;
  footnote?: React.ReactNode;
}) {
  const isDesktop = useIsDesktop();

  // No saved location yet: ask the browser once, open the map there, and
  // remember it (roughly) for next time. If they say no, the launch-city
  // fallback stays.
  const hasSaved =
    savedViewer?.latitude != null && savedViewer?.longitude != null;
  const [geo, setGeo] = useState<{ latitude: number; longitude: number } | null>(null);
  useEffect(() => {
    if (hasSaved || !("geolocation" in navigator)) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const latitude = roughCoordinate(pos.coords.latitude);
        const longitude = roughCoordinate(pos.coords.longitude);
        setGeo({ latitude, longitude });
        void saveMyLocation(latitude, longitude);
      },
      () => {},
      { timeout: 10_000, maximumAge: 10 * 60_000 },
    );
  }, [hasSaved]);
  // An area chosen from "Change" wins over both, for this visit and (saved)
  // the next.
  const [picked, setPicked] = useState<PickedArea | null>(null);
  const here: { latitude: number; longitude: number } | null =
    picked ?? (hasSaved ? null : geo);
  const viewer: Viewer = here
    ? { latitude: here.latitude, longitude: here.longitude }
    : savedViewer;
  const center = useMemo(
    () => (here ? { lat: here.latitude, lng: here.longitude } : savedCenter),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [here?.latitude, here?.longitude, savedCenter],
  );
  const shownArea =
    picked?.label ??
    (hasSaved ? areaLabel || "Near you" : geo ? "Near you" : "Detroit, MI");

  function pickArea(area: PickedArea) {
    setPicked(area);
    void saveMyLocation(area.latitude, area.longitude, area.label);
  }

  const useMyLocation =
    typeof navigator !== "undefined" && "geolocation" in navigator
      ? () =>
          new Promise<boolean>((resolve) => {
            navigator.geolocation.getCurrentPosition(
              (pos) => {
                const latitude = roughCoordinate(pos.coords.latitude);
                const longitude = roughCoordinate(pos.coords.longitude);
                setPicked({ label: "Near you", latitude, longitude });
                void saveMyLocation(latitude, longitude);
                resolve(true);
              },
              () => resolve(false),
              { timeout: 10_000 },
            );
          })
      : null;
  const areaPicker = (
    <AreaPicker label={shownArea} onPick={pickArea} onUseMyLocation={useMyLocation} />
  );

  const areaRef = useRef<HTMLDivElement>(null);
  const topRef = useRef<HTMLDivElement>(null);
  const [areaHeight, setAreaHeight] = useState(0);
  const [topHeight, setTopHeight] = useState(0);

  useLayoutEffect(() => {
    const area = areaRef.current;
    if (!area) return;
    // Wide screens have no search band: search lives in the top nav.
    const top = topRef.current;
    const measure = () => {
      setAreaHeight(area.clientHeight);
      setTopHeight(top?.offsetHeight ?? 0);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(area);
    if (top) ro.observe(top);
    return () => ro.disconnect();
  }, [isDesktop]);

  const heights = useMemo(
    () => snapHeights(areaHeight, topHeight),
    [areaHeight, topHeight],
  );
  const [snap, setSnap] = useState<Snap>(initialSnap);
  const [dragHeight, setDragHeight] = useState<number | null>(null);
  const measured = areaHeight > 0;
  const sheetHeight = dragHeight ?? heights[snap];

  const [selectedId, setSelectedId] = useState<string | null>(null);
  // Desktop: hovering a card lights up its pin, and the other way round.
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [bounds, setBounds] = useState<Bounds | null>(null);
  // bumped by "Show all parties" to make the map zoom out to every pin
  const [showAll, setShowAll] = useState(0);

  // Time-based pin states use the clock, so work them out after mount
  // (server and browser clocks differ) and refresh every minute.
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);
  // Bucket to 5 minutes so the map isn't rebuilt every tick.
  const pinClock = now === null ? null : Math.floor(now / 300_000) * 300_000;
  const home = useMemo(
    () =>
      viewer?.latitude != null && viewer.longitude != null
        ? { lat: viewer.latitude, lng: viewer.longitude }
        : null,
    [viewer?.latitude, viewer?.longitude],
  );
  const origin = viewer?.latitude != null ? viewer : { latitude: center.lat, longitude: center.lng };

  const mapParties = useMemo(() => {
    const pulse = new Set(
      pinClock === null ? [] : pulsingIds(parties, origin, pinClock),
    );
    return parties.map((p) => ({
      id: p.id,
      title: p.title,
      latitude: p.latitude,
      longitude: p.longitude,
      event_type: p.event_type,
      going: p.going,
      fullness: fullness(p),
      label: pinClock === null ? null : mapPill(p, pinClock),
      live: pinClock !== null && isLive(p, pinClock),
      pulse: pulse.has(p.id),
      yourGame: yourGame(p.games, favoriteGames),
    }));
    // origin changes only when the viewer's location arrives
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [parties, pinClock, origin.latitude, origin.longitude, favoriteGames]);
  const summary = useMemo(
    () => (pinClock === null ? null : nearbySummary(parties, origin, pinClock)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [parties, pinClock, origin.latitude, origin.longitude],
  );
  const visible = useMemo(() => partiesInView(parties, bounds), [parties, bounds]);
  const forYou = useMemo(() => {
    const ids = new Set(forYouIds);
    return visible.filter((p) => ids.has(p.id));
  }, [visible, forYouIds]);
  const selected = parties.find((p) => p.id === selectedId) ?? null;

  // Filters can drop the selected party.
  useEffect(() => {
    if (selectedId && !parties.some((p) => p.id === selectedId))
      setSelectedId(null);
  }, [parties, selectedId]);

  function onSelect(id: string | null) {
    setSelectedId(id);
    if (id) setSnap("peek"); // get the list out of the way, like Zillow
  }

  // ---- dragging the sheet by its handle ----
  const drag = useRef<{
    startY: number;
    startHeight: number;
    lastY: number;
    lastT: number;
    velocity: number;
    moved: boolean;
  } | null>(null);

  function onPointerDown(e: React.PointerEvent) {
    if (isDesktop) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = {
      startY: e.clientY,
      startHeight: heights[snap],
      lastY: e.clientY,
      lastT: e.timeStamp,
      velocity: 0,
      moved: false,
    };
  }

  function onPointerMove(e: React.PointerEvent) {
    const d = drag.current;
    if (!d) return;
    const dy = d.startY - e.clientY;
    if (Math.abs(dy) > 4) d.moved = true;
    const dt = Math.max(1, e.timeStamp - d.lastT);
    d.velocity = (d.lastY - e.clientY) / dt;
    d.lastY = e.clientY;
    d.lastT = e.timeStamp;
    if (d.moved)
      setDragHeight(
        Math.min(heights.full, Math.max(heights.peek, d.startHeight + dy)),
      );
  }

  function onPointerUp() {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    const next = d.moved
      ? settleSnap(dragHeight ?? d.startHeight, d.velocity, heights)
      : tapSnap(snap);
    setDragHeight(null);
    setSnap(next);
    if (next !== "peek") setSelectedId(null);
  }

  function onHandleKey(e: React.KeyboardEvent) {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      setSnap(tapSnap(snap));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSnap(snap === "peek" ? "half" : "full");
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setSnap(snap === "full" ? "half" : "peek");
    }
  }

  const count = visible.length;
  const where = bounds ? "in this area" : filtering ? "found" : "coming up";
  // Nothing anywhere: zooming out or changing filters can't help.
  const nothingOn = parties.length === 0 && !filtering;
  const title = `${count} ${count === 1 ? "party" : "parties"} ${where}`;

  const card = (e: EventCardData, layout: "list" | "rail" = "list") =>
    isDesktop ? (
      <div
        key={e.id}
        onMouseEnter={() => setHoveredId(e.id)}
        onMouseLeave={() => setHoveredId(null)}
        className={cn(
          "rounded-card transition-shadow",
          hoveredId === e.id && "ring-2 ring-spud-400",
        )}
      >
        <EventCard event={e} viewer={viewer} layout={layout} />
      </div>
    ) : (
      <EventCard key={e.id} event={e} viewer={viewer} layout={layout} />
    );
  // Phones stack cards; the wide panel lays them out two-up when there's room.
  const grid = isDesktop ? "grid gap-4 @[36rem]:grid-cols-2" : "space-y-4";

  const list = (
    <div className="space-y-5 px-4 pb-6 lg:px-6">
      {forYou.length > 0 && !filtering && (
        <section>
          <h2 className="mb-3 font-display text-lg font-extrabold">For you</h2>
          {isDesktop ? (
            <div className={grid}>{forYou.slice(0, 4).map((e) => card(e))}</div>
          ) : (
            <div className="scroll-rail -mx-4 flex gap-3 overflow-x-auto px-4 pb-2">
              {forYou.map((e) => card(e, "rail"))}
            </div>
          )}
        </section>
      )}

      {count === 0 && bounds && !filtering && parties.length > 0 ? (
        // The map shows an area with nothing on: invite them to start it.
        <EmptyState
          title="No parties around here yet"
          action={
            <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
              <Link href="/create">
                <Button className="w-full sm:w-auto">
                  <Plus className="size-4" /> Host a party
                </Button>
              </Link>
              <Button
                variant="ghost"
                onClick={(e) => {
                  // back to the top of the list, which the button sits below
                  e.currentTarget.closest(".overflow-y-auto")?.scrollTo({ top: 0 });
                  setShowAll((n) => n + 1);
                }}
              >
                Show all parties
              </Button>
            </div>
          }
        >
          Be the first to host one.
        </EmptyState>
      ) : count === 0 ? (
        <EmptyState
          title={
            nothingOn
              ? "No parties coming up"
              : bounds
                ? "No parties in this area yet"
                : "No parties match"
          }
          action={
            filtering && (
              <p className="text-xs text-soil-800/70">
                Searching for a city? Use{" "}
                <span className="font-semibold">Change</span> next to the
                location at the top.
              </p>
            )
          }
        >
          {nothingOn
            ? "Be the first to "
            : bounds
              ? "Zoom out to see more, or "
              : "Try different filters, or "}
          <Link href="/create" className="font-semibold text-spud-500">
            {nothingOn ? "host one" : "host one yourself"}
          </Link>
          .
        </EmptyState>
      ) : (
        <section className="space-y-4">
          {forYou.length > 0 && !filtering && (
            <h2 className="font-display text-lg font-extrabold">All upcoming</h2>
          )}
          <div className={grid}>{visible.map((e) => card(e))}</div>
        </section>
      )}
      {footnote}
    </div>
  );

  return (
    <div
      ref={areaRef}
      className="above-nav fixed inset-x-0 top-(--top-nav-h) overflow-hidden bg-cream-100"
    >
      {/* the map starts below the search band, so pins never hide behind it */}
      <div
        className={cn(
          "absolute bottom-0 right-0",
          isDesktop ? "left-[max(26rem,42%)]" : "left-0",
        )}
        style={{ top: topHeight }}
      >
        <PartiesMap
          parties={mapParties}
          center={center}
          home={home}
          showAllSignal={showAll}
          token={token}
          selectedId={selectedId}
          onSelect={onSelect}
          onViewChange={setBounds}
          highlightedId={hoveredId}
          onHover={isDesktop ? setHoveredId : undefined}
          bottomInset={isDesktop ? 0 : Math.min(heights[snap], heights.half)}
          className="size-full"
        />
        {summary && !selected && (
          <div className="pointer-events-none absolute inset-x-0 top-3 z-10 flex justify-center px-4">
            <button
              type="button"
              onClick={() => onSelect(summary.targetId)}
              className="pointer-events-auto inline-flex animate-[spuds-sheet_.24s_ease-out_.7s_backwards] items-center gap-2 rounded-full bg-surface px-4 py-2 text-sm font-semibold shadow-md shadow-soil-800/10 motion-reduce:animate-none"
            >
              {summary.kind === "tonight" ? (
                <>
                  <span
                    aria-hidden="true"
                    className={cn(
                      "size-2 rounded-full",
                      summary.live > 0 ? "bg-spud-400" : "bg-soil-800/30",
                    )}
                  />
                  {summary.count === 1
                    ? "1 party near you tonight"
                    : `${summary.count} parties near you tonight`}
                  {summary.live > 0 && (
                    <span className="text-spud-500">· {summary.live} live</span>
                  )}
                </>
              ) : (
                <>
                  <CalendarDays className="size-4 text-soil-800/70" />
                  Next party near you: {summary.when}
                </>
              )}
            </button>
          </div>
        )}
      </div>

      {/* search band (phones; wide screens search from the top nav) */}
      {!isDesktop && (
        <div
          ref={topRef}
          className="absolute inset-x-0 top-0 z-30 border-b border-soil-800/5 bg-cream-50/95 px-4 pb-3 lg:px-6 pt-[max(env(safe-area-inset-top),0.75rem)] shadow-sm shadow-soil-800/5 backdrop-blur"
        >
          <div className="mx-auto max-w-xl">
            {topBar}
            <div className="mt-2">{areaPicker}</div>
          </div>
        </div>
      )}

      {/* the list: bottom sheet on phones, side panel on wide screens */}
      {isDesktop ? (
        <aside
          className="absolute bottom-0 left-0 z-20 flex w-[max(26rem,42%)] flex-col border-r border-soil-800/5 bg-cream-50"
          style={{ top: topHeight }}
        >
          <div className="px-4 pb-3 pt-4 lg:px-6">
            <div className="mb-2">{areaPicker}</div>
            <h1 className="font-display text-lg font-extrabold">{title}</h1>
          </div>
          <div className="@container flex-1 overflow-y-auto overscroll-contain">
            {list}
          </div>
        </aside>
      ) : (
        <section
          aria-label="Parties"
          className={cn(
            "absolute inset-x-0 bottom-0 z-20 mx-auto flex max-w-xl flex-col rounded-t-card bg-cream-50 shadow-[0_-4px_24px_rgba(39,39,39,0.12)]",
            dragHeight === null && "transition-[height] duration-300 ease-out",
          )}
          style={{ height: measured ? sheetHeight : "50%" }}
        >
          <div
            role="button"
            tabIndex={0}
            // Starts with the visible title, so what a screen reader says
            // matches what is on screen (and voice control can find it).
            aria-label={`${title}. ${
              snap === "full" ? "Show the map" : "Show more of the list"
            }`}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            onKeyDown={onHandleKey}
            className="shrink-0 cursor-grab touch-none select-none px-4 pb-3 pt-2 active:cursor-grabbing"
          >
            <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-soil-800/15" />
            <h1 className="font-display text-lg font-extrabold">{title}</h1>
          </div>
          <div
            className={cn(
              "flex-1 overscroll-contain",
              snap === "peek" && dragHeight === null
                ? "invisible overflow-hidden"
                : "overflow-y-auto",
            )}
          >
            {list}
          </div>
        </section>
      )}

      {/* the tapped pin's party */}
      {selected && (
        <div
          className={cn(
            "absolute z-20 animate-[spuds-sheet_.18s_ease-out]",
            isDesktop
              ? "bottom-4 left-[calc(max(26rem,42%)+1rem)] max-w-md"
              : "inset-x-2 mx-auto max-w-xl",
          )}
          style={isDesktop ? undefined : { bottom: sheetHeight + 8 }}
        >
          <SelectedParty
            party={selected}
            yourGame={yourGame(selected.games, favoriteGames)}
            onClose={() => setSelectedId(null)}
          />
        </div>
      )}
    </div>
  );
}

function SelectedParty({
  party,
  yourGame,
  onClose,
}: {
  party: EventCardData;
  yourGame: string | null;
  onClose: () => void;
}) {
  const hostName = party.host.display_name ?? party.host.username;
  const spotsLeft = Math.max(0, party.capacity - party.going);
  return (
    <Card className="relative overflow-hidden shadow-lg shadow-soil-800/15">
      <button
        type="button"
        onClick={onClose}
        aria-label="Close"
        className="absolute right-2 top-2 z-10 rounded-full bg-surface/90 p-1.5 text-soil-800/70 shadow-sm backdrop-blur transition-colors hover:text-soil-800"
      >
        <X className="size-4" />
      </button>
      <Link href={`/events/${party.id}`} className="flex gap-3 p-3">
        <div className="relative size-24 shrink-0 overflow-hidden rounded-xl bg-cream-200">
          <PartyCover party={party} sizes="96px" />
        </div>
        <div className="min-w-0 flex-1 pr-6">
          <Badge>{EVENT_TYPE_LABELS[party.event_type] ?? "Party"}</Badge>
          <h3 className="mt-1 line-clamp-2 font-display text-base font-extrabold leading-snug">
            {party.title}
          </h3>
          <div className="mt-1 space-y-0.5 text-xs text-soil-800/70">
            <div className="flex items-center gap-1.5">
              <CalendarDays className="size-3.5 shrink-0 text-soil-800/40" />
              {formatEventDate(party.start_time, party.timezone)} ·{" "}
              {formatEventTime(party.start_time, party.timezone)}
            </div>
            {(party.location_name || party.area) && (
              <div className="flex items-center gap-1.5">
                <MapPin className="size-3.5 shrink-0 text-soil-800/40" />
                <span className="truncate">
                  {party.location_name ?? party.area}
                </span>
              </div>
            )}
            {yourGame && (
              <div className="flex items-center gap-1.5 font-semibold text-soil-800">
                <Heart className="size-3.5 shrink-0 fill-spud-400 text-spud-400" aria-hidden />
                <span className="truncate">You play {yourGame}</span>
              </div>
            )}
          </div>
          <div className="mt-2 flex items-center justify-between gap-2 border-t border-soil-800/5 pt-2">
            <span className="flex min-w-0 items-center gap-1.5 text-xs font-semibold text-soil-800/70">
              <Avatar src={party.host.avatar_url} name={hostName} size="sm" />
              <span className="truncate">{hostName}</span>
            </span>
            <span
              className={cn(
                "flex shrink-0 items-center gap-1 text-xs font-bold",
                spotsLeft <= 2 ? "text-soil-800" : "text-sprout-600",
              )}
            >
              <Users className="size-3.5" />
              {party.going}/{party.capacity}
            </span>
          </div>
        </div>
      </Link>
    </Card>
  );
}
