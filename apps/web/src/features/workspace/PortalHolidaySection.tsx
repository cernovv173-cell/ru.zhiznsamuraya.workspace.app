import {
  CalendarDays,
  CheckCheck,
  CircleDollarSign,
  Gift,
  ListChecks,
} from "lucide-react"

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import {
  formatDate,
  type PublicProjectPortal,
  type PublicProjectPortalHoliday,
} from "@/features/workspace/workspace.api"

const statusLabels: Record<PublicProjectPortal["status"], string> = {
  ACCEPTED: "В работе",
  REVISION: "На доработке",
  COMPLETED: "Завершён",
}

const money = (kopecks: string) => {
  const value = Number(kopecks) / 100
  if (!Number.isFinite(value)) return "—"
  return new Intl.NumberFormat("ru-RU", {
    style: "currency",
    currency: "RUB",
    maximumFractionDigits: 2,
  }).format(value)
}

const pluralize = (count: number, one: string, few: string, many: string) => {
  const mod10 = count % 10
  const mod100 = count % 100
  if (mod10 === 1 && mod100 !== 11) return `${count} ${one}`
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return `${count} ${few}`
  }
  return `${count} ${many}`
}

export const PortalHolidaySection = ({
  project,
  holiday,
}: {
  project: PublicProjectPortal
  holiday: PublicProjectPortalHoliday
}) => {
  const approvedApprovals = project.approvals.filter(
    (approval) => approval.status === "APPROVED"
  ).length
  const receivedMaterials = project.materials.filter(
    (material) => material.status === "RECEIVED"
  ).length

  const facts = [
    {
      label: "Статус",
      value: statusLabels[project.status],
      icon: CheckCheck,
    },
    {
      label: "Срок проекта",
      value: formatDate(project.deadlineAt),
      icon: CalendarDays,
    },
    {
      label: "Согласованная стоимость",
      value: money(project.totalKopecks),
      icon: CircleDollarSign,
    },
    {
      label: "Оплачено",
      value: money(project.paidKopecks),
      icon: CircleDollarSign,
    },
    {
      label: "Остаток по платежам",
      value: money(project.balanceKopecks),
      icon: CircleDollarSign,
    },
    {
      label: "Смета",
      value:
        project.estimateItems.length > 0
          ? pluralize(
              project.estimateItems.length,
              "позиция",
              "позиции",
              "позиций"
            )
          : "Без детализации",
      icon: ListChecks,
    },
  ]

  if (project.approvals.length > 0) {
    facts.push({
      label: "Согласовано",
      value: `${approvedApprovals} из ${project.approvals.length}`,
      icon: CheckCheck,
    })
  }
  if (project.materials.length > 0) {
    facts.push({
      label: "Материалы получены",
      value: `${receivedMaterials} из ${project.materials.length}`,
      icon: ListChecks,
    })
  }

  return (
    <section className="grid gap-4" aria-label="Праздничное обновление проекта">
      <Card className="overflow-hidden rounded-2xl border-primary/20 bg-[linear-gradient(130deg,color-mix(in_oklab,var(--primary)_8%,var(--card)),var(--card)_70%)] shadow-sm">
        <CardContent className="flex items-start gap-3 p-4 sm:p-5">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
            <Gift size={20} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-semibold tracking-[0.12em] text-primary uppercase">
              Праздничное поздравление
            </p>
            <h2 className="mt-1 text-lg leading-snug font-semibold tracking-tight sm:text-xl">
              {holiday.bannerText}
            </h2>
          </div>
          <Badge
            variant="outline"
            className="ml-auto hidden shrink-0 sm:inline-flex"
          >
            Сводка из кабинета
          </Badge>
        </CardContent>
      </Card>

      <section className="grid gap-3" aria-labelledby="portal-holiday-summary">
        <div>
          <h2 id="portal-holiday-summary" className="font-semibold">
            Итоги проекта
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Сводка составлена из сохранённых статуса, сметы и платежей проекта.
          </p>
        </div>
        <dl className="grid gap-2 sm:grid-cols-2">
          {facts.map(({ label, value, icon: Icon }) => (
            <div
              key={label}
              className="flex min-w-0 items-start gap-3 rounded-xl border border-border/70 bg-card/90 p-3.5"
            >
              <Icon
                size={16}
                className="mt-0.5 shrink-0 text-primary"
                aria-hidden="true"
              />
              <div className="min-w-0">
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd className="mt-1 text-sm font-semibold break-words">
                  {value}
                </dd>
              </div>
            </div>
          ))}
        </dl>
      </section>

      {holiday.faqItems.length > 0 && (
        <section className="grid gap-2" aria-labelledby="portal-holiday-faq">
          <div>
            <h2 id="portal-holiday-faq" className="font-semibold">
              Частые вопросы на праздники
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Ответы, добавленные администратором проекта.
            </p>
          </div>
          <Accordion
            type="multiple"
            className="rounded-xl border border-border/70 bg-card/90 px-3 sm:px-4"
          >
            {holiday.faqItems.map((item) => (
              <AccordionItem key={item.id} value={item.id}>
                <AccordionTrigger className="py-3 text-left">
                  {item.question}
                </AccordionTrigger>
                <AccordionContent className="leading-relaxed whitespace-pre-wrap text-muted-foreground">
                  {item.answer}
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </section>
      )}
    </section>
  )
}
