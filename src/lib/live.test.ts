import { describe, expect, it } from "vitest";
import { gameCaption, headcount, isLiveNow, liveRoster } from "./live";

const at = (iso: string) => new Date(iso);
const START = "2027-01-09T00:00:00Z";
const END = "2027-01-09T03:00:00Z";

describe("isLiveNow", () => {
  it("opens 30 minutes before the start and closes at the end", () => {
    expect(isLiveNow(START, END, at("2027-01-08T23:29:00Z"))).toBe(false);
    expect(isLiveNow(START, END, at("2027-01-08T23:30:00Z"))).toBe(true);
    expect(isLiveNow(START, END, at("2027-01-09T02:59:00Z"))).toBe(true);
    expect(isLiveNow(START, END, at("2027-01-09T03:00:01Z"))).toBe(false);
  });
  it("runs four hours when there is no end time", () => {
    expect(isLiveNow(START, null, at("2027-01-09T03:59:00Z"))).toBe(true);
    expect(isLiveNow(START, null, at("2027-01-09T04:01:00Z"))).toBe(false);
  });
});

describe("gameCaption", () => {
  it("leads with a game you share, loosely matched", () => {
    expect(gameCaption(["Catan", "Halo"], ["halo "], false)).toBe("You both play Halo");
    expect(gameCaption(["Catan", "Halo", "Chess"], ["Halo", "Catan", "Chess"], false)).toBe("You both play Catan +2");
  });
  it("falls back to what they play, two at most", () => {
    expect(gameCaption(["Catan", "Halo", "Chess"], ["Tetris"], false)).toBe("Plays Catan, Halo");
    expect(gameCaption(["Catan"], undefined, false)).toBe("Plays Catan");
  });
  it("never says you share a game with yourself, and is null with nothing to say", () => {
    expect(gameCaption(["Catan"], ["Catan"], true)).toBe("Plays Catan");
    expect(gameCaption([], ["Catan"], false)).toBeNull();
    expect(gameCaption(null, null, false)).toBeNull();
  });
});

const p = (id: string, bio: string | null = null) => ({
  id,
  username: id,
  display_name: id === "host" ? "Hana Host" : null,
  avatar_url: null,
  bio,
});
const g = (id: string, checked_in_at: string | null, guests = 0) => ({
  id: `row-${id}`,
  user_id: id,
  guests,
  checked_in_at,
  profile: p(id, id === "ann" ? "  New in town.  " : null),
});

describe("liveRoster", () => {
  const base = {
    host: p("host"),
    going: [g("late", null), g("bea", "2027-01-09T00:10:00Z", 1), g("ann", "2027-01-09T00:05:00Z"), g("me", "2027-01-09T00:20:00Z")],
    viewerId: "me",
    games: new Map([
      ["me", ["Catan"]],
      ["ann", ["Catan", "Halo"]],
    ]),
    blocked: new Set<string>(),
  };

  it("lists the host, then you, then guests by arrival; the rest are on their way", () => {
    const { here, onTheirWay } = liveRoster(base);
    expect(here.map((x) => x.userId)).toEqual(["host", "me", "ann", "bea"]);
    expect(onTheirWay.map((x) => x.userId)).toEqual(["late"]);
    expect(here[0]).toMatchObject({ isHost: true, name: "Hana Host", attendeeId: null });
    expect(here[1]).toMatchObject({ isYou: true, attendeeId: "row-me" });
    expect(here[2]).toMatchObject({ bio: "New in town.", caption: "You both play Catan" });
    expect(here[3]).toMatchObject({ bio: null, caption: null, guests: 1 });
  });

  it("counts the friends people brought", () => {
    const { here, onTheirWay } = liveRoster(base);
    expect(headcount(here)).toBe(5);
    expect(headcount(onTheirWay)).toBe(1);
  });

  it("leaves out anyone blocked in either direction, but never you", () => {
    const { here, onTheirWay } = liveRoster({ ...base, blocked: new Set(["ann", "late", "me"]) });
    expect(here.map((x) => x.userId)).toEqual(["host", "me", "bea"]);
    expect(onTheirWay).toEqual([]);
    expect(liveRoster({ ...base, blocked: new Set(["host"]) }).here.map((x) => x.userId)).not.toContain("host");
  });
});
