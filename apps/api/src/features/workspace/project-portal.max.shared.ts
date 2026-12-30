import type { RequestHandler } from "express";
import { createHash, createHmac } from "node:crypto";
import { z } from "zod";

import type { AppConfig } from "../../lib/config.js";

export const MAX_API_ORIGIN = "https://platform-api2.max.ru";
export const WEBHOOK_SETTING_KEY = "max_project_portal_webhook";
export const REQUIRED_MAX_UPDATE_TYPES = [
  "bot_started",
  "message_created",
  "message_callback",
] as const;
export const tokenSchema = z
  .string()
  .min(32)
  .max(128)
  .regex(/^[A-Za-z0-9_-]+$/u);

export const hash = (value: string) =>
  createHash("sha256").update(value).digest("hex");
export const pairKey = (token: string) => `max_portal_pair:${hash(token)}`;
export const clientKey = (id: string) => `max_portal_client:${id}`;
export const userKey = (id: string) => `max_portal_user:${id}`;
export const linkRequestKey = (projectId: string) =>
  `max_portal_link_request:${projectId}`;

export const getRecord = (value: unknown): Record<string, unknown> | null =>
  value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;

export const getString = (value: unknown, key: string) => {
  const record = getRecord(value);
  return typeof record?.[key] === "string" ? record[key] : null;
};

export const getWebhookSecret = (config: Pick<AppConfig, "auth">) =>
  createHmac("sha256", config.auth.sessionSecret)
    .update("max-project-portal-webhook-v1")
    .digest("base64url");

export const noStore: RequestHandler = (_request, response, next) => {
  response.setHeader("Cache-Control", "no-store");
  next();
};
