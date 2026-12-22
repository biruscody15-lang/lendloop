import { httpRouter } from "convex/server";
import { ConvexError } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { env, httpAction } from "./_generated/server";
import { isValidIsoDate } from "./model/dates";
import {
  HMAC_SIGNATURE_HEADER,
  HMAC_TIMESTAMP_HEADER,
  verifyHmacRequest,
} from "./model/hmac";

const http = httpRouter();

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

async function authorizeHmac(request: Request): Promise<
  | { ok: true; rawBody: string }
  | { ok: false; response: Response }
> {
  const secret = env.N8N_HMAC_SECRET?.trim();
  if (!secret) {
    return {
      ok: false,
      response: jsonResponse({ error: "N8N_HMAC_SECRET is not configured" }, 503),
    };
  }

  const rawBody = await request.text();
  const verification = await verifyHmacRequest({
    secret,
    timestampHeader: request.headers.get(HMAC_TIMESTAMP_HEADER),
    signatureHeader: request.headers.get(HMAC_SIGNATURE_HEADER),
    rawBody,
  });

  if (!verification.ok) {
    return {
      ok: false,
      response: jsonResponse({ error: verification.reason }, 401),
    };
  }

  return { ok: true, rawBody };
}

http.route({
  path: "/n8n/overdue-loans",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const auth = await authorizeHmac(request);
    if (!auth.ok) {
      return auth.response;
    }

    const todayUtc = new Date().toISOString().slice(0, 10);
    const loans = await ctx.runQuery(internal.n8n.getOverdueLoans, {
      todayUtc,
    });

    return jsonResponse({ date: todayUtc, loans }, 200);
  }),
});

http.route({
  path: "/n8n/reminder-sent",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const auth = await authorizeHmac(request);
    if (!auth.ok) {
      return auth.response;
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(auth.rawBody);
    } catch {
      return jsonResponse({ error: "Invalid JSON body" }, 400);
    }

    if (
      typeof parsed !== "object" ||
      parsed === null ||
      !("loanId" in parsed) ||
      typeof (parsed as { loanId: unknown }).loanId !== "string"
    ) {
      return jsonResponse({ error: "Missing or invalid loanId" }, 400);
    }

    const loanId = (parsed as { loanId: string }).loanId.trim();
    if (loanId.length === 0) {
      return jsonResponse({ error: "loanId cannot be empty" }, 400);
    }

    const todayUtc = new Date().toISOString().slice(0, 10);
    const rawReminderDate = (parsed as { reminderDate?: unknown }).reminderDate;
    const reminderDate =
      typeof rawReminderDate === "string" && rawReminderDate.trim().length > 0
        ? rawReminderDate.trim()
        : todayUtc;

    if (!isValidIsoDate(reminderDate)) {
      return jsonResponse(
        { error: "reminderDate must be a valid YYYY-MM-DD date" },
        400,
      );
    }

    try {
      const result = await ctx.runMutation(internal.n8n.markReminderSent, {
        loanId: loanId as Id<"loans">,
        reminderDate,
      });
      return jsonResponse({ ok: true, ...result }, 200);
    } catch (error) {
      if (error instanceof ConvexError) {
        const message =
          typeof error.data === "string" ? error.data : "Invalid request";
        const status = message === "Loan not found" ? 404 : 400;
        return jsonResponse({ error: message }, status);
      }
      return jsonResponse({ error: "Invalid loanId or request" }, 400);
    }
  }),
});

export default http;
