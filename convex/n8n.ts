import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import {
  env,
  internalAction,
  internalMutation,
  internalQuery,
} from "./_generated/server";
import { isValidIsoDate } from "./model/dates";
import {
  HMAC_EVENT_ID_HEADER,
  HMAC_SIGNATURE_HEADER,
  HMAC_TIMESTAMP_HEADER,
  signHmacSha256,
} from "./model/hmac";
import { loanStatusValidator } from "./schema";

export const loanEventTypeValidator = v.union(
  v.literal("loan.requested"),
  v.literal("loan.accepted"),
  v.literal("loan.rejected"),
  v.literal("loan.returned"),
);

const MAX_RETRY_ATTEMPTS = 3;
const RETRY_DELAYS_MS = [5_000, 20_000] as const;
const MAX_OVERDUE_BATCH = 100;

export const getNotificationPayload = internalQuery({
  args: {
    loanId: v.id("loans"),
    eventId: v.string(),
    eventType: loanEventTypeValidator,
  },
  returns: v.union(
    v.null(),
    v.object({
      eventId: v.string(),
      eventType: loanEventTypeValidator,
      loanId: v.id("loans"),
      toolName: v.string(),
      startDate: v.string(),
      endDate: v.string(),
      status: loanStatusValidator,
      recipientEmail: v.string(),
      recipientName: v.string(),
      counterpartyName: v.string(),
    }),
  ),
  handler: async (ctx, args) => {
    const loan = await ctx.db.get("loans", args.loanId);
    if (loan === null) {
      return null;
    }
    const [tool, borrower, owner] = await Promise.all([
      ctx.db.get("tools", loan.toolId),
      ctx.db.get("users", loan.borrowerId),
      ctx.db.get("users", loan.ownerId),
    ]);
    if (borrower === null || owner === null) {
      return null;
    }

    const notifyOwner = args.eventType === "loan.requested";
    const recipient = notifyOwner ? owner : borrower;
    const counterparty = notifyOwner ? borrower : owner;

    return {
      eventId: args.eventId,
      eventType: args.eventType,
      loanId: loan._id,
      toolName: tool?.name ?? "Deleted tool",
      startDate: loan.startDate,
      endDate: loan.endDate,
      status: loan.status,
      recipientEmail: recipient.email,
      recipientName: recipient.name,
      counterpartyName: counterparty.name,
    };
  },
});

export const sendLoanNotification = internalAction({
  args: {
    loanId: v.id("loans"),
    eventId: v.string(),
    eventType: loanEventTypeValidator,
    attempt: v.optional(v.number()),
  },
  returns: v.object({
    sent: v.boolean(),
    reason: v.union(v.null(), v.string()),
  }),
  handler: async (ctx, args) => {
    const webhookUrl = env.N8N_WEBHOOK_URL?.trim();
    const secret = env.N8N_HMAC_SECRET?.trim();
    if (!webhookUrl || !secret) {
      console.warn(
        `[n8n] Skipping event ${args.eventId}: N8N_WEBHOOK_URL or N8N_HMAC_SECRET is not set.`,
      );
      return { sent: false, reason: "n8n_not_configured" };
    }

    const payload = await ctx.runQuery(internal.n8n.getNotificationPayload, {
      loanId: args.loanId,
      eventId: args.eventId,
      eventType: args.eventType,
    });
    if (payload === null) {
      return { sent: false, reason: "loan_not_found" };
    }
    if (!payload.recipientEmail) {
      console.warn(
        `[n8n] Skipping event ${args.eventId}: recipient has no email address.`,
      );
      return { sent: false, reason: "missing_recipient_email" };
    }

    const attempt = args.attempt ?? 1;
    const rawBody = JSON.stringify(payload);
    const timestamp = Math.floor(Date.now() / 1000).toString();
    const signature = await signHmacSha256(secret, timestamp, rawBody);

    let responseStatus: number | null = null;
    let retryable = false;
    let failureReason = "";

    try {
      const response = await fetch(webhookUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          [HMAC_TIMESTAMP_HEADER]: timestamp,
          [HMAC_SIGNATURE_HEADER]: signature,
          [HMAC_EVENT_ID_HEADER]: args.eventId,
        },
        body: rawBody,
      });

      responseStatus = response.status;
      if (response.ok) {
        return { sent: true, reason: null };
      }

      retryable = response.status === 429 || response.status >= 500;
      failureReason = `http_${response.status}`;
    } catch (error) {
      retryable = true;
      failureReason =
        error instanceof Error ? error.message : "network_error";
    }

    if (retryable && attempt < MAX_RETRY_ATTEMPTS) {
      const delayMs = RETRY_DELAYS_MS[attempt - 1] ?? 20_000;
      console.warn(
        `[n8n] Event ${args.eventId} attempt ${attempt} failed (${failureReason}); retrying in ${delayMs}ms.`,
      );
      await ctx.scheduler.runAfter(delayMs, internal.n8n.sendLoanNotification, {
        loanId: args.loanId,
        eventId: args.eventId,
        eventType: args.eventType,
        attempt: attempt + 1,
      });
      return { sent: false, reason: `retry_scheduled:${failureReason}` };
    }

    console.error(
      `[n8n] Event ${args.eventId} failed permanently on attempt ${attempt} (status=${responseStatus}, reason=${failureReason}).`,
    );
    return { sent: false, reason: failureReason };
  },
});

