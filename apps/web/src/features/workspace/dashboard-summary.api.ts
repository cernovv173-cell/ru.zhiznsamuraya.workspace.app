import { fetchJson } from "@/lib/fetchJson"

export type DashboardSummary = {
  generatedAt: string
  leadCount: number
  clientsByStatus: Record<string, number>
  projectsByStatus: Record<string, number>
  servicePopularity: Array<{ title: string | null; requests: number }>
}

export const getDashboardSummary = () =>
  fetchJson<DashboardSummary>("/api/workspace/dashboard-summary")
