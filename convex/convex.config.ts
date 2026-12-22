import { defineApp } from "convex/server";
import { v } from "convex/values";

const app = defineApp({
  env: {
    CLERK_JWT_ISSUER_DOMAIN: v.string(),
    N8N_WEBHOOK_URL: v.optional(v.string()),
    N8N_HMAC_SECRET: v.optional(v.string()),
  },
});

export default app;
