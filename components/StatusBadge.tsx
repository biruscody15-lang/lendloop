"use client";

import { formatReminderLabel } from "@/lib/errors";

export type LoanStatus = "pending" | "accepted" | "rejected" | "returned";

const STATUS_STYLES: Record<LoanStatus, string> = {
  pending:
    "bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800",
  accepted:
    "bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800",
  rejected:
    "bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800",
  returned:
    "bg-zinc-100 text-zinc-700 border-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700",
};

const STATUS_LABELS: Record<LoanStatus, string> = {
  pending: "Pending",
  accepted: "Accepted",
  rejected: "Rejected",
  returned: "Returned",
};

export function StatusBadge({ status }: { status: LoanStatus }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${STATUS_STYLES[status]}`}
    >
      {STATUS_LABELS[status]}
    </span>
  );
}

export function TrustedBadge() {
  return (
    <span className="inline-flex items-center rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-xs font-medium text-sky-700 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300">
      Trusted Lender
    </span>
  );
}

export type ToolAvailability = "available" | "on_loan";

export function AvailabilityBadge({
  availability,
}: {
  availability: ToolAvailability;
}) {
  const isAvailable = availability === "available";
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${
        isAvailable
          ? "border-emerald-200 bg-emerald-100 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
          : "border-amber-200 bg-amber-100 text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
      }`}
    >
      {isAvailable ? "Available" : "On loan"}
    </span>
  );
}

export function ReminderLabel({
  lastReminderDate,
}: {
  lastReminderDate?: string;
}) {
  if (!lastReminderDate) {
    return null;
  }
  return (
    <span className="text-xs font-medium text-amber-700 dark:text-amber-400">
      {formatReminderLabel(lastReminderDate)}
    </span>
  );
}
