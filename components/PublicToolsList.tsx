"use client";

import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";

export function PublicToolsList() {
  const tools = useQuery(api.tools.listPublic);

  return (
    <section className="w-full max-w-2xl text-left">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-sm font-semibold tracking-wide text-zinc-500 uppercase dark:text-zinc-400">
          Available in the community
        </h2>
        {tools !== undefined && tools.length > 0 && (
          <span className="text-xs text-zinc-500 dark:text-zinc-400">
            {tools.length} {tools.length === 1 ? "tool" : "tools"}
          </span>
        )}
      </div>

      {tools === undefined ? (
        <p className="rounded-2xl border border-zinc-200 bg-white p-6 text-center text-sm text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
          Loading tools...
        </p>
      ) : tools.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-zinc-300 bg-white p-6 text-center text-sm text-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400">
          No tools listed yet. Sign in to add the first one!
        </p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {tools.map((tool, index) => (
            <li
              key={`${tool.name}-${tool.category}-${index}`}
              className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white px-4 py-3 shadow-xs dark:border-zinc-800 dark:bg-zinc-900"
            >
              <span className="font-medium text-zinc-900 dark:text-zinc-100">
                {tool.name}
              </span>
              <span className="shrink-0 rounded-full bg-zinc-100 px-2.5 py-0.5 text-xs font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                {tool.category}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
