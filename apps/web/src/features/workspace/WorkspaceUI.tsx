import type { LucideIcon } from "lucide-react"
import { Inbox, RefreshCw } from "lucide-react"
import type { ReactNode } from "react"

import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"

export const MetricCard = ({
  label,
  value,
  detail,
  icon: Icon,
  tone = "sand",
}: {
  label: string
  value: ReactNode
  detail: ReactNode
  icon: LucideIcon
  tone?: "sand" | "red" | "green" | "blue"
}) => (
  <Card className="metric-card">
    <CardContent className="flex items-start justify-between gap-3 p-5">
      <div className="min-w-0">
        <p className="text-xs font-semibold tracking-[0.11em] text-muted-foreground uppercase">
          {label}
        </p>
        <p className="mt-3 text-2xl font-semibold tracking-tight">{value}</p>
        <p className="mt-1 text-xs leading-5 text-muted-foreground">{detail}</p>
      </div>
      <span className={`metric-icon metric-icon-${tone}`}>
        <Icon size={19} aria-hidden="true" />
      </span>
    </CardContent>
  </Card>
)

export const EmptyState = ({
  title,
  description,
  action,
}: {
  title: string
  description: string
  action?: ReactNode
}) => (
  <div className="empty-state">
    <span className="empty-state-icon">
      <Inbox size={20} aria-hidden="true" />
    </span>
    <h3>{title}</h3>
    <p>{description}</p>
    {action}
  </div>
)

export const LoadingState = ({
  label = "Загружаем рабочую зону…",
}: {
  label?: string
}) => (
  <div className="workspace-state" role="status">
    <span className="size-2 animate-pulse rounded-full bg-primary" />
    {label}
  </div>
)

export const ErrorState = ({
  onRetry,
  label = "Не удалось загрузить данные.",
}: {
  onRetry: () => void
  label?: string
}) => (
  <div className="error-state" role="alert">
    <p>{label}</p>
    <Button variant="outline" size="sm" onClick={onRetry}>
      <RefreshCw data-icon="inline-start" size={15} />
      Повторить
    </Button>
  </div>
)
