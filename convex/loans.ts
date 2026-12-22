import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query } from "./_generated/server";
import type { QueryCtx } from "./_generated/server";
import { requireAdmin, requireCurrentUser, requireOwner } from "./model/auth";
import { isValidIsoDate } from "./model/dates";
import { loanStatusValidator } from "./schema";

const MAX_LOANS_PAGE = 100;

const loanDetailsValidator = v.object({
  _id: v.id("loans"),
  _creationTime: v.number(),
  toolId: v.id("tools"),
  toolName: v.string(),
  toolCategory: v.string(),
  borrowerId: v.id("users"),
  borrowerName: v.string(),
  ownerId: v.id("users"),
  ownerName: v.string(),
  ownerTrustedLender: v.boolean(),
  startDate: v.string(),
  endDate: v.string(),
  status: loanStatusValidator,
  lastReminderDate: v.optional(v.string()),
});

function validateLoanDates(startDate: string, endDate: string): void {
  if (!isValidIsoDate(startDate) || !isValidIsoDate(endDate)) {
    throw new ConvexError("Dates must be valid calendar dates in YYYY-MM-DD format");
  }
  const todayUtc = new Date().toISOString().slice(0, 10);
  if (startDate < todayUtc) {
    throw new ConvexError("Start date cannot be in the past");
  }
  if (startDate > endDate) {
    throw new ConvexError("End date must be on or after start date");
  }
}

function datesOverlap(
  startA: string,
  endA: string,
  startB: string,
  endB: string,
): boolean {
  return startA <= endB && endA >= startB;
}

async function enrichLoans(ctx: QueryCtx, loans: Doc<"loans">[]) {
  const toolCache = new Map<Id<"tools">, { name: string; category: string }>();
  const userCache = new Map<Id<"users">, { name: string; trustedLender: boolean }>();

  const getUserInfo = async (userId: Id<"users">) => {
    let info = userCache.get(userId);
    if (info === undefined) {
      const user = await ctx.db.get("users", userId);
      info = {
        name: user?.name ?? "Unknown",
        trustedLender: user?.trustedLender ?? false,
      };
      userCache.set(userId, info);
    }
    return info;
  };

  const results = [];
  for (const loan of loans) {
    let toolInfo = toolCache.get(loan.toolId);
    if (toolInfo === undefined) {
      const tool = await ctx.db.get("tools", loan.toolId);
      toolInfo = {
        name: tool?.name ?? "Deleted tool",
        category: tool?.category ?? "Unknown",
      };
      toolCache.set(loan.toolId, toolInfo);
    }

    const [borrowerInfo, ownerInfo, latestReminder] = await Promise.all([
      getUserInfo(loan.borrowerId),
      getUserInfo(loan.ownerId),
      ctx.db
        .query("overdueReminders")
        .withIndex("by_loan_and_date", (q) => q.eq("loanId", loan._id))
        .order("desc")
        .first(),
    ]);

    results.push({
      _id: loan._id,
      _creationTime: loan._creationTime,
      toolId: loan.toolId,
      toolName: toolInfo.name,
      toolCategory: toolInfo.category,
      borrowerId: loan.borrowerId,
      borrowerName: borrowerInfo.name,
      ownerId: loan.ownerId,
      ownerName: ownerInfo.name,
      ownerTrustedLender: ownerInfo.trustedLender,
      startDate: loan.startDate,
      endDate: loan.endDate,
      status: loan.status,
      ...(latestReminder ? { lastReminderDate: latestReminder.reminderDate } : {}),
    });
  }

  return results;
}

export const request = mutation({
  args: {
    toolId: v.id("tools"),
    startDate: v.string(),
    endDate: v.string(),
  },
  returns: v.id("loans"),
  handler: async (ctx, args) => {
    const user = await requireCurrentUser(ctx);

    const tool = await ctx.db.get("tools", args.toolId);
    if (tool === null) {
      throw new ConvexError("Tool not found");
    }

    if (tool.ownerId === user._id) {
      throw new ConvexError("You cannot borrow your own tool");
    }

    validateLoanDates(args.startDate, args.endDate);

    const overlappingLoans = await ctx.db
      .query("loans")
      .withIndex("by_tool_status_end", (q) =>
        q
          .eq("toolId", args.toolId)
          .eq("status", "accepted")
          .gte("endDate", args.startDate),
      )
      .collect();

    const hasConflict = overlappingLoans.some((loan) =>
      datesOverlap(args.startDate, args.endDate, loan.startDate, loan.endDate),
    );
    if (hasConflict) {
      throw new ConvexError("These dates overlap with an existing accepted loan");
    }

    const loanId = await ctx.db.insert("loans", {
      toolId: tool._id,
      borrowerId: user._id,
      ownerId: tool.ownerId,
      startDate: args.startDate,
      endDate: args.endDate,
      status: "pending",
    });

    await ctx.scheduler.runAfter(0, internal.n8n.sendLoanNotification, {
      loanId,
      eventId: `loan:${loanId}:requested`,
      eventType: "loan.requested",
      attempt: 1,
    });

    return loanId;
  },
});

