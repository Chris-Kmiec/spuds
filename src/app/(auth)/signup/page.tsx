"use client";

import { MINIMUM_AGE, SIGNUP_AGREEMENT } from "@/lib/legal-status";
import { Logo } from "@/components/brand";
import { signup, type AuthState } from "../actions";
import { DiscordButton } from "../discord-button";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useActionState } from "react";

function SignupForm() {
  // Set when someone arrives from a shared party link, so they land back on it.
  const next = useSearchParams().get("next");
  const [state, action, pending] = useActionState<AuthState, FormData>(
    signup,
    {}
  );

  return (
    <Card className="w-full max-w-sm p-8">
      <Link href="/" aria-label="Spuds home">
        <Logo markClassName="size-10" />
      </Link>
      <h1 className="mt-6 text-2xl font-extrabold">Join the party</h1>

      <div className="mt-6">
        <DiscordButton label="Sign up with Discord" next={next} />
        {SIGNUP_AGREEMENT && (
          <p className="mt-2 text-xs text-soil-800/70">
            By continuing with Discord you confirm you&apos;re {MINIMUM_AGE} or
            older and agree to the <LegalLink href="/terms">Terms</LegalLink>{" "}
            and <LegalLink href="/privacy">Privacy Policy</LegalLink>.
          </p>
        )}
      </div>

      <div className="my-5 flex items-center gap-3 text-xs text-soil-800/70">
        <span className="h-px flex-1 bg-soil-800/10" />
        or
        <span className="h-px flex-1 bg-soil-800/10" />
      </div>

      <form action={action} className="space-y-4">
        <input type="hidden" name="next" value={next ?? ""} />
        <Field label="Username" hint="Lowercase letters, numbers and underscores.">
          <Input
            name="username"
            autoComplete="username"
            placeholder="couch_carl"
            required
            minLength={3}
            maxLength={24}
            defaultValue={state.values?.username}
          />
        </Field>
        <Field label="Email">
          <Input
            name="email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            required
            defaultValue={state.values?.email}
          />
        </Field>
        <Field label="Password" hint="8 or more characters.">
          <Input
            name="password"
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
          />
        </Field>
        {SIGNUP_AGREEMENT && (
          <label className="flex items-start gap-3 text-sm text-soil-800/70">
            <input
              type="checkbox"
              name="agree"
              required
              className="mt-0.5 size-5 shrink-0 accent-spud-400"
            />
            <span>
              I&apos;m {MINIMUM_AGE} or older and agree to the{" "}
              <LegalLink href="/terms">Terms</LegalLink> and{" "}
              <LegalLink href="/privacy">Privacy Policy</LegalLink>.
            </span>
          </label>
        )}
        {state.error && (
          <p className="text-sm font-medium text-red-500">{state.error}</p>
        )}
        {state.message && (
          <p className="text-sm font-medium text-sprout-600">
            {state.message}
          </p>
        )}
        <Button type="submit" className="w-full" disabled={pending}>
          {pending ? "Creating account…" : "Create account"}
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-soil-800/70">
        Already have an account?{" "}
        <Link
          href={next ? `/login?next=${encodeURIComponent(next)}` : "/login"}
          className="font-semibold text-spud-500"
        >
          Log in
        </Link>
      </p>
    </Card>
  );
}

export default function SignupPage() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-cream-100 p-4">
      <Suspense>
        <SignupForm />
      </Suspense>
    </main>
  );
}

/** Opens in a new tab so a half-filled form isn't lost. */
function LegalLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener" className="font-semibold text-spud-500 underline">
      {children}
    </a>
  );
}
