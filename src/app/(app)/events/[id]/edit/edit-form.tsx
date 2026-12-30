"use client";

import { editEvent } from "@/app/(app)/create/actions";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Field } from "@/components/ui/field";
import { PageHeader } from "@/components/ui/page-header";
import { LocationPicker } from "@/components/location-picker";
import { CoverPicker } from "@/components/cover-picker";
import { Input, Textarea } from "@/components/ui/input";
import { eventContentCopy, PLATFORMS } from "@/lib/constants";
import type { EventRow } from "@/lib/types";
import {
  formatEventDate,
  knownTz,
  partyTimes,
  timeZoneLabel,
  utcToZonedFields,
} from "@/lib/utils";
import Link from "next/link";
import { useState, useTransition } from "react";
import { JoinModePicker, VisibilityPicker } from "@/components/join-mode-picker";

function toggle(list: string[], value: string) {
  return list.includes(value)
    ? list.filter((v) => v !== value)
    : [...list, value];
}

export function EditEventForm({
  event,
  address: savedAddress,
}: {
  event: EventRow;
  /** From event_locations; the events row only holds the public area. */
  address: string | null;
}) {
  // Always edit in the party's own timezone, so a host in another zone
  // can't accidentally shift the start time just by opening this form.
  const tz = knownTz(event.timezone);
  const startFields = utcToZonedFields(event.start_time, tz);
  const endFields = utcToZonedFields(event.end_time, tz);
  const copy = eventContentCopy(event.event_type);
  const watching =
    event.event_type === "watch_party" || event.event_type === "sports_party";
  const boardGame = event.event_type === "board_game";

  const [title, setTitle] = useState(event.title);
  const [description, setDescription] = useState(event.description ?? "");
  const [imageUrl, setImageUrl] = useState(event.image_url ?? "");
  const [games, setGames] = useState<string[]>(event.games);
  const [customGame, setCustomGame] = useState("");
  const [platforms, setPlatforms] = useState<string[]>(event.platforms);
  const [date, setDate] = useState(startFields.date);
  const [startTime, setStartTime] = useState(startFields.time);
  const [endTime, setEndTime] = useState(endFields.time);
  const [locationName, setLocationName] = useState(event.location_name ?? "");
  const [address, setAddress] = useState(savedAddress ?? "");
  const [coords, setCoords] = useState<{
    latitude: number;
    longitude: number;
  } | null>(null);
  const [capacity, setCapacity] = useState(event.capacity);
  const [price, setPrice] = useState(Number(event.price));
  const [joinMode, setJoinMode] = useState(event.join_mode ?? "open");
  const [visibility, setVisibility] = useState(event.visibility ?? "public");
  const [equipment, setEquipment] = useState(event.equipment ?? "");
  const [rules, setRules] = useState(event.rules ?? "");

  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const { startIso, endIso, endsNextDay } = partyTimes(date, startTime, endTime, tz);

  function addCustomGame() {
    const g = customGame.trim();
    if (g && !games.includes(g)) setGames([...games, g]);
    setCustomGame("");
  }

  function save() {
    setError(null);
    startTransition(async () => {
      const result = await editEvent(event.id, {
        title,
        description,
        image_url: imageUrl,
        games,
        platforms,
        start_time: startIso,
        end_time: endIso,
        location_name: locationName,
        address,
        latitude: coords?.latitude ?? null,
        longitude: coords?.longitude ?? null,
        capacity,
        price,
        join_mode: joinMode,
        visibility,
        equipment,
        rules,
      });
      if (result?.error) setError(result.error);
    });
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Edit party"
        back={{ href: `/events/${event.id}`, label: "Back to party" }}
      />

      <Field label="Title">
        <Input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={80}
        />
      </Field>

      <Field label="Description">
        <Textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={2000}
        />
      </Field>

      <CoverPicker
        imageUrl={imageUrl}
        onChange={setImageUrl}
        title={title}
        eventType={event.event_type}
        games={games}
      />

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
                addCustomGame();
              }
            }}
            placeholder={copy.addPlaceholder}
          />
          <Button type="button" variant="outline" onClick={addCustomGame}>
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

      <div className="grid grid-cols-2 gap-3">
        <Field label="Date">
          <Input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </Field>
        <Field label={`Start (${timeZoneLabel(event.start_time, tz)})`}>
          <Input
            type="time"
            value={startTime}
            onChange={(e) => setStartTime(e.target.value)}
          />
        </Field>
      </div>
      <Field
        label="End"
        optional
        hint={endsNextDay && endIso ? `Ends the next day, ${formatEventDate(endIso, tz)}.` : undefined}
      >
        <Input
          type="time"
          value={endTime}
          onChange={(e) => setEndTime(e.target.value)}
        />
      </Field>

      <LocationPicker
        venue={locationName}
        address={address}
        onVenueChange={setLocationName}
        onAddressChange={setAddress}
        onCoordsChange={setCoords}
      />

      <div className="grid grid-cols-2 gap-3">
        <Field label="Capacity">
          <Input
            type="number"
            min={2}
            max={200}
            value={capacity}
            onChange={(e) => setCapacity(Number(e.target.value) || 2)}
          />
        </Field>
        <Field label="Price" hint="In dollars. 0 means free.">
          <Input
            type="number"
            min={0}
            step={1}
            value={price}
            onChange={(e) => setPrice(Number(e.target.value) || 0)}
          />
        </Field>
      </div>

      <VisibilityPicker value={visibility} onChange={setVisibility} />
      <JoinModePicker value={joinMode} onChange={setJoinMode} />

      <label className="block space-y-1">
        <span className="text-sm font-semibold">
          {watching || boardGame ? "Setup" : "Equipment"}
        </span>
        <Textarea
          value={equipment}
          onChange={(e) => setEquipment(e.target.value)}
        />
      </label>
      <label className="block space-y-1">
        <span className="text-sm font-semibold">House rules</span>
        <Textarea value={rules} onChange={(e) => setRules(e.target.value)} />
      </label>

      {error && <p className="text-sm font-medium text-red-500">{error}</p>}

      <div className="flex gap-3 pb-4">
        <Link href={`/events/${event.id}`} className="flex-1">
          <Button variant="ghost" className="w-full" disabled={pending}>
            Cancel
          </Button>
        </Link>
        <Button
          className="flex-1"
          onClick={save}
          disabled={pending || title.trim().length < 3 || games.length === 0}
        >
          {pending ? "Saving…" : "Save changes"}
        </Button>
      </div>
    </div>
  );
}
