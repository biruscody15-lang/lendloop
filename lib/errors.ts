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
