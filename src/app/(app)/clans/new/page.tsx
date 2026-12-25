"use client";

import { createCommunity } from "../actions";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Field } from "@/components/ui/field";
import { ImageUpload } from "@/components/ui/image-upload";
import { Input, Textarea } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { DEFAULT_EVENT_IMAGES, POPULAR_GAMES } from "@/lib/constants";
import { cn } from "@/lib/utils";
import Image from "next/image";
import { useState, useTransition } from "react";

export default function NewCommunityPage() {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [games, setGames] = useState<string[]>([]);
  const [location, setLocation] = useState("");
  const [imageUrl, setImageUrl] = useState(DEFAULT_EVENT_IMAGES[3]);
  const [usingUpload, setUsingUpload] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <div className="space-y-5">
      <PageHeader title="Start a clan" back={{ href: "/clans", label: "Back to clans" }} />

      <Field label="Clan name">
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Motor City Smash"
          maxLength={60}
        />
      </Field>
      <Field label="Description" optional>
        <Textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Who it's for and what you play"
          maxLength={1000}
        />
      </Field>
      <Field label="Where you meet" optional>
        <Input
          value={location}
          onChange={(e) => setLocation(e.target.value)}
          placeholder="Corktown, Detroit"
        />
      </Field>

      <div>
        <p className="mb-2 text-sm font-semibold">Games you play together</p>
        <div className="flex flex-wrap gap-2">
          {POPULAR_GAMES.slice(0, 14).map((g) => (
            <Chip
              key={g}
              selected={games.includes(g)}
              onClick={() =>
                setGames(
                  games.includes(g)
                    ? games.filter((x) => x !== g)
                    : [...games, g]
                )
              }
            >
              {g}
            </Chip>
          ))}
        </div>
      </div>

      <div>
        <p className="mb-2 text-sm font-semibold">Banner</p>
        <ImageUpload
          bucket="community-images"
          value={usingUpload ? imageUrl : null}
          onUploaded={(url) => {
            setImageUrl(url);
            setUsingUpload(true);
          }}
          label="Upload a banner"
        />
        <p className="mb-2 mt-4 text-xs font-semibold text-soil-800/70">
          Or pick one
        </p>
        <div className="grid grid-cols-3 gap-2">
          {DEFAULT_EVENT_IMAGES.map((url) => (
            <button
              key={url}
              type="button"
              onClick={() => {
                setImageUrl(url);
                setUsingUpload(false);
              }}
              className={cn(
                "relative h-16 overflow-hidden rounded-xl border-4 transition-colors",
                !usingUpload && imageUrl === url
                  ? "border-spud-400"
                  : "border-transparent"
              )}
            >
              <Image
                src={url}
                alt="Banner option"
                fill
                sizes="150px"
                className="object-cover"
              />
            </button>
          ))}
        </div>
      </div>

      {error && <p className="text-sm font-medium text-red-500">{error}</p>}

      <Button
        className="w-full"
        size="lg"
        disabled={name.trim().length < 3 || pending}
        onClick={() => {
          setError(null);
          startTransition(async () => {
            const result = await createCommunity({
              name,
              description,
              games,
              location,
              image_url: imageUrl,
            });
            if (result?.error) setError(result.error);
          });
        }}
      >
        {pending ? "Creating…" : "Create clan"}
      </Button>
    </div>
  );
}
