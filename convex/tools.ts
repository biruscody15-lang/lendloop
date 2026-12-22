import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalMutation, mutation, query } from "./_generated/server";
import type { QueryCtx } from "./_generated/server";
import {
  requireCurrentUser,
  requireNonEmptyString,
  requireOwner,
  requireOwnerOrAdmin,
} from "./model/auth";

const MAX_TOOLS_PAGE = 100;
const DELETE_LOANS_BATCH = 200;

const publicToolValidator = v.object({
  name: v.string(),
  category: v.string(),
});

const toolAvailabilityValidator = v.union(
  v.literal("available"),
  v.literal("on_loan"),
);

const toolWithOwnerValidator = v.object({
  _id: v.id("tools"),
  _creationTime: v.number(),
  ownerId: v.id("users"),
  ownerName: v.string(),
  ownerTrustedLender: v.boolean(),
  name: v.string(),
  category: v.string(),
  condition: v.string(),
  description: v.string(),
  availability: toolAvailabilityValidator,
});

async function isToolOnLoan(
  ctx: QueryCtx,
  toolId: Id<"tools">,
): Promise<boolean> {
  const acceptedLoan = await ctx.db
    .query("loans")
    .withIndex("by_tool_status_end", (q) =>
      q.eq("toolId", toolId).eq("status", "accepted"),
    )
    .first();
  return acceptedLoan !== null;
}

const ownToolValidator = v.object({
  _id: v.id("tools"),
  _creationTime: v.number(),
  ownerId: v.id("users"),
  name: v.string(),
  category: v.string(),
  condition: v.string(),
  description: v.string(),
});

export const listPublic = query({
  args: {},
  returns: v.array(publicToolValidator),
  handler: async (ctx) => {
    const tools = await ctx.db.query("tools").order("desc").take(MAX_TOOLS_PAGE);
    const availableTools = [];
    for (const tool of tools) {
      const onLoan = await isToolOnLoan(ctx, tool._id);
      if (!onLoan) {
        availableTools.push({
          name: tool.name,
          category: tool.category,
        });
      }
    }
    return availableTools;
  },
});

export const listAll = query({
  args: {
    category: v.optional(v.string()),
  },
  returns: v.array(toolWithOwnerValidator),
  handler: async (ctx, args) => {
    await requireCurrentUser(ctx);

    const normalizedCategory = args.category?.trim();
    const tools =
      normalizedCategory && normalizedCategory.length > 0
        ? await ctx.db
            .query("tools")
            .withIndex("by_category", (q) => q.eq("category", normalizedCategory))
            .order("desc")
            .take(MAX_TOOLS_PAGE)
        : await ctx.db.query("tools").order("desc").take(MAX_TOOLS_PAGE);

    const ownerCache = new Map<Id<"users">, { name: string; trustedLender: boolean }>();
    const results = [];
    for (const tool of tools) {
      let ownerInfo = ownerCache.get(tool.ownerId);
      if (ownerInfo === undefined) {
        const owner = await ctx.db.get("users", tool.ownerId);
        ownerInfo = {
          name: owner?.name ?? "Unknown",
          trustedLender: owner?.trustedLender ?? false,
        };
        ownerCache.set(tool.ownerId, ownerInfo);
      }
      const onLoan = await isToolOnLoan(ctx, tool._id);
      results.push({
        _id: tool._id,
        _creationTime: tool._creationTime,
        ownerId: tool.ownerId,
        ownerName: ownerInfo.name,
        ownerTrustedLender: ownerInfo.trustedLender,
        name: tool.name,
        category: tool.category,
        condition: tool.condition,
        description: tool.description,
        availability: onLoan ? ("on_loan" as const) : ("available" as const),
      });
    }

    return results;
  },
});

export const myListings = query({
  args: {},
  returns: v.array(ownToolValidator),
  handler: async (ctx) => {
    const user = await requireCurrentUser(ctx);
    const tools = await ctx.db
      .query("tools")
      .withIndex("by_owner", (q) => q.eq("ownerId", user._id))
      .order("desc")
      .take(MAX_TOOLS_PAGE);

    return tools.map((tool) => ({
      _id: tool._id,
      _creationTime: tool._creationTime,
      ownerId: tool.ownerId,
      name: tool.name,
      category: tool.category,
      condition: tool.condition,
      description: tool.description,
    }));
  },
});

