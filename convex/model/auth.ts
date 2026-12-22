import { ConvexError } from "convex/values";
import type { UserIdentity } from "convex/server";
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";

type AuthCtx = QueryCtx | MutationCtx;

export async function requireIdentity(ctx: AuthCtx): Promise<UserIdentity> {
  const identity = await ctx.auth.getUserIdentity();
  if (identity === null) {
    throw new ConvexError("Unauthenticated");
  }
  return identity;
}

export async function requireCurrentUser(ctx: AuthCtx): Promise<Doc<"users">> {
  const identity = await requireIdentity(ctx);
  const user = await ctx.db
    .query("users")
    .withIndex("by_token", (q) => q.eq("tokenIdentifier", identity.tokenIdentifier))
    .unique();
  if (user === null) {
    throw new ConvexError("User profile not found. Please sync your account first.");
  }
  return user;
}

export async function requireAdmin(ctx: AuthCtx): Promise<Doc<"users">> {
  const user = await requireCurrentUser(ctx);
  if (user.role !== "admin") {
    throw new ConvexError("Forbidden: admin access required");
  }
  return user;
}

export function requireOwner(user: Doc<"users">, ownerId: Id<"users">): void {
  if (user._id !== ownerId) {
    throw new ConvexError("Forbidden: only the owner can perform this action");
  }
}

export function requireOwnerOrAdmin(user: Doc<"users">, ownerId: Id<"users">): void {
  if (user._id !== ownerId && user.role !== "admin") {
    throw new ConvexError("Forbidden: only the owner or an admin can perform this action");
  }
}

export function requireNonEmptyString(
  value: string,
  fieldName: string,
  maxLength: number,
): string {
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    throw new ConvexError(`${fieldName} cannot be empty`);
  }
  if (trimmed.length > maxLength) {
    throw new ConvexError(`${fieldName} must be at most ${maxLength} characters`);
  }
  return trimmed;
}
