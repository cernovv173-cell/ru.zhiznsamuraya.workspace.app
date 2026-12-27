import { createFileRoute } from "@tanstack/react-router"

import { PublicLeadPage } from "@/features/public-lead/PublicLeadPage"

export const Route = createFileRoute("/")({ component: PublicLeadPage })
