"use client";

import { SignInButton, UserButton } from "@clerk/nextjs";
import { Authenticated, AuthLoading, Unauthenticated } from "convex/react";
import { LendLoopApp } from "@/components/LendLoopApp";
import { PublicToolsList } from "@/components/PublicToolsList";

export default function Home() {
  return (
    <div className="flex min-h-full flex-1 flex-col bg-zinc-50 font-sans text-zinc-900 dark:bg-zinc-950 dark:text-zinc-50">
      <header className="flex items-center justify-between border-b border-zinc-200 px-4 py-4 sm:px-6 dark:border-zinc-800">
        <span className="text-lg font-semibold tracking-tight">LendLoop</span>
        <div className="flex items-center gap-3">
          <Authenticated>
            <UserButton />
          </Authenticated>
        </div>
      </header>

      <main className="flex flex-1 flex-col px-4 py-10 sm:px-6 sm:py-14">
        <AuthLoading>
          <p className="m-auto text-sm text-zinc-500 dark:text-zinc-400">
            Checking your session...
          </p>
        </AuthLoading>

        <Unauthenticated>
          <div className="mx-auto flex w-full max-w-2xl flex-col items-center gap-12 text-center">
            <div className="flex flex-col items-center gap-6">
              <h1 className="text-5xl font-bold tracking-tight sm:text-6xl">
                LendLoop
              </h1>
              <p className="max-w-md text-lg leading-relaxed text-zinc-600 dark:text-zinc-400">
                Borrow what you need, lend what you love.
              </p>
              <SignInButton mode="modal">
                <button
                  type="button"
                  className="cursor-pointer rounded-full bg-zinc-900 px-6 py-3 text-sm font-medium text-white transition-colors hover:bg-zinc-700 dark:bg-zinc-50 dark:text-zinc-900 dark:hover:bg-zinc-200"
                >
                  Sign in to lend or borrow
                </button>
              </SignInButton>
            </div>

            <PublicToolsList />
          </div>
        </Unauthenticated>

        <Authenticated>
          <LendLoopApp />
        </Authenticated>
      </main>
    </div>
  );
}
