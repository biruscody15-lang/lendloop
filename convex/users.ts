import { v } from "convex/values";
import { query } from "./_generated/server";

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
