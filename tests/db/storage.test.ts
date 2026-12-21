/**
 * Uploaded pictures: anyone can view them (they're on public pages), you
 * can only write inside your own folder, and only images.
 */
import { describe, expect, it } from "vitest";
import { anonClient, createTestUser } from "../support/supabase";

// A 1x1 transparent PNG.
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");

describe("image uploads", () => {
  it("you can upload to your own folder and anyone can view it", async () => {
    const user = await createTestUser("uploader");
    const path = `${user.id}/avatar-${Date.now()}.png`;
    const up = await user.client.storage.from("avatars").upload(path, PNG, { contentType: "image/png" });
    expect(up.error).toBeNull();
    const url = anonClient().storage.from("avatars").getPublicUrl(path).data.publicUrl;
    expect((await fetch(url)).status).toBe(200);
  });

  it("you can't write into, replace or delete someone else's files", async () => {
    const owner = await createTestUser("owner");
    const other = await createTestUser("other");
    const path = `${owner.id}/cover.png`;
    await owner.client.storage.from("event-images").upload(path, PNG, { contentType: "image/png" });
    for (const bucket of ["event-images", "avatars", "community-images"]) {
      const { error } = await other.client.storage.from(bucket).upload(`${owner.id}/planted.png`, PNG, { contentType: "image/png" });
      expect(error, bucket).not.toBeNull();
    }
    const replace = await other.client.storage.from("event-images").update(path, PNG, { contentType: "image/png" });
    expect(replace.error).not.toBeNull();
    await other.client.storage.from("event-images").remove([path]);
    const url = anonClient().storage.from("event-images").getPublicUrl(path).data.publicUrl;
    expect((await fetch(url)).status).toBe(200);
  });

  it("logged-out visitors can't upload", async () => {
    const { error } = await anonClient().storage.from("avatars").upload(`anon/${Date.now()}.png`, PNG, { contentType: "image/png" });
    expect(error).not.toBeNull();
  });

  it("only images are accepted, up to 5 MB", async () => {
    const user = await createTestUser("uploader");
    const html = await user.client.storage.from("avatars").upload(`${user.id}/page.html`, Buffer.from("<script>alert(1)</script>"), { contentType: "text/html" });
    expect(html.error).not.toBeNull();
    const svg = await user.client.storage.from("avatars").upload(`${user.id}/pic.svg`, Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'/>"), { contentType: "image/svg+xml" });
    expect(svg.error).not.toBeNull();
    const big = await user.client.storage.from("avatars").upload(`${user.id}/big.png`, Buffer.alloc(6 * 1024 * 1024), { contentType: "image/png" });
    expect(big.error).not.toBeNull();
  });
});
