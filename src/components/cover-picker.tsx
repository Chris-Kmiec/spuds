"use client";

import { PartyCover } from "@/components/party-cover";
import { ImageUpload } from "@/components/ui/image-upload";
import { usesGeneratedCover } from "@/lib/cover";

/**
 * Cover choice for the host form: a generated cover by default (previewed
 * live from the type and game), or the host's own photo.
 */
export function CoverPicker({
  imageUrl,
  onChange,
  title,
  eventType,
  games,
}: {
  imageUrl: string;
  onChange: (url: string) => void;
  title: string;
  eventType: string;
  games: string[];
}) {
  const ownPhoto = !usesGeneratedCover(imageUrl);
  return (
    <div className="space-y-3">
      <p className="text-sm font-semibold">Cover</p>
      {!ownPhoto && (
        <div className="relative h-36 overflow-hidden rounded-xl">
          <PartyCover
            party={{
              id: "preview",
              title: title.trim() || "Your party",
              event_type: eventType,
              games,
              image_url: null,
            }}
            sizes="640px"
          />
        </div>
      )}
      <ImageUpload
        bucket="event-images"
        value={ownPhoto ? imageUrl : null}
        onUploaded={onChange}
        shape={ownPhoto ? "wide" : "compact"}
        label={ownPhoto ? "Change photo" : "Use your own photo instead"}
      />
      <p className="text-xs text-soil-800/60">
        {ownPhoto ? (
          <button
            type="button"
            onClick={() => onChange("")}
            className="font-semibold text-spud-500"
          >
            Use a Spuds cover instead
          </button>
        ) : (
          "We make a cover from your party type and game. A real photo of the place or last time's crew works even better."
        )}
      </p>
    </div>
  );
}