export const accept = mutation({
  args: {
    loanId: v.id("loans"),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const user = await requireCurrentUser(ctx);

    const loan = await ctx.db.get("loans", args.loanId);
    if (loan === null) {
      throw new ConvexError("Loan request not found");
    }

    requireOwner(user, loan.ownerId);

    if (loan.status !== "pending") {
      throw new ConvexError("Only pending loan requests can be accepted");
    }

    const overlappingLoans = await ctx.db
      .query("loans")
      .withIndex("by_tool_status_end", (q) =>
        q
          .eq("toolId", loan.toolId)
          .eq("status", "accepted")
          .gte("endDate", loan.startDate),
      )
      .collect();

    const hasConflict = overlappingLoans.some((existing) =>
      datesOverlap(loan.startDate, loan.endDate, existing.startDate, existing.endDate),
    );
    if (hasConflict) {
      throw new ConvexError("Cannot accept: dates overlap with another accepted loan");
    }

    await ctx.db.patch("loans", args.loanId, { status: "accepted" });
    await ctx.scheduler.runAfter(0, internal.n8n.sendLoanNotification, {
      loanId: args.loanId,
      eventId: `loan:${args.loanId}:accepted`,
      eventType: "loan.accepted",
      attempt: 1,
    });
    return null;
  },
});

export const reject = mutation({
  args: {
    loanId: v.id("loans"),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const user = await requireCurrentUser(ctx);

    const loan = await ctx.db.get("loans", args.loanId);
    if (loan === null) {
      throw new ConvexError("Loan request not found");
    }

    requireOwner(user, loan.ownerId);

    if (loan.status !== "pending") {
      throw new ConvexError("Only pending loan requests can be rejected");
    }

    await ctx.db.patch("loans", args.loanId, { status: "rejected" });
    await ctx.scheduler.runAfter(0, internal.n8n.sendLoanNotification, {
      loanId: args.loanId,
      eventId: `loan:${args.loanId}:rejected`,
      eventType: "loan.rejected",
      attempt: 1,
    });
    return null;
  },
});

export const markReturned = mutation({
  args: {
    loanId: v.id("loans"),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const user = await requireCurrentUser(ctx);

    const loan = await ctx.db.get("loans", args.loanId);
    if (loan === null) {
      throw new ConvexError("Loan not found");
    }

    requireOwner(user, loan.ownerId);

    if (loan.status !== "accepted") {
      throw new ConvexError("Only accepted loans can be marked as returned");
    }

    await ctx.db.patch("loans", args.loanId, { status: "returned" });
    await ctx.scheduler.runAfter(0, internal.n8n.sendLoanNotification, {
      loanId: args.loanId,
      eventId: `loan:${args.loanId}:returned`,
      eventType: "loan.returned",
      attempt: 1,
    });
    return null;
  },
});

export const myRequests = query({
  args: {},
  returns: v.array(loanDetailsValidator),
  handler: async (ctx) => {
    const user = await requireCurrentUser(ctx);
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_borrower", (q) => q.eq("borrowerId", user._id))
      .order("desc")
      .take(MAX_LOANS_PAGE);

    return await enrichLoans(ctx, loans);
  },
});

export const incomingRequests = query({
  args: {},
  returns: v.array(loanDetailsValidator),
  handler: async (ctx) => {
    const user = await requireCurrentUser(ctx);
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_owner", (q) => q.eq("ownerId", user._id))
      .order("desc")
      .take(MAX_LOANS_PAGE);

    return await enrichLoans(ctx, loans);
  },
});

export const listAll = query({
  args: {},
  returns: v.array(loanDetailsValidator),
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const loans = await ctx.db.query("loans").order("desc").take(MAX_LOANS_PAGE);
    return await enrichLoans(ctx, loans);
  },
});
