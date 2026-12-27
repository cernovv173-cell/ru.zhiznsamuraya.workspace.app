import { Router } from "express";

import { createAuthRouter } from "./features/auth/auth.routes.js";
import { createSystemRouter } from "./features/system/system.routes.js";
import { createPublicHomepageAnnouncementRouter } from "./features/workspace/homepage-announcement.routes.js";
import { createPublicPortfolioRouter } from "./features/workspace/portfolio.routes.js";
import { createPublicProjectPortalRouter } from "./features/workspace/project-portal.routes.js";
import { createPublicApprovalRouter } from "./features/workspace/public-approval.routes.js";
import { createPublicLeadRouter } from "./features/workspace/public-leads.routes.js";
import { createPublicServicePricesRouter } from "./features/workspace/public-service-prices.routes.js";
import { createWorkspaceRouter } from "./features/workspace/workspace.routes.js";
import type { AppConfig } from "./lib/config.js";
import type { Database } from "./lib/database/database.js";

type CreateApiRouterOptions = {
  readonly database?: Database;
  readonly config: Pick<
    AppConfig,
    "auth" | "credentialsEncryptionKey" | "storage" | "vk"
  >;
};

export const createApiRouter = ({
  database,
  config,
}: CreateApiRouterOptions): Router => {
  const router = Router();

  router.use(createSystemRouter({ database }));
  router.use("/auth", createAuthRouter(config.auth));
  router.use(
    "/public/approvals",
    createPublicApprovalRouter({ database: database?.client }),
  );
  router.use(
    "/public/portals",
    createPublicProjectPortalRouter({
      database: database?.client,
      storage: config.storage,
    }),
  );
  router.use(
    "/public/leads",
    createPublicLeadRouter({ database: database?.client }),
  );
  router.use(
    "/public/portfolio",
    createPublicPortfolioRouter({
      database: database?.client,
      storage: config.storage,
    }),
  );
  router.use(
    "/public/service-prices",
    createPublicServicePricesRouter({ database: database?.client }),
  );
  router.use(
    "/public/homepage-announcement",
    createPublicHomepageAnnouncementRouter({ database: database?.client }),
  );
  router.use(
    "/workspace",
    createWorkspaceRouter({
      database: database?.client,
      auth: config.auth,
      credentialsEncryptionKey: config.credentialsEncryptionKey,
      storage: config.storage,
      vk: config.vk,
    }),
  );

  return router;
};