export const getOverdueLoans = internalQuery({
  args: {
    todayUtc: v.string(),
  },
  returns: v.array(
    v.object({
      loanId: v.id("loans"),
      toolName: v.string(),
      borrowerName: v.string(),
      borrowerEmail: v.string(),
      ownerName: v.string(),
      ownerEmail: v.string(),
      startDate: v.string(),
      endDate: v.string(),
    }),
  ),
  handler: async (ctx, args) => {
    if (!isValidIsoDate(args.todayUtc)) {
      throw new ConvexError("Invalid todayUtc date format");
    }

    const overdue = await ctx.db
      .query("loans")
      .withIndex("by_status_and_end", (q) =>
        q.eq("status", "accepted").lt("endDate", args.todayUtc),
      )
      .take(MAX_OVERDUE_BATCH);

    const results = [];
    for (const loan of overdue) {
      const alreadySent = await ctx.db
        .query("overdueReminders")
        .withIndex("by_loan_and_date", (q) =>
          q.eq("loanId", loan._id).eq("reminderDate", args.todayUtc),
        )
        .first();
      if (alreadySent !== null) {
        continue;
      }

      const [tool, borrower, owner] = await Promise.all([
        ctx.db.get("tools", loan.toolId),
        ctx.db.get("users", loan.borrowerId),
        ctx.db.get("users", loan.ownerId),
      ]);
      if (borrower === null || owner === null || !borrower.email) {
        continue;
      }

      results.push({
        loanId: loan._id,
        toolName: tool?.name ?? "Deleted tool",
        borrowerName: borrower.name,
        borrowerEmail: borrower.email,
        ownerName: owner.name,
        ownerEmail: owner.email,
        startDate: loan.startDate,
        endDate: loan.endDate,
      });
    }

    return results;
  },
});

export const markReminderSent = internalMutation({
  args: {
    loanId: v.id("loans"),
    reminderDate: v.string(),
  },
  returns: v.object({
    recorded: v.boolean(),
    alreadySent: v.boolean(),
  }),
  handler: async (ctx, args) => {
    if (!isValidIsoDate(args.reminderDate)) {
      throw new ConvexError("reminderDate must be a valid YYYY-MM-DD date");
    }

    const loan = await ctx.db.get("loans", args.loanId);
    if (loan === null) {
      throw new ConvexError("Loan not found");
    }

    const existing = await ctx.db
      .query("overdueReminders")
      .withIndex("by_loan_and_date", (q) =>
        q.eq("loanId", args.loanId).eq("reminderDate", args.reminderDate),
      )
      .first();

    if (existing !== null) {
      return { recorded: false, alreadySent: true };
    }

    await ctx.db.insert("overdueReminders", {
      loanId: args.loanId,
      reminderDate: args.reminderDate,
      sentAt: Date.now(),
    });

    return { recorded: true, alreadySent: false };
  },
});
