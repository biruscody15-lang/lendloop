import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requireAdmin, requireCurrentUser, requireIdentity } from "./model/auth";
import { userRoleValidator } from "./schema";

const userProfileValidator = v.object({
  _id: v.id("users"),
  name: v.string(),
  email: v.string(),
  role: userRoleValidator,
  trustedLender: v.boolean(),
});

export const getCurrentIdentity = query({
  args: {},
  returns: v.union(
    v.null(),
    v.object({
      tokenIdentifier: v.string(),
      subject: v.string(),
      issuer: v.string(),
      name: v.optional(v.string()),
      email: v.optional(v.string()),
      pictureUrl: v.optional(v.string()),
    }),
  ),
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (identity === null) {
      return null;
    }
    return {
      tokenIdentifier: identity.tokenIdentifier,
      subject: identity.subject,
      issuer: identity.issuer,
      name: identity.name,
      email: identity.email,
      pictureUrl: identity.pictureUrl,
    };
  },
});

export const getMe = query({
  args: {},
  returns: v.union(v.null(), userProfileValidator),
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (identity === null) {
      return null;
    }
    const user = await ctx.db
      .query("users")
      .withIndex("by_token", (q) => q.eq("tokenIdentifier", identity.tokenIdentifier))
      .unique();
    if (user === null) {
      return null;
    }
    return {
      _id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      trustedLender: user.trustedLender,
    };
  },
});

export const syncUser = mutation({
  args: {},
  returns: userProfileValidator,
  handler: async (ctx) => {
    const identity = await requireIdentity(ctx);
    const name = identity.name ?? identity.nickname ?? "Unknown";
    const email = identity.email ?? "";

    const existing = await ctx.db
      .query("users")
      .withIndex("by_token", (q) => q.eq("tokenIdentifier", identity.tokenIdentifier))
      .unique();

    if (existing !== null) {
      if (existing.name !== name || existing.email !== email) {
        await ctx.db.patch("users", existing._id, { name, email });
      }
      return {
        _id: existing._id,
        name,
        email,
        role: existing.role,
        trustedLender: existing.trustedLender,
      };
    }

    const userId = await ctx.db.insert("users", {
      tokenIdentifier: identity.tokenIdentifier,
      name,
      email,
      role: "user",
      trustedLender: false,
    });

    return {
      _id: userId,
      name,
      email,
      role: "user" as const,
      trustedLender: false,
    };
  },
});

export const setTrustedLender = mutation({
  args: {
    userId: v.id("users"),
    trustedLender: v.boolean(),
  },
  returns: v.object({
    _id: v.id("users"),
    name: v.string(),
    role: userRoleValidator,
    trustedLender: v.boolean(),
  }),
  handler: async (ctx, args) => {
    await requireAdmin(ctx);

    const target = await ctx.db.get("users", args.userId);
    if (target === null) {
      throw new ConvexError("User not found");
    }

    await ctx.db.patch("users", args.userId, {
      trustedLender: args.trustedLender,
    });

    return {
      _id: target._id,
      name: target.name,
      role: target.role,
      trustedLender: args.trustedLender,
    };
  },
});

export const getMyRole = query({
  args: {},
  returns: userRoleValidator,
  handler: async (ctx) => {
    const user = await requireCurrentUser(ctx);
    return user.role;
  },
});

const adminUserSummaryValidator = v.object({
  _id: v.id("users"),
  name: v.string(),
  role: userRoleValidator,
  trustedLender: v.boolean(),
});

export const listForAdmin = query({
  args: {},
  returns: v.array(adminUserSummaryValidator),
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const users = await ctx.db.query("users").order("desc").take(100);
    return users.map((user) => ({
      _id: user._id,
      name: user.name,
      role: user.role,
      trustedLender: user.trustedLender,
    }));
  },
});
