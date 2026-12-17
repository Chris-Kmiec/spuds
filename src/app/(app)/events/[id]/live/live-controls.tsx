"use client";

import { postOnMyWay, setArrivalNote, setNowPlaying } from "./actions";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Input, Textarea } from "@/components/ui/input";
import {
  ARRIVAL_NOTE_MAX,
  NOW_PLAYING_MAX,
  ON_MY_WAY,
  type OnMyWayKind,
} from "@/lib/live";
import { Check } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

function useSave() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  function run(action: () => Promise<{ error?: string } | { ok: boolean }>) {
    setError(null);
    setDone(false);
    start(async () => {
      const res = await action();
      if ("error" in res && res.error) setError(res.error);
      else {
        setDone(true);
        router.refresh();
      }
    });
  }
  return { pending, error, done, run };
}

/** Host: pick what's on from the party's games, or type something else. */
export function NowPlayingControl({
  eventId,
  games,
  current,
}: {
  eventId: string;
  games: string[];
  current: string | null;
}) {
  const [custom, setCustom] = useState("");
  const { pending, error, run } = useSave();
  const options = games.filter((g) => g && g !== "Bring your own");

  return (
    <div className="mt-4 space-y-3">
      {options.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {options.map((g) => (
            <Chip
              key={g}
              selected={current === g}
              onClick={() => run(() => setNowPlaying(eventId, current === g ? "" : g))}
            >
              {g}
            </Chip>
          ))}
        </div>
      )}
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!custom.trim()) return;
          run(() => setNowPlaying(eventId, custom));
          setCustom("");
        }}
      >
        <Input
          value={custom}
          onChange={(e) => setCustom(e.target.value)}
          maxLength={NOW_PLAYING_MAX}
          placeholder="Something else…"
          aria-label="Something else"
          className="h-11"
        />
        <Button type="submit" variant="outline" disabled={pending || !custom.trim()}>
          Set
        </Button>
      </form>
      {current && (
        <button
          type="button"
          onClick={() => run(() => setNowPlaying(eventId, ""))}
          className="text-sm font-semibold text-soil-800/60 hover:text-soil-800"
        >
          Clear
        </button>
      )}
      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  );
}

/** Host: the door code / buzzer / "we're in the back" note. */
export function ArrivalNoteEditor({
  eventId,
  note,
}: {
  eventId: string;
  note: string | null;
}) {
  const [value, setValue] = useState(note ?? "");
  const { pending, error, done, run } = useSave();
  const changed = value.trim() !== (note ?? "");

  return (
    <form
      className="mt-3 space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => setArrivalNote(eventId, value));
      }}
    >
      <Textarea
        value={value}
        onChange={(e) => setValue(e.target.value)}
        maxLength={ARRIVAL_NOTE_MAX}
        placeholder="Buzz 3B, door's on the side. We're in the back room."
        aria-label="How to get in"
        className="min-h-20"
      />
      <div className="flex items-center gap-3">
        <Button type="submit" size="sm" disabled={pending || !changed}>
          {pending ? "Saving…" : "Save note"}
        </Button>
        {done && !changed && (
          <span className="flex items-center gap-1 text-sm text-sprout-600">
            <Check className="size-4" /> Guests can see it
          </span>
        )}
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
    </form>
  );
}

/** Guest: one tap to tell the group you're coming. */
export function OnMyWayButtons({ eventId }: { eventId: string }) {
  const [sent, setSent] = useState<OnMyWayKind | null>(null);
  const { pending, error, run } = useSave();

  function send(kind: OnMyWayKind) {
    run(async () => {
      const res = await postOnMyWay(eventId, kind);
      if ("ok" in res) setSent(kind);
      return res;
    });
  }

  if (sent) {
    return (
      <p className="flex items-center gap-1.5 text-sm font-medium text-sprout-600">
        <Check className="size-4" /> Posted &ldquo;{ON_MY_WAY[sent]}&rdquo; to the party chat
      </p>
    );
  }
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-2">
        <Button onClick={() => send("omw")} disabled={pending}>
          On my way
        </Button>
        <Button variant="outline" onClick={() => send("late")} disabled={pending}>
          Running late
        </Button>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  );
}
