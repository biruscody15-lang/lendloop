import { ConvexError } from "convex/values";

export function getErrorMessage(error: unknown): string {
  if (error instanceof ConvexError) {
    if (typeof error.data === "string") {
      return error.data;
    }
    if (
      error.data &&
      typeof error.data === "object" &&
      "message" in error.data &&
      typeof (error.data as { message: unknown }).message === "string"
    ) {
      return (error.data as { message: string }).message;
    }
    return "Request failed. Please check your input and try again.";
  }

  if (error instanceof Error && error.message) {
    return error.message;
  }

  return "An unexpected error occurred.";
}

export function getTodayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function formatReminderLabel(reminderDate: string): string {
  const todayUtc = getTodayIsoDate();
  const [remYear, remMonth, remDay] = reminderDate.split("-").map(Number);
  const [nowYear, nowMonth, nowDay] = todayUtc.split("-").map(Number);
  const remMs = Date.UTC(remYear, remMonth - 1, remDay);
  const nowMs = Date.UTC(nowYear, nowMonth - 1, nowDay);
  const diffDays = Math.floor((nowMs - remMs) / 86_400_000);

  if (diffDays <= 0) {
    return "Reminder sent today";
  }
  if (diffDays === 1) {
    return "Reminder sent 1 day ago";
  }
  return `Reminder sent ${diffDays} days ago`;
}
