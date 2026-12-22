"use client";

import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { getErrorMessage } from "@/lib/errors";
import { ReminderLabel, StatusBadge } from "./StatusBadge";

type Props = {
  onError: (message: string) => void;
  onSuccess: (message: string) => void;
};

export function IncomingRequestsTab({ onError, onSuccess }: Props) {
  const requests = useQuery(api.loans.incomingRequests);
  const acceptLoan = useMutation(api.loans.accept);
  const rejectLoan = useMutation(api.loans.reject);
  const markReturned = useMutation(api.loans.markReturned);
  const [busyLoanId, setBusyLoanId] = useState<Id<"loans"> | null>(null);

  async function runAction(
    loanId: Id<"loans">,
    action: () => Promise<null>,
    successMessage: string,
  ) {
    setBusyLoanId(loanId);
    onError("");
    try {
      await action();
      onSuccess(successMessage);
    } catch (err) {
      onError(getErrorMessage(err));
    } finally {
      setBusyLoanId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold">Incoming requests</h2>
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          Review borrow requests for your tools and mark active loans returned.
        </p>
      </div>

      {requests === undefined ? (
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          Loading incoming requests...
        </p>
      ) : requests.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-300 bg-white p-8 text-center text-sm text-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400">
          No incoming requests yet.
        </div>
      ) : (
        <ul className="space-y-3">
          {requests.map((loan) => {
            const isBusy = busyLoanId === loan._id;

            return (
              <li
                key={loan._id}
                className="flex flex-col gap-4 rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between dark:border-zinc-800 dark:bg-zinc-900"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                      {loan.toolName}
                    </span>
                    <StatusBadge status={loan.status} />
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-sm text-zinc-600 dark:text-zinc-400">
                    <span>Borrower: {loan.borrowerName}</span>
                    <span>•</span>
                    <span className="font-mono text-xs">
                      {loan.startDate} → {loan.endDate}
                    </span>
                  </div>
                  <ReminderLabel lastReminderDate={loan.lastReminderDate} />
                </div>

                <div className="flex shrink-0 flex-wrap gap-2">
                  {loan.status === "pending" && (
                    <>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          runAction(
                            loan._id,
                            () => acceptLoan({ loanId: loan._id }),
                            "Loan request accepted.",
                          )
                        }
                        className="cursor-pointer rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                      >
                        Accept
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          runAction(
                            loan._id,
                            () => rejectLoan({ loanId: loan._id }),
                            "Loan request rejected.",
                          )
                        }
                        className="cursor-pointer rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-50 dark:border-rose-900 dark:text-rose-400 dark:hover:bg-rose-950/50"
                      >
                        Reject
                      </button>
                    </>
                  )}
                  {loan.status === "accepted" && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        runAction(
                          loan._id,
                          () => markReturned({ loanId: loan._id }),
                          "Loan marked as returned.",
                        )
                      }
                      className="cursor-pointer rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-700 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
                    >
                      Mark returned
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
