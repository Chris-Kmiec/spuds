"use client";

import { Logo } from "@/components/brand";
import { login, type AuthState } from "../actions";
import { DiscordButton } from "../discord-button";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useActionState } from "react";

function LoginForm() {
  const search = useSearchParams();
  const next = search.get("next");
  const [state, action, pending] = useActionState<AuthState, FormData>(
    login,
    {}
  );

  return (
    <Card className="w-full max-w-sm p-8">
      <Link href="/" aria-label="Spuds home">
        <Logo markClassName="size-10" />
      </Link>
      <h1 className="mt-6 text-2xl font-extrabold">Welcome back</h1>

      <div className="mt-6">
        <DiscordButton label="Continue with Discord" next={next} />
      </div>

      <div className="my-5 flex items-center gap-3 text-xs text-soil-800/70">
        <span className="h-px flex-1 bg-soil-800/10" />
        or
        <span className="h-px flex-1 bg-soil-800/10" />
      </div>

      <form action={action} className="space-y-4">
        <input type="hidden" name="next" value={next ?? ""} />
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
        <Field label="Password">
          <Input name="password" type="password" autoComplete="current-password" required />
        </Field>
        {state.error && (
          <p className="text-sm font-medium text-red-500">{state.error}</p>
        )}
        <Button type="submit" className="w-full" disabled={pending}>
          {pending ? "Logging in…" : "Log in"}
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-soil-800/70">
        New to Spuds?{" "}
        <Link
          href={next ? `/signup?next=${encodeURIComponent(next)}` : "/signup"}
          className="font-semibold text-spud-500"
        >
          Create an account
        </Link>
      </p>
    </Card>
  );
}

export default function LoginPage() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-cream-100 p-4">
      <Suspense>
        <LoginForm />
      </Suspense>
    </main>
  );
}
