"use server";

import { MINIMUM_AGE, SIGNUP_AGREEMENT, TERMS_VERSION } from "@/lib/legal-status";
import { createClient } from "@/lib/supabase/server";
import { NEXT_COOKIE, safeNext } from "@/lib/utils";
import { revalidatePath } from "next/cache";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";

export type AuthState = {
  error?: string;
  message?: string;
  /**
   * What the person typed (never the password), handed back with an error:
   * React clears a form after its action runs, and nobody should have to
   * retype their email because of a typo in their password.
   */
  values?: { email?: string; username?: string };
};

/** Kick off Discord OAuth; Supabase sends the user back to /auth/callback. */
export async function signInWithDiscord(
  next?: string
): Promise<AuthState | void> {
  const supabase = await createClient();
  const origin =
    (await headers()).get("origin") ?? "https://getspuds.com";

  // Carried in a cookie rather than on redirectTo, so it can't trip
  // Supabase's redirect-URL allowlist.
  if (next) {
    (await cookies()).set(NEXT_COOKIE, safeNext(next), {
      httpOnly: true,
      sameSite: "lax",
      secure: origin.startsWith("https"),
      maxAge: 60 * 10,
      path: "/",
    });
  }

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "discord",
    options: { redirectTo: `${origin}/auth/callback` },
  });

  if (error) return { error: error.message };
  if (data?.url) redirect(data.url);
}

export async function login(
  _prev: AuthState,
  formData: FormData
): Promise<AuthState> {
  const supabase = await createClient();
  const email = String(formData.get("email") ?? "").trim();

  const { error } = await supabase.auth.signInWithPassword({
    email,
    password: String(formData.get("password") ?? ""),
  });

  if (error) return { error: error.message, values: { email } };

  revalidatePath("/", "layout");
  redirect(safeNext(String(formData.get("next") ?? "")));
}

export async function signup(
  _prev: AuthState,
  formData: FormData
): Promise<AuthState> {
  const supabase = await createClient();

  const username = String(formData.get("username") ?? "")
    .trim()
    .toLowerCase();
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const next = safeNext(String(formData.get("next") ?? ""), "");
  const values = { email, username };

  // Switched off until a lawyer approves the wording (src/lib/legal-status.ts).
  if (SIGNUP_AGREEMENT && formData.get("agree") !== "on") {
    return {
      error: `Please confirm you're ${MINIMUM_AGE} or older and agree to the Terms and Privacy Policy.`,
      values,
    };
  }

  if (!/^[a-z0-9_]{3,24}$/.test(username)) {
    return {
      error:
        "Username must be 3–24 characters: lowercase letters, numbers, and underscores.",
      values,
    };
  }

  // Say so now rather than quietly handing out "name_1" (the database still
  // picks a free name if two people race for the same one).
  const { data: taken } = await supabase
    .from("profiles")
    .select("id")
    .eq("username", username)
    .maybeSingle();
  if (taken) {
    return { error: "That username is taken. Try another one.", values };
  }

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { username, display_name: username } },
  });

  if (error) return { error: error.message, values };

  if (!data.session) {
    return { message: "Check your email to confirm your account, then log in." };
  }

  // They ticked the box a moment ago; the database stamps the time. (People
  // who confirm by email or use Discord are recorded when they finish setup.)
  if (SIGNUP_AGREEMENT) await supabase.rpc("accept_terms", { p_version: TERMS_VERSION });

  revalidatePath("/", "layout");
  redirect(next ? `/onboarding?next=${encodeURIComponent(next)}` : "/onboarding");
}

export async function logout() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  revalidatePath("/", "layout");
  redirect("/login");
}
