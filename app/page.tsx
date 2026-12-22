"use client";

import { SignInButton, UserButton } from "@clerk/nextjs";
import {
  Authenticated,
  AuthLoading,
  Unauthenticated,
  useQuery,
} from "convex/react";
import { api } from "../convex/_generated/api";

export default function Home() {
  return (
    <div className="flex min-h-full flex-1 flex-col bg-zinc-50 font-sans text-zinc-900 dark:bg-zinc-950 dark:text-zinc-50">
      <header className="flex items-center justify-between border-b border-zinc-200 px-6 py-4 dark:border-zinc-800">
        <span className="text-lg font-semibold tracking-tight">LendLoop</span>
        <div>
          <Authenticated>
            <UserButton />
          </Authenticated>
        </div>
      </header>

      <main className="flex flex-1 flex-col items-center justify-center px-6 py-16">
        <div className="flex w-full max-w-xl flex-col items-center gap-6 text-center">
          <h1 className="text-5xl font-bold tracking-tight sm:text-6xl">
            LendLoop
          </h1>
          <p className="max-w-md text-lg leading-relaxed text-zinc-600 dark:text-zinc-400">
            Borrow what you need, lend what you love.
          </p>

          <AuthLoading>
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              Checking your session...
            </p>
          </AuthLoading>

          <Unauthenticated>
            <SignInButton mode="modal">
              <button
                type="button"
                className="cursor-pointer rounded-full bg-zinc-900 px-6 py-3 text-sm font-medium text-white transition-colors hover:bg-zinc-700 dark:bg-zinc-50 dark:text-zinc-900 dark:hover:bg-zinc-200"
              >
                Sign in to lend or borrow
              </button>
            </SignInButton>
          </Unauthenticated>

          <Authenticated>
            <IdentityCard />
          </Authenticated>
        </div>
      </main>
    </div>
  );
}

function IdentityCard() {
  const identity = useQuery(api.users.getCurrentIdentity);

  if (identity === undefined) {
    return (
      <p className="text-sm text-zinc-500 dark:text-zinc-400">
        Loading your Convex identity...
      </p>
    );
  }

  if (identity === null) {
    return (
      <p className="text-sm text-amber-600 dark:text-amber-400">
        Signed in with Clerk, but Convex did not receive a valid identity token.
      </p>
    );
  }

  return (
    <section className="w-full rounded-2xl border border-zinc-200 bg-white p-6 text-left shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
      <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
        Convex identity verified
      </h2>
      <dl className="mt-4 space-y-2 text-sm">
        <div className="flex flex-col gap-0.5 sm:flex-row sm:justify-between sm:gap-4">
          <dt className="text-zinc-500 dark:text-zinc-400">Name</dt>
          <dd className="font-medium break-all">
            {identity.name ?? "Not provided"}
          </dd>
        </div>
        <div className="flex flex-col gap-0.5 sm:flex-row sm:justify-between sm:gap-4">
          <dt className="text-zinc-500 dark:text-zinc-400">Email</dt>
          <dd className="font-medium break-all">
            {identity.email ?? "Not provided"}
          </dd>
        </div>
        <div className="flex flex-col gap-0.5 sm:flex-row sm:justify-between sm:gap-4">
          <dt className="text-zinc-500 dark:text-zinc-400">Subject</dt>
          <dd className="font-mono text-xs break-all">{identity.subject}</dd>
        </div>
        <div className="flex flex-col gap-0.5 sm:flex-row sm:justify-between sm:gap-4">
          <dt className="text-zinc-500 dark:text-zinc-400">Issuer</dt>
          <dd className="font-mono text-xs break-all">{identity.issuer}</dd>
        </div>
      </dl>
    </section>
  );
}
