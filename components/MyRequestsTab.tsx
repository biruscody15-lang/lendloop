"use client";

import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { ReminderLabel, StatusBadge, TrustedBadge } from "./StatusBadge";

export function MyRequestsTab() {
  const requests = useQuery(api.loans.myRequests);

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold">My requests</h2>
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          Track the status of tools you have requested to borrow.
        </p>
      </div>

      {requests === undefined ? (
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          Loading your requests...
        </p>
      ) : requests.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-300 bg-white p-8 text-center text-sm text-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400">
          You haven&apos;t requested any tools yet.
        </div>
      ) : (
        <ul className="space-y-3">
          {requests.map((loan) => (
            <li
              key={loan._id}
              className="flex flex-col gap-3 rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between dark:border-zinc-800 dark:bg-zinc-900"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                    {loan.toolName}
                  </span>
                  <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-xs font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                    {loan.toolCategory}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-sm text-zinc-600 dark:text-zinc-400">
                  <span>Owner: {loan.ownerName}</span>
                  {loan.ownerTrustedLender && <TrustedBadge />}
                  <span>•</span>
                  <span className="font-mono text-xs">
                    {loan.startDate} → {loan.endDate}
                  </span>
                </div>
                <ReminderLabel lastReminderDate={loan.lastReminderDate} />
              </div>
              <div className="shrink-0">
                <StatusBadge status={loan.status} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
