import { Banknote, Clock3, Coins, TrendingUp } from "lucide-react"

import { Card, CardContent } from "@/components/ui/card"
import {
  AnimatedDuration,
  AnimatedMoney,
  AnimatedNumber,
} from "@/features/workspace/AnimatedNumber"
import { type WorkspaceProject } from "@/features/workspace/workspace.api"
import { pluralizeRu } from "@/lib/russianPlural"

export const ProjectProfitability = ({
  project,
}: {
  project: WorkspaceProject
}) => {
  const income = project.payments.reduce(
    (sum, payment) => sum + BigInt(payment.amountKopecks),
    0n
  )
  const expenses = project.expenses.reduce(
    (sum, expense) => sum + BigInt(expense.amountKopecks),
    0n
  )
  const trackedMinutes = project.workLogs.reduce(
    (sum, entry) => sum + entry.durationMinutes,
    0
  )
  const result = income - expenses
  const metrics = [
    {
      label: "ПОСТУПЛЕНИЯ",
      value: <AnimatedMoney amount={income} />,
      detail: (
        <>
          <AnimatedNumber value={project.payments.length} />{" "}
          {pluralizeRu(project.payments.length, [
            "запись об оплате",
            "записи об оплате",
            "записей об оплате",
          ])}
        </>
      ),
      icon: Coins,
      tone: "text-emerald-700 bg-emerald-100",
    },
    {
      label: "РАСХОДЫ",
      value: <AnimatedMoney amount={expenses} />,
      detail: (
        <>
          <AnimatedNumber value={project.expenses.length} />{" "}
          {pluralizeRu(project.expenses.length, [
            "учтённая затрата",
            "учтённые затраты",
            "учтённых затрат",
          ])}
        </>
      ),
      icon: Banknote,
      tone: "text-amber-800 bg-amber-100",
    },
    {
      label: "ПОСЛЕ РАСХОДОВ",
      value: <AnimatedMoney amount={result} />,
      detail: "Фактические поступления минус расходы",
      icon: TrendingUp,
      tone:
        result < 0n ? "text-rose-700 bg-rose-100" : "text-sky-800 bg-sky-100",
    },
    {
      label: "ВРЕМЯ",
      value: <AnimatedDuration minutes={trackedMinutes} />,
      detail: (
        <>
          <AnimatedNumber
            value={
              project.workLogs.filter((entry) => entry.durationMinutes > 0)
                .length
            }
          />{" "}
          {pluralizeRu(
            project.workLogs.filter((entry) => entry.durationMinutes > 0)
              .length,
            [
              "запись с учётом времени",
              "записи с учётом времени",
              "записей с учётом времени",
            ]
          )}
        </>
      ),
      icon: Clock3,
      tone: "text-violet-800 bg-violet-100",
    },
  ]

  return (
    <Card className="workspace-panel">
      <div className="workspace-panel-heading">
        <div>
          <p className="eyebrow">ФИНАНСЫ И ВРЕМЯ</p>
          <h2 className="mt-1 text-lg font-semibold">Результат проекта</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Денежный результат считается по уже полученным оплатам за вычетом
            записанных расходов. Время показано отдельно и не переводится в
            деньги без вашей ставки.
          </p>
        </div>
      </div>
      <CardContent className="grid gap-2 p-4 pt-0 sm:grid-cols-2 sm:p-5 sm:pt-0 xl:grid-cols-4">
        {metrics.map(({ label, value, detail, icon: Icon, tone }) => (
          <div
            key={label}
            className="rounded-xl border border-border/70 bg-background/70 p-3"
          >
            <div className="flex items-center gap-2">
              <span
                className={`grid size-8 place-items-center rounded-lg ${tone}`}
              >
                <Icon size={16} aria-hidden="true" />
              </span>
              <p className="text-[11px] font-semibold tracking-[0.09em] text-muted-foreground">
                {label}
              </p>
            </div>
            <p className="mt-3 text-xl font-semibold tracking-tight">{value}</p>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              {detail}
            </p>
          </div>
        ))}
      </CardContent>
    </Card>
  )
}
