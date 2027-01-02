import { coverHeadline, coverPalette, usesGeneratedCover } from "@/lib/cover";
import { Dices, Gamepad2, Trophy, Tv, type LucideIcon } from "lucide-react";
import Image from "next/image";

/** Party type to icon; unknown types get the gamepad. */
const ICONS: Record<string, LucideIcon> = {
  gaming_party: Gamepad2,
  board_game: Dices,
  watch_party: Tv,
  sports_party: Trophy,
};

export function partyIcon(type: string) {
  return ICONS[type] ?? Gamepad2;
}

export type CoverParty = {
  title: string;
  event_type: string;
  games?: string[] | null;
  image_url: string | null;
};

/**
 * A party's cover, filling its (positioned) parent: the host's own photo if
 * there is one, otherwise a generated cover in the party type's colours with
 * the game's name, so no two parties in a feed look the same.
 */
export function PartyCover({
  party,
  sizes,
  priority,
}: {
  party: CoverParty;
  sizes: string;
  priority?: boolean;
}) {
  if (!usesGeneratedCover(party.image_url)) {
    return (
      <Image
        src={party.image_url!}
        alt={party.title}
        fill
        sizes={sizes}
        priority={priority}
        className="object-cover"
      />
    );
  }

  // Seeded by title so the host form can preview exactly the colours a party gets.
  const p = coverPalette(party.event_type, party.title);
  const Icon = partyIcon(party.event_type);
  const headline = coverHeadline(party.games, party.title);

  return (
    <div
      role="img"
      aria-label={party.title}
      className="absolute inset-0 [container-type:size] overflow-hidden"
      style={{ backgroundImage: `linear-gradient(135deg, ${p.from}, ${p.to})` }}
    >
      {/* a soft dot grid for texture */}
      <div
        aria-hidden
        className="absolute inset-0 opacity-[0.12]"
        style={{
          backgroundImage:
            "radial-gradient(circle, #fff 1.2px, transparent 1.6px)",
          backgroundSize: "18px 18px",
        }}
      />
      <Icon
        aria-hidden
        strokeWidth={1.5}
        className="absolute -bottom-[12%] -right-[4%] h-[95%] w-auto -rotate-12"
        style={{ color: p.accent, opacity: 0.28 }}
      />
      <div className="absolute inset-x-[6cqw] bottom-[6cqw]">
        <span
          aria-hidden
          className="mb-[2cqw] block h-[0.8cqw] min-h-1 w-[10cqw] rounded-full"
          style={{ backgroundColor: p.accent }}
        />
        {/* The cqh limit keeps two lines clear of the tags at the top of a
            wide, short card. */}
        <p className="line-clamp-2 max-w-[80%] pb-[0.12em] font-display text-[clamp(15px,min(8cqw,19cqh),64px)] font-extrabold leading-[1.05] tracking-tight text-white">
          {headline}
        </p>
      </div>
    </div>
  );
}
