import { Router } from "express";

import { createAuthRouter } from "./features/auth/auth.routes.js";
import { createSystemRouter } from "./features/system/system.routes.js";
import { createWorkspaceRouter } from "./features/workspace/workspace.routes.js";
import type { AppConfig } from "./lib/config.js";
import type { Database } from "./lib/database/database.js";

type CreateApiRouterOptions = {
  readonly database?: Database;
  readonly config: Pick<AppConfig, "auth" | "credentialsEncryptionKey">;
};

export const createApiRouter = ({
  database,
  config,
}: CreateApiRouterOptions): Router => {
  const router = Router();

  router.use(createSystemRouter({ database }));
  router.use("/auth", createAuthRouter(config.auth));
  router.use(
    "/workspace",
    createWorkspaceRouter({
      database: database?.client,
      auth: config.auth,
      credentialsEncryptionKey: config.credentialsEncryptionKey,
    }),
  );

  return router;
};
