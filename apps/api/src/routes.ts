import { Router } from "express";

import { createAuthRouter } from "./features/auth/auth.routes.js";
import { createSystemRouter } from "./features/system/system.routes.js";
import { createPublicHomepageAnnouncementRouter } from "./features/workspace/homepage-announcement.routes.js";
import { createPublicLeadEstimateRouter } from "./features/workspace/lead-estimate.routes.js";
import { createPublicPortfolioRouter } from "./features/workspace/portfolio.routes.js";
import {
  createProjectPortalMaxAdminRouter,
  createPublicMaxPortalWebhookRouter,
} from "./features/workspace/project-portal.max.routes.js";
import { createPublicProjectPortalRouter } from "./features/workspace/project-portal.routes.js";
import { createPublicApprovalRouter } from "./features/workspace/public-approval.routes.js";
import { createPublicLeadRouter } from "./features/workspace/public-leads.routes.js";
import { createPublicOrderTrackingRouter } from "./features/workspace/order-tracking.routes.js";
import { createPublicReviewsRouter } from "./features/workspace/public-reviews.routes.js";
import { createPublicServicePricesRouter } from "./features/workspace/public-service-prices.routes.js";
import { createWorkspaceRouter } from "./features/workspace/workspace.routes.js";
import type { AppConfig } from "./lib/config.js";
import type { Database } from "./lib/database/database.js";

type CreateApiRouterOptions = {
  readonly database?: Database;
  readonly config: Pick<
    AppConfig,
    "auth" | "credentialsEncryptionKey" | "storage" | "publicUrl" | "max"
  >;
};

export const createApiRouter = ({
  database,
  config,
}: CreateApiRouterOptions): Router => {
  const router = Router();

  router.use(createSystemRouter({ database }));
  router.use("/auth", createAuthRouter(config.auth, database?.client));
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
    "/public/portals",
    createPublicMaxPortalWebhookRouter({
      database: database?.client,
      config,
    }),
  );
  router.use(
    "/public/leads",
    createPublicLeadRouter({ database: database?.client }),
  );
  router.use(
    "/public/lead-estimate-rules",
    createPublicLeadEstimateRouter({ database: database?.client }),
  );
  router.use(
    "/public/order-tracking",
    createPublicOrderTrackingRouter({ database: database?.client }),
  );
  router.use(
    "/public/reviews",
    createPublicReviewsRouter({ database: database?.client }),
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
    }),
  );
  router.use(
    "/workspace",
    createProjectPortalMaxAdminRouter({ database: database?.client, config }),
  );

  return router;
};
