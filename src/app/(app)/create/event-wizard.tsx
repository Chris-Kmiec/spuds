"use client";

import { createEvent } from "./actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { AddressPreview } from "@/components/ui/address-preview";
import { CoverPicker } from "@/components/cover-picker";
import { PartyCover } from "@/components/party-cover";
import { PlacePicker } from "@/components/place-picker";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import {
  EVENT_TYPES,
  eventContentCopy,
  PLATFORMS,
} from "@/lib/constants";
import {
  describeRepeat,
  REPEAT_OPTIONS,
  type RepeatFrequency,
} from "@/lib/repeat";
import { joinPolicyFor } from "@/lib/join-policy";
import type { Community, JoinPolicy, PlaceType } from "@/lib/types";
import {
  cn,
  DEFAULT_TZ,
  formatEventDate,
  formatEventTime,
  formatPrice,
  zonedToUtcIso,
} from "@/lib/utils";
import { useState, useTransition } from "react";

function toggle(list: string[], value: string) {
  return list.includes(value)
    ? list.filter((v) => v !== value)
    : [...list, value];
}

export function EventWizard({ communities }: { communities: Community[] }) {
  const [step, setStep] = useState(0);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  // Basics
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [eventType, setEventType] = useState<string>("gaming_party");
  // Games
  const [games, setGames] = useState<string[]>([]);
  const [customGame, setCustomGame] = useState("");
  const [platforms, setPlatforms] = useState<string[]>([]);
  // Logistics
  const [date, setDate] = useState("");
  const [startTime, setStartTime] = useState("19:00");
  const [endTime, setEndTime] = useState("");
  const [placeType, setPlaceType] = useState<PlaceType | null>(null);
  const [joinPolicy, setJoinPolicy] = useState<JoinPolicy>("auto");
  const [locationName, setLocationName] = useState("");
  const [address, setAddress] = useState("");
  const [coords, setCoords] = useState<{
    latitude: number;
    longitude: number;
  } | null>(null);
  const [capacity, setCapacity] = useState(8);
  const [price, setPrice] = useState(0);
  const [communityId, setCommunityId] = useState<string | null>(null);
  const [repeat, setRepeat] = useState<RepeatFrequency | null>(null);
  // Details
  const [equipment, setEquipment] = useState("");
  const [rules, setRules] = useState("");

  const copy = eventContentCopy(eventType);
  const watching = eventType === "watch_party";
  const boardGame = eventType === "board_game";
  const sports = eventType === "sports_party";
  const steps = ["Basics", copy.stepLabel, "Logistics", "Details", "Preview"];

  // Action-oriented subtext: tells the host what to do in this step.
  const contentSubtitle = watching
    ? "Add the shows, movies, or matches you're screening."
    : sports
      ? "Add the games, matches, or fights you're putting on."
      : boardGame
      ? "Add the board games you'll bring to the table."
      : "Add the games and platforms you'll play on.";
  const stepSubtitles = [
    "Start with the basics — a name, the vibe, and a cover.",
    contentSubtitle,
    "Set the date, location, price, and capacity.",
    "Add your setup notes and any house rules.",
    "Give it a final look, then publish.",
  ];

  // The host is almost always in the city they're hosting in, so their zone
  // is the party's zone. Times entered are wall-clock time *there*.
  const timezone =
    typeof Intl !== "undefined"
      ? (Intl.DateTimeFormat().resolvedOptions().timeZone ?? DEFAULT_TZ)
      : DEFAULT_TZ;

  const startIso =
    date && startTime ? zonedToUtcIso(date, startTime, timezone) : "";
  const endIso = date && endTime ? zonedToUtcIso(date, endTime, timezone) : null;

  const canContinue = [
    title.trim().length >= 3,
    games.length > 0,
    !!date && !!startTime && !!placeType && locationName.trim().length > 0,
    true,
    true,
  ][step];

  const missing = [
    title.trim().length >= 3 ? null : "a party title (3+ characters)",
    games.length > 0
      ? null
      : copy.stepLabel === "Games"
        ? "at least one game"
        : "at least one thing you're watching",
    [
      date ? null : "a date",
      startTime ? null : "a start time",
      placeType ? null : "where the party is",
      locationName.trim()
        ? null
        : placeType === "home"
          ? "a place name"
          : "a venue name",
    ]
      .filter(Boolean)
      .join(", ") || null,
    null,
    null,
  ][step];

  function next() {
    if (!canContinue) {
      setError(`Add ${missing} to continue.`);
      return;
    }
    setError(null);
    setStep(step + 1);
  }

  function publish() {
    setError(null);
    startTransition(async () => {
      const result = await createEvent({
        title,
        description,
        image_url: imageUrl,
        event_type: eventType,
        games,
        platforms,
        start_time: startIso,
        end_time: endIso,
        timezone,
        location_name: locationName,
        address,
        latitude: coords?.latitude ?? null,
        longitude: coords?.longitude ?? null,
        capacity,
        price,
        skill_level: "all",
        equipment,
        rules,
        community_id: communityId,
        repeat,
        place_type: placeType ?? "venue",
        join_policy: joinPolicy,
      });
      if (result?.error) setError(result.error);
    });
  }

  return (
    <div className="space-y-6">
      <header className="pt-2">
        <h1 className="font-display text-3xl font-extrabold">Host a party</h1>
        <p className="text-soil-800/60">{stepSubtitles[step]}</p>
      </header>

      {/* step indicator */}
      <div className="flex items-center gap-2">
        {steps.map((s, i) => (
          <button
            key={s}
            type="button"
            onClick={() => i < step && setStep(i)}
            className={cn(
              "h-1.5 flex-1 rounded-full transition-colors",
              i <= step ? "bg-spud-400" : "bg-soil-800/10"
            )}
            aria-label={s}
          />
        ))}
      </div>
      <p className="text-sm font-medium text-soil-800/60">
        Step {step + 1} of {steps.length} · {steps[step]}
      </p>

      {step === 0 && (
        <div className="space-y-4">
          <Field label="Party title">
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Mario Kart & Pizza Night"
              maxLength={80}
            />
          </Field>
          <Field
            label="Description"
            optional
            hint="What's the vibe, and what should people expect?"
          >
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={2000}
            />
          </Field>
          <div>
            <p className="mb-2 text-sm font-semibold">Party type</p>
            <div className="flex flex-wrap gap-2">
              {EVENT_TYPES.map((t) => (
                <Chip
                  key={t.value}
                  selected={eventType === t.value}
                  onClick={() => setEventType(t.value)}
                >
                  {t.label}
                </Chip>
              ))}
            </div>
          </div>
          <CoverPicker
            imageUrl={imageUrl}
            onChange={setImageUrl}
            title={title}
            eventType={eventType}
            games={games}
          />
        </div>
      )}

      {step === 1 && (
        <div className="space-y-4">
          <div>
            <p className="mb-2 text-sm font-semibold">{copy.question}</p>
            <div className="flex flex-wrap gap-2">
              {[...new Set([...copy.suggestions, ...games])].map((g) => (
                <Chip
                  key={g}
                  selected={games.includes(g)}
                  onClick={() => setGames(toggle(games, g))}
                >
                  {g}
                </Chip>
              ))}
            </div>
            <div className="mt-3 flex gap-2">
              <Input
                value={customGame}
                onChange={(e) => setCustomGame(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    const g = customGame.trim();
                    if (g && !games.includes(g)) setGames([...games, g]);
                    setCustomGame("");
                  }
                }}
                placeholder={copy.addPlaceholder}
              />
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  const g = customGame.trim();
                  if (g && !games.includes(g)) setGames([...games, g]);
                  setCustomGame("");
                }}
              >
                Add
              </Button>
            </div>
          </div>
          {copy.showPlatforms && (
            <div>
              <p className="mb-2 text-sm font-semibold">Platforms</p>
              <div className="flex flex-wrap gap-2">
                {PLATFORMS.map((p) => (
                  <Chip
                    key={p}
                    selected={platforms.includes(p)}
                    onClick={() => setPlatforms(toggle(platforms, p))}
                  >
                    {p}
                  </Chip>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {step === 2 && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="text-sm font-semibold">Date</span>
              <Input
                type="date"
                value={date}
                min={new Date().toISOString().slice(0, 10)}
                onChange={(e) => setDate(e.target.value)}
              />
            </label>
            <label className="space-y-1">
              <span className="text-sm font-semibold">Start</span>
              <Input
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
              />
            </label>
          </div>
          <label className="block space-y-1">
            <span className="text-sm font-semibold">End (optional)</span>
            <Input
              type="time"
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
            />
          </label>
          <div>
            <p className="mb-2 text-sm font-semibold">Repeats</p>
            <div className="flex flex-wrap gap-2">
              <Chip selected={repeat === null} onClick={() => setRepeat(null)}>
                Just once
              </Chip>
              {REPEAT_OPTIONS.map((o) => (
                <Chip
                  key={o.value}
                  selected={repeat === o.value}
                  onClick={() => setRepeat(o.value)}
                >
                  {o.label}
                </Chip>
              ))}
            </div>
            {repeat && (
              <p className="mt-2 text-xs text-soil-800/50">
                {startIso
                  ? `${describeRepeat(repeat, startIso, timezone)}. `
                  : ""}
                When each party ends, the next one opens for RSVPs and your
                guests get a heads-up. Stop any time from your host dashboard.
              </p>
            )}
          </div>
          <PlacePicker
            place={placeType}
            policy={joinPolicy}
            onPlace={setPlaceType}
            onPolicy={setJoinPolicy}
          />
          <Field label={placeType === "home" ? "Place name" : "Venue name"}>
            <Input
              value={locationName}
              onChange={(e) => setLocationName(e.target.value)}
              placeholder={
                placeType === "home" ? "Dana's apartment" : "Logan Arcade"
              }
            />
          </Field>
          <div className="space-y-1.5">
            <Field
              label="Street address and city"
              hint="Only you and confirmed guests see the street address. Everyone else sees the city and an approximate spot on the map."
            >
              <Input
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="2410 W Fullerton Ave, Chicago"
              />
            </Field>
            <AddressPreview
              address={address}
              venue={locationName}
              onResolved={setCoords}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="text-sm font-semibold">Capacity</span>
              <Input
                type="number"
                min={2}
                max={200}
                value={capacity}
                onChange={(e) => setCapacity(Number(e.target.value) || 2)}
              />
            </label>
            <label className="space-y-1">
              <span className="text-sm font-semibold">Price ($, 0 = free)</span>
              <Input
                type="number"
                min={0}
                step={1}
                value={price}
                onChange={(e) => setPrice(Number(e.target.value) || 0)}
              />
            </label>
          </div>
          {communities.length > 0 && (
            <div>
              <p className="mb-2 text-sm font-semibold">
                Host for a clan? (optional)
              </p>
              <div className="flex flex-wrap gap-2">
                <Chip
                  selected={communityId === null}
                  onClick={() => setCommunityId(null)}
                >
                  Just me
                </Chip>
                {communities.map((c) => (
                  <Chip
                    key={c.id}
                    selected={communityId === c.id}
                    onClick={() => setCommunityId(c.id)}
                  >
                    {c.name}
                  </Chip>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {step === 3 && (
        <div className="space-y-4">
          <Field
            label={watching || sports || boardGame ? "Setup" : "Equipment"}
            optional
            hint={
              watching
                ? "Screen, sound, seating, snacks"
                : sports
                  ? "Screens, sound, seating, food"
                  : boardGame
                    ? "Table space, snacks, which games to bring"
                    : "What's provided and what to bring"
            }
          >
            <Textarea
              value={equipment}
              onChange={(e) => setEquipment(e.target.value)}
              placeholder={
                watching
                  ? "Projector + surround, BYO blanket, popcorn provided"
                  : sports
                    ? "Two TVs, every game on, wings provided"
                    : boardGame
                      ? "Big table, we provide Catan, BYO favorites"
                      : "4 setups provided, BYO controller"
              }
            />
          </Field>
          <Field
            label="House rules"
            optional
            hint={
              eventType === "watch_party"
                ? "Spoiler policy, talking vs quiet, arrival time"
                : "Rulesets, etiquette, vibes"
            }
          >
            <Textarea value={rules} onChange={(e) => setRules(e.target.value)} />
          </Field>
        </div>
      )}

      {step === 4 && (
        <Card className="overflow-hidden">
          <div className="relative h-40 bg-cream-200">
            <PartyCover
              party={{ id: "preview", title, event_type: eventType, games, image_url: imageUrl || null }}
              sizes="640px"
            />
          </div>
          <div className="space-y-3 p-5">
            <h2 className="font-display text-xl font-extrabold">{title}</h2>
            <div className="flex flex-wrap gap-1.5">
              {games.map((g) => (
                <Badge key={g}>{g}</Badge>
              ))}
              {platforms.map((p) => (
                <Badge key={p}>{p}</Badge>
              ))}
            </div>
            <p className="text-sm text-soil-800/70">
              {startIso &&
                `${formatEventDate(startIso, timezone)} · ${formatEventTime(startIso, timezone)}`}{" "}
              · {locationName} · {formatPrice(price)} · {capacity} spots
            </p>
            {description && (
              <p className="whitespace-pre-line text-sm text-soil-800/70">
                {description}
              </p>
            )}
            {placeType &&
              joinPolicyFor(placeType, joinPolicy) === "approve" && (
                <p className="text-sm text-soil-800/70">
                  Guests request to join. You approve each one.
                </p>
              )}
            <p className="rounded-xl bg-cream-100 px-3 py-2 text-xs text-soil-800/60">
              Publishing opens your group chat automatically. You can cancel the
              party any time from your host dashboard.
            </p>
          </div>
        </Card>
      )}

      {error && <p className="text-sm font-medium text-red-500">{error}</p>}

      <div className="flex gap-3 pb-4">
        {step > 0 && (
          <Button
            variant="ghost"
            onClick={() => {
              setError(null);
              setStep(step - 1);
            }}
            disabled={pending}
          >
            Back
          </Button>
        )}
        {step < steps.length - 1 ? (
          <Button
            className="flex-1"
            aria-disabled={!canContinue}
            onClick={next}
          >
            Continue
          </Button>
        ) : (
          <Button className="flex-1" onClick={publish} disabled={pending}>
            {pending ? "Publishing…" : "Publish party"}
          </Button>
        )}
      </div>
    </div>
  );
}
