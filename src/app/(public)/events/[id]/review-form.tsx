"use client";

import { submitReview } from "./actions";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { Textarea } from "@/components/ui/input";
import { REVIEW_TAGS } from "@/lib/constants";
import { Star } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

/**
 * The review section of a past party's page, for a guest who went.
 *
 * It stays mounted once the review exists (`reviewed`), and shows nothing
 * on later visits. That is what keeps the thank-you on screen: submitting
 * refreshes the page, and if the page stopped rendering this component the
 * moment a review existed, the thank-you would vanish as it appeared.
 */
export function ReviewForm({
  eventId,
  hostId,
  hostName,
  reviewed,
}: {
  eventId: string;
  hostId: string;
  hostName: string;
  /** The viewer has already reviewed this party. */
  reviewed: boolean;
}) {
  const router = useRouter();
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [pending, startTransition] = useTransition();

  // Reviewed on an earlier visit: nothing to show.
  if (reviewed && !done) return null;

  // Same frame as the party page's sections (a rule above, then content).
  const section = "mt-8 scroll-mt-4 border-t border-soil-800/10 pt-8";

  if (done) {
    return (
      <section id="review" className={section}>
        <Card className="p-6 text-center" role="status">
          <div className="text-3xl">💚</div>
          <p className="mt-2 font-display font-extrabold">
            Thanks — your review helps the community grow.
          </p>
        </Card>
      </section>
    );
  }

  return (
    <section id="review" className={section}>
    <Card className="space-y-4 p-5">
      <div>
        <h2 className="font-display text-lg font-extrabold">
          How was {hostName}&apos;s party?
        </h2>
        <p className="text-sm text-soil-800/70">
          Reviews build trust for the whole community.
        </p>
      </div>

      <div className="flex gap-1" role="radiogroup" aria-label="Your rating">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={rating === n}
            aria-label={`${n} ${n === 1 ? "star" : "stars"}`}
            onClick={() => setRating(n)}
            className="rounded-lg p-1.5"
          >
            <Star
              aria-hidden
              className={`size-8 transition-colors ${
                n <= rating
                  ? "fill-amber-400 text-amber-400"
                  : "text-soil-800/50"
              }`}
            />
          </button>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        {REVIEW_TAGS.map((t) => (
          <Chip
            key={t}
            selected={tags.includes(t)}
            onClick={() =>
              setTags(
                tags.includes(t) ? tags.filter((x) => x !== t) : [...tags, t]
              )
            }
          >
            {t}
          </Chip>
        ))}
      </div>

      <Textarea
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        placeholder="What should other players know?"
        maxLength={600}
      />

      {error && <p className="text-sm font-medium text-red-500">{error}</p>}

      <Button
        className="w-full"
        disabled={rating === 0 || pending}
        onClick={() => {
          setError(null);
          startTransition(async () => {
            const result = await submitReview(eventId, hostId, {
              rating,
              comment,
              tags,
            });
            if (result.error) setError(result.error);
            else {
              setDone(true);
              router.refresh();
            }
          });
        }}
      >
        {pending ? "Submitting…" : "Submit review"}
      </Button>
    </Card>
    </section>
  );
}