export const create = mutation({
  args: {
    name: v.string(),
    category: v.string(),
    condition: v.string(),
    description: v.string(),
  },
  returns: v.id("tools"),
  handler: async (ctx, args) => {
    const user = await requireCurrentUser(ctx);

    const name = requireNonEmptyString(args.name, "name", 120);
    const category = requireNonEmptyString(args.category, "category", 60);
    const condition = requireNonEmptyString(args.condition, "condition", 60);
    const description = requireNonEmptyString(args.description, "description", 2000);

    return await ctx.db.insert("tools", {
      ownerId: user._id,
      name,
      category,
      condition,
      description,
    });
  },
});

export const update = mutation({
  args: {
    toolId: v.id("tools"),
    name: v.optional(v.string()),
    category: v.optional(v.string()),
    condition: v.optional(v.string()),
    description: v.optional(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const user = await requireCurrentUser(ctx);
    const tool = await ctx.db.get("tools", args.toolId);
    if (tool === null) {
      throw new ConvexError("Tool not found");
    }

    requireOwner(user, tool.ownerId);

    const patch: {
      name?: string;
      category?: string;
      condition?: string;
      description?: string;
    } = {};

    if (args.name !== undefined) {
      patch.name = requireNonEmptyString(args.name, "name", 120);
    }
    if (args.category !== undefined) {
      patch.category = requireNonEmptyString(args.category, "category", 60);
    }
    if (args.condition !== undefined) {
      patch.condition = requireNonEmptyString(args.condition, "condition", 60);
    }
    if (args.description !== undefined) {
      patch.description = requireNonEmptyString(args.description, "description", 2000);
    }

    if (Object.keys(patch).length > 0) {
      await ctx.db.patch("tools", args.toolId, patch);
    }

    return null;
  },
});

export const remove = mutation({
  args: {
    toolId: v.id("tools"),
  },
  returns: v.object({
    deletedToolId: v.id("tools"),
    deletedLoansCount: v.number(),
    cleanupScheduled: v.boolean(),
  }),
  handler: async (ctx, args) => {
    const user = await requireCurrentUser(ctx);
    const tool = await ctx.db.get("tools", args.toolId);
    if (tool === null) {
      throw new ConvexError("Tool not found");
    }

    requireOwnerOrAdmin(user, tool.ownerId);

    if (user.role !== "admin") {
      const activeLoan = await ctx.db
        .query("loans")
        .withIndex("by_tool_status_end", (q) =>
          q.eq("toolId", args.toolId).eq("status", "accepted"),
        )
        .first();
      if (activeLoan !== null) {
        throw new ConvexError(
          "Cannot delete a tool while it has an accepted loan. Mark the loan returned first.",
        );
      }
    }

    const linkedLoans = await ctx.db
      .query("loans")
      .withIndex("by_tool", (q) => q.eq("toolId", args.toolId))
      .take(DELETE_LOANS_BATCH);

    for (const loan of linkedLoans) {
      await ctx.db.delete("loans", loan._id);
    }

    const cleanupScheduled = linkedLoans.length === DELETE_LOANS_BATCH;
    if (cleanupScheduled) {
      await ctx.scheduler.runAfter(0, internal.tools.cleanupDeletedToolLoans, {
        toolId: args.toolId,
      });
    }

    await ctx.db.delete("tools", args.toolId);

    return {
      deletedToolId: args.toolId,
      deletedLoansCount: linkedLoans.length,
      cleanupScheduled,
    };
  },
});

export const cleanupDeletedToolLoans = internalMutation({
  args: {
    toolId: v.id("tools"),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const batch = await ctx.db
      .query("loans")
      .withIndex("by_tool", (q) => q.eq("toolId", args.toolId))
      .take(DELETE_LOANS_BATCH);

    for (const loan of batch) {
      await ctx.db.delete("loans", loan._id);
    }

    if (batch.length === DELETE_LOANS_BATCH) {
      await ctx.scheduler.runAfter(0, internal.tools.cleanupDeletedToolLoans, {
        toolId: args.toolId,
      });
    }

    return null;
  },
});
