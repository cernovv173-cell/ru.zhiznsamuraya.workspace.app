import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";
import { z } from "zod";

import { optionalEnvironmentValue } from "./optional-environment.js";

const ENV_PATH = ".env";

if (existsSync(ENV_PATH)) loadEnvFile(ENV_PATH);

const databaseUrlSchema = z
  .string()
  .url()
  .refine((value) => {
    const protocol = new URL(value).protocol;
    return protocol === "postgres:" || protocol === "postgresql:";
  }, "DATABASE_URL must use the postgres or postgresql protocol.");

const environmentSchema = z.object({
  ADMIN_USERNAME: z
    .string()
    .min(3)
    .max(64)
    .regex(/^[A-Za-z0-9._@-]+$/u),
  ADMIN_PASSWORD_SALT: z.string().regex(/^[\da-f]{32}$/iu),
  ADMIN_PASSWORD_HASH: z.string().regex(/^[\da-f]{128}$/iu),
  SESSION_SECRET: z.string().min(64),
  AMAZI_PUBLIC_URL: z
    .string()
    .url()
    .refine((value) => {
      const protocol = new URL(value).protocol;
      return protocol === "http:" || protocol === "https:";
    }, "AMAZI_PUBLIC_URL must use the http or https protocol.")
    .optional(),
  AMAZI_PROXY_URL: optionalEnvironmentValue(
    z
      .string()
      .url()
      .refine((value) => {
        const parsed = new URL(value);
        return (
          parsed.protocol === "https:" &&
          !parsed.username &&
          !parsed.password &&
          !parsed.search &&
          !parsed.hash
        );
      }),
  ),
  AMAZI_PROXY_KEY: optionalEnvironmentValue(z.string().min(1)),
  MAX_BOT_TOKEN: optionalEnvironmentValue(z.string().min(1)),
  WEB_ORIGINS: z
    .string()
    .default("http://127.0.0.1:5173,http://localhost:5173")
    .transform((value) =>
      value
        .split(",")
        .map((origin) => origin.trim())
        .filter(Boolean),
    )
    .refine((origins) =>
      origins.every((origin) => z.string().url().safeParse(origin).success),
    ),
  DATABASE_URL: optionalEnvironmentValue(databaseUrlSchema),
  CREDENTIALS_ENCRYPTION_KEY: optionalEnvironmentValue(
    z.string().regex(/^[\da-f]{64}$/iu),
  ),
  AMAZI_STORAGE_API_URL: optionalEnvironmentValue(
    z
      .string()
      .url()
      .refine((value) => {
        const parsed = new URL(value);
        const isSecureTransport = parsed.protocol === "https:";
        const isInternalHttp =
          parsed.protocol === "http:" &&
          (parsed.hostname.endsWith(".internal") ||
            ["localhost", "127.0.0.1", "::1", "[::1]"].includes(
              parsed.hostname,
            ));
        return (
          (isSecureTransport || isInternalHttp) &&
          !parsed.username &&
          !parsed.password &&
          !parsed.search &&
          !parsed.hash
        );
      }),
  ),
  AMAZI_STORAGE_PROJECT_TOKEN: optionalEnvironmentValue(z.string().min(1)),
  NODE_ENV: z
    .enum(["development", "production", "test"])
    .default("development"),
  PORT: z.coerce.number().int().min(1).max(65_535).default(3000),
});

export type AppConfig = {
  readonly databaseUrl: string | undefined;
  readonly credentialsEncryptionKey: string | undefined;
  readonly publicUrl: string | undefined;
  readonly max: {
    readonly botToken: string | undefined;
    readonly proxyUrl: string | undefined;
    readonly proxyKey: string | undefined;
  };
  readonly storage: {
    readonly apiUrl: string | undefined;
    readonly projectToken: string | undefined;
  };
  readonly nodeEnv: z.infer<typeof environmentSchema>["NODE_ENV"];
  readonly port: number;
  readonly auth: {
    readonly username: string;
    readonly passwordSalt: string;
    readonly passwordHash: string;
    readonly sessionSecret: string;
    readonly secureCookies: boolean;
  };
  readonly allowedOrigins: readonly string[];
};

export const requireDatabaseUrl = (
  environment: NodeJS.ProcessEnv = process.env,
): string => databaseUrlSchema.parse(environment.DATABASE_URL);

export const readConfig = (
  environment: NodeJS.ProcessEnv = process.env,
): AppConfig => {
  const parsed = environmentSchema.parse(environment);
  return {
    databaseUrl: parsed.DATABASE_URL,
    credentialsEncryptionKey: parsed.CREDENTIALS_ENCRYPTION_KEY,
    publicUrl: parsed.AMAZI_PUBLIC_URL,
    max: {
      botToken: parsed.MAX_BOT_TOKEN,
      proxyUrl: parsed.AMAZI_PROXY_URL,
      proxyKey: parsed.AMAZI_PROXY_KEY,
    },
    storage: {
      apiUrl: parsed.AMAZI_STORAGE_API_URL,
      projectToken: parsed.AMAZI_STORAGE_PROJECT_TOKEN,
    },
    nodeEnv: parsed.NODE_ENV,
    port: parsed.PORT,
    auth: {
      username: parsed.ADMIN_USERNAME,
      passwordSalt: parsed.ADMIN_PASSWORD_SALT,
      passwordHash: parsed.ADMIN_PASSWORD_HASH,
      sessionSecret: parsed.SESSION_SECRET,
      secureCookies: parsed.NODE_ENV === "production",
    },
    allowedOrigins: [
      ...parsed.WEB_ORIGINS,
      ...(parsed.AMAZI_PUBLIC_URL
        ? [new URL(parsed.AMAZI_PUBLIC_URL).origin]
        : []),
    ],
  };
};
