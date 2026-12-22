"use client";

import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { getErrorMessage } from "@/lib/errors";
import { ReminderLabel, StatusBadge, TrustedBadge } from "./StatusBadge";

type Props = {
  onError: (message: string) => void;
  onSuccess: (message: string) => void;
};

export function AdminTab({ onError, onSuccess }: Props) {
  const allLoans = useQuery(api.loans.listAll);
  const allTools = useQuery(api.tools.listAll, {});
  const users = useQuery(api.users.listForAdmin);

  const removeTool = useMutation(api.tools.remove);
  const setTrustedLender = useMutation(api.users.setTrustedLender);

  const [confirmDeleteId, setConfirmDeleteId] = useState<Id<"tools"> | null>(
    null,
  );
  const [busyToolId, setBusyToolId] = useState<Id<"tools"> | null>(null);
  const [busyUserId, setBusyUserId] = useState<Id<"users"> | null>(null);

  async function handleDeleteTool(toolId: Id<"tools">) {
    setBusyToolId(toolId);
    onError("");
    try {
      const result = await removeTool({ toolId });
      setConfirmDeleteId(null);
      onSuccess(
        `Listing deleted (${result.deletedLoansCount} linked ${
          result.deletedLoansCount === 1 ? "loan" : "loans"
        } removed).`,
      );
    } catch (err) {
      onError(getErrorMessage(err));
    } finally {
      setBusyToolId(null);
    }
  }

  async function handleToggleTrusted(
    userId: Id<"users">,
    nextValue: boolean,
  ) {
    setBusyUserId(userId);
    onError("");
    try {
      await setTrustedLender({ userId, trustedLender: nextValue });
      onSuccess(
        nextValue
          ? "User marked as Trusted Lender."
          : "Trusted Lender status removed.",
      );
    } catch (err) {
      onError(getErrorMessage(err));
    } finally {
      setBusyUserId(null);
    }
  }

  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <div>
          <h2 className="text-lg font-semibold">All loans</h2>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Admin overview of all loan records (no emails exposed).
          </p>
        </div>

        {allLoans === undefined ? (
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Loading loans...
          </p>
        ) : allLoans.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-zinc-300 bg-white p-6 text-center text-sm text-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400">
            No loans yet.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
            <table className="w-full min-w-[600px] text-left text-sm">
              <thead className="border-b border-zinc-200 text-xs text-zinc-500 uppercase dark:border-zinc-800 dark:text-zinc-400">
                <tr>
                  <th className="px-4 py-3 font-medium">Tool</th>
                  <th className="px-4 py-3 font-medium">Borrower</th>
                  <th className="px-4 py-3 font-medium">Owner</th>
                  <th className="px-4 py-3 font-medium">Dates</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {allLoans.map((loan) => (
                  <tr key={loan._id}>
                    <td className="px-4 py-3 font-medium">{loan.toolName}</td>
                    <td className="px-4 py-3 text-zinc-600 dark:text-zinc-400">
                      {loan.borrowerName}
                    </td>
                    <td className="px-4 py-3 text-zinc-600 dark:text-zinc-400">
                      {loan.ownerName}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-zinc-600 dark:text-zinc-400">
                      {loan.startDate} → {loan.endDate}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col items-start gap-1">
                        <StatusBadge status={loan.status} />
                        <ReminderLabel lastReminderDate={loan.lastReminderDate} />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="space-y-3">
        <div>
          <h2 className="text-lg font-semibold">Moderate listings</h2>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Admins can delete any listing, including ones with active loans.
          </p>
        </div>

        {allTools === undefined ? (
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Loading listings...
          </p>
        ) : allTools.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-zinc-300 bg-white p-6 text-center text-sm text-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400">
            No listings available.
          </p>
        ) : (
          <ul className="space-y-2">
            {allTools.map((tool) => {
              const isConfirming = confirmDeleteId === tool._id;
              const isBusy = busyToolId === tool._id;

              return (
                <li
                  key={tool._id}
                  className="flex flex-col gap-3 rounded-xl border border-zinc-200 bg-white px-4 py-3 sm:flex-row sm:items-center sm:justify-between dark:border-zinc-800 dark:bg-zinc-900"
                >
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-medium">{tool.name}</span>
                    <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-xs text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                      {tool.category}
                    </span>
                    <span className="text-xs text-zinc-500 dark:text-zinc-400">
                      Owner: {tool.ownerName}
                    </span>
                  </div>

                  <div className="flex shrink-0 gap-2">
                    {isConfirming ? (
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleDeleteTool(tool._id)}
                          className="cursor-pointer rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-700 disabled:opacity-50"
                        >
                          {isBusy ? "Deleting..." : "Confirm delete"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="cursor-pointer rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(tool._id)}
                        className="cursor-pointer rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 dark:border-rose-900 dark:text-rose-400 dark:hover:bg-rose-950/50"
                      >
                        Delete
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="space-y-3">
        <div>
          <h2 className="text-lg font-semibold">Users &amp; Trusted Lenders</h2>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Manage Trusted Lender badges without viewing user emails.
          </p>
        </div>

        {users === undefined ? (
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Loading users...
          </p>
        ) : users.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-zinc-300 bg-white p-6 text-center text-sm text-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400">
            No users found.
          </p>
        ) : (
          <ul className="space-y-2">
            {users.map((user) => {
              const isBusy = busyUserId === user._id;

              return (
                <li
                  key={user._id}
                  className="flex flex-col gap-3 rounded-xl border border-zinc-200 bg-white px-4 py-3 sm:flex-row sm:items-center sm:justify-between dark:border-zinc-800 dark:bg-zinc-900"
                >
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-medium">{user.name}</span>
                    <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-xs text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                      {user.role}
                    </span>
                    {user.trustedLender && <TrustedBadge />}
                  </div>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() =>
                      handleToggleTrusted(user._id, !user.trustedLender)
                    }
                    className={`w-fit cursor-pointer rounded-lg px-3 py-1.5 text-xs font-medium disabled:opacity-50 ${
                      user.trustedLender
                        ? "border border-zinc-300 hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
                        : "bg-sky-600 text-white hover:bg-sky-700"
                    }`}
                  >
                    {isBusy
                      ? "Updating..."
                      : user.trustedLender
                        ? "Remove Trusted Lender"
                        : "Mark Trusted Lender"}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
