import { describe, expect, it } from "vitest";
import { publicProfile } from "./profile";

const mine = {
  id: "u1",
  username: "petey",
  display_name: "Petey",
  avatar_url: null,
  bio: "Smash every week",
  location: "Dearborn, MI",
  onboarded: true,
  created_at: "2026-12-01T00:00:00Z",
  latitude: 42.32,
  longitude: -83.18,
};

describe("publicProfile", () => {
  it("keeps every public field", () => {
    const { latitude: _lat, longitude: _lng, ...expected } = mine;
    expect(publicProfile(mine)).toEqual(expected);
  });

  it("drops the home coordinates", () => {
    const pub = publicProfile(mine) as Record<string, unknown>;
    expect(pub).not.toHaveProperty("latitude");
    expect(pub).not.toHaveProperty("longitude");
  });
});
