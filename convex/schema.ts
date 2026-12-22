import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export const userRoleValidator = v.union(v.literal("admin"), v.literal("user"));

export const loanStatusValidator = v.union(
  v.literal("pending"),
  v.literal("accepted"),
  v.literal("rejected"),
  v.literal("returned"),
);

export default defineSchema({
  users: defineTable({
    tokenIdentifier: v.string(),
    name: v.string(),
    email: v.string(),
    role: userRoleValidator,
    trustedLender: v.boolean(),
  }).index("by_token", ["tokenIdentifier"]),

  tools: defineTable({
    ownerId: v.id("users"),
    name: v.string(),
    category: v.string(),
    condition: v.string(),
    description: v.string(),
  })
    .index("by_owner", ["ownerId"])
    .index("by_category", ["category"]),

  loans: defineTable({
    toolId: v.id("tools"),
    borrowerId: v.id("users"),
    ownerId: v.id("users"),
    startDate: v.string(),
    endDate: v.string(),
    status: loanStatusValidator,
  })
    .index("by_tool", ["toolId"])
    .index("by_tool_status_end", ["toolId", "status", "endDate"])
    .index("by_status_and_end", ["status", "endDate"])
    .index("by_borrower", ["borrowerId"])
    .index("by_owner", ["ownerId"]),

  overdueReminders: defineTable({
    loanId: v.id("loans"),
    reminderDate: v.string(),
    sentAt: v.number(),
  })
    .index("by_loan_and_date", ["loanId", "reminderDate"])
    .index("by_date", ["reminderDate"]),
});
