"use client";

import { FormEvent, useMemo, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { getErrorMessage, getTodayIsoDate } from "@/lib/errors";
import { AvailabilityBadge, TrustedBadge } from "./StatusBadge";

type Props = {
  currentUserId: Id<"users">;
  onError: (message: string) => void;
  onSuccess: (message: string) => void;
};

export function AllToolsTab({ currentUserId, onError, onSuccess }: Props) {
  const [selectedCategory, setSelectedCategory] = useState("");
  const [requestingToolId, setRequestingToolId] = useState<Id<"tools"> | null>(
    null,
  );
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const allToolsForCategories = useQuery(api.tools.listAll, {});
  const tools = useQuery(
    api.tools.listAll,
    selectedCategory ? { category: selectedCategory } : {},
  );
  const requestLoan = useMutation(api.loans.request);

  const categories = useMemo(() => {
    if (!allToolsForCategories) return [];
    return Array.from(
      new Set(allToolsForCategories.map((tool) => tool.category)),
    ).sort((a, b) => a.localeCompare(b));
  }, [allToolsForCategories]);

  const today = getTodayIsoDate();

  function openRequestForm(toolId: Id<"tools">) {
    setRequestingToolId(toolId);
    setStartDate(today);
    setEndDate(today);
  }

  async function handleRequestSubmit(
    event: FormEvent<HTMLFormElement>,
    toolId: Id<"tools">,
  ) {
    event.preventDefault();
    setSubmitting(true);
    onError("");
    try {
      await requestLoan({ toolId, startDate, endDate });
      setRequestingToolId(null);
      setStartDate("");
      setEndDate("");
      onSuccess("Loan request sent!");
    } catch (err) {
      onError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold">All tools</h2>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Browse tools shared by the community and request to borrow.
          </p>
        </div>

        <label className="flex items-center gap-2 text-sm">
          <span className="text-zinc-500 dark:text-zinc-400">Category</span>
          <select
            value={selectedCategory}
            onChange={(event) => setSelectedCategory(event.target.value)}
            className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
          >
            <option value="">All categories</option>
            {categories.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>
        </label>
      </div>

      {tools === undefined ? (
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          Loading tools...
        </p>
      ) : tools.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-300 bg-white p-8 text-center text-sm text-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400">
          No tools found{selectedCategory ? ` in "${selectedCategory}"` : ""}.
        </div>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {tools.map((tool) => {
            const isOwnTool = tool.ownerId === currentUserId;
            const isRequesting = requestingToolId === tool._id;

            return (
              <li
                key={tool._id}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900"
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <h3 className="font-semibold text-zinc-900 dark:text-zinc-100">
                      {tool.name}
                    </h3>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <AvailabilityBadge availability={tool.availability} />
                      <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-xs font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                        {tool.category}
                      </span>
                    </div>
                  </div>

                  <p className="text-sm text-zinc-600 dark:text-zinc-400">
                    {tool.description}
                  </p>

                  <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-zinc-500 dark:text-zinc-400">
                    <span>
                      Condition:{" "}
                      <strong className="font-medium text-zinc-700 dark:text-zinc-300">
                        {tool.condition}
                      </strong>
                    </span>
                    <span>•</span>
                    <span>Owner: {tool.ownerName}</span>
                    {tool.ownerTrustedLender && <TrustedBadge />}
                  </div>
                </div>

                {isOwnTool ? (
                  <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                    This is your listing.
                  </p>
                ) : isRequesting ? (
                  <form
                    onSubmit={(event) => handleRequestSubmit(event, tool._id)}
                    className="space-y-3 border-t border-zinc-200 pt-3 dark:border-zinc-800"
                  >
                    <div className="grid grid-cols-2 gap-3">
                      <label className="flex flex-col gap-1 text-xs font-medium text-zinc-600 dark:text-zinc-400">
                        Start date
                        <input
                          type="date"
                          required
                          min={today}
                          value={startDate}
                          onChange={(event) => setStartDate(event.target.value)}
                          className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                        />
                      </label>
                      <label className="flex flex-col gap-1 text-xs font-medium text-zinc-600 dark:text-zinc-400">
                        End date
                        <input
                          type="date"
                          required
                          min={startDate || today}
                          value={endDate}
                          onChange={(event) => setEndDate(event.target.value)}
                          className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                        />
                      </label>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="submit"
                        disabled={submitting}
                        className="cursor-pointer rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-700 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
                      >
                        {submitting ? "Sending..." : "Send request"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setRequestingToolId(null)}
                        className="cursor-pointer rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                ) : (
                  <button
                    type="button"
                    onClick={() => openRequestForm(tool._id)}
                    className="w-fit cursor-pointer rounded-lg bg-zinc-900 px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
                  >
                    Request to borrow
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
