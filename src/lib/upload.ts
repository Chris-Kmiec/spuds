import { createClient } from "@/lib/supabase/client";
import { userMessage } from "@/lib/errors";
import { EXTENSIONS, stripMetadata } from "@/lib/strip-metadata";

export type UploadBucket = "event-images" | "avatars" | "community-images";

const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED = ["image/jpeg", "image/png", "image/webp"];

/**
 * Uploads an image to a public Storage bucket under the user's own folder
 * ("<uid>/<random>.<ext>") and returns its public URL. The picture is
 * re-saved first, so its location and camera data never leave the phone.
 */
export async function uploadImage(
  file: File,
  bucket: UploadBucket
): Promise<{ url: string } | { error: string }> {
  if (!ALLOWED.includes(file.type)) {
    return { error: "Please choose a JPG, PNG, or WebP image." };
  }
  if (file.size > MAX_BYTES) {
    return { error: "Image must be under 5 MB." };
  }

  let clean: Blob;
  try {
    clean = await stripMetadata(file);
  } catch {
    return { error: "We couldn't read that image. Try a different one." };
  }
  if (clean.size > MAX_BYTES) {
    return { error: "Image must be under 5 MB." };
  }
  const ext = EXTENSIONS[clean.type];
  if (!ext) {
    return { error: "We couldn't read that image. Try a different one." };
  }

  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "You need to be signed in to upload." };

  const path = `${user.id}/${crypto.randomUUID()}.${ext}`;

  const { error } = await supabase.storage
    .from(bucket)
    .upload(path, clean, {
      // The path is never reused, so browsers and the image optimizer may
      // keep this copy for a year.
      cacheControl: "31536000",
      upsert: false,
      contentType: clean.type,
    });

  if (error) return { error: userMessage(error) };

  const {
    data: { publicUrl },
  } = supabase.storage.from(bucket).getPublicUrl(path);

  return { url: publicUrl };
}
