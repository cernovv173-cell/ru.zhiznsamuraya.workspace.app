import { useState } from "react"
import { FileText, Printer } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { ProjectResourceSection } from "@/features/workspace/ProjectResourceSection"
import {
  createEstimateItem,
  deleteEstimateItem,
  formatDate,
  formatMoney,
  rublesToKopecks,
  updateEstimateItem,
  type EstimateItemInput,
  type WorkspaceClient,
  type WorkspaceProject,
  type WorkspaceProjectEstimateItem,
} from "@/features/workspace/workspace.api"
import { AnimatedMoney } from "@/features/workspace/AnimatedNumber"

type Draft = { title: string; amount: string }
const newDraft = (): Draft => ({ title: "", amount: "" })
const draftFromItem = (item: WorkspaceProjectEstimateItem): Draft => {
  const amount = BigInt(item.amountKopecks)
  return {
    title: item.title,
    amount: `${amount / 100n}.${(amount % 100n).toString().padStart(2, "0")}`,
  }
}
const toInput = (draft: Draft): EstimateItemInput => {
  const amountKopecks = rublesToKopecks(draft.amount)
  if (!draft.title.trim()) throw new Error("Укажите название работы.")
  if (!amountKopecks) throw new Error("Проверьте сумму работы.")
  return { title: draft.title.trim(), amountKopecks }
}
const newEstimateTotal = (project: WorkspaceProject) =>
  project.estimateItems.length
    ? project.estimateItems.reduce(
        (sum, item) => sum + BigInt(item.amountKopecks),
        0n
      )
    : BigInt(project.totalKopecks)

export const ProjectEstimate = ({
  project,
  client,
}: {
  project: WorkspaceProject
  client: WorkspaceClient | undefined
}) => {
  const [printedAt] = useState(() =>
    new Intl.DateTimeFormat("ru-RU", {
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(new Date())
  )
  const total = newEstimateTotal(project)
  const recipient = client?.company || client?.name || project.clientName
  const estimateRows = project.estimateItems.length
    ? project.estimateItems
    : [
        {
          id: "project-total",
          title: project.title,
          amountKopecks: project.totalKopecks,
        },
      ]
  const paymentStages = [...project.paymentStages].sort(
    (left, right) => Date.parse(left.dueAt) - Date.parse(right.dueAt)
  )
  const hasDifference = total !== BigInt(project.totalKopecks)

  return (
    <>
      <ProjectResourceSection
        eyebrow="РАСЧЁТ СТОИМОСТИ"
        title="Смета проекта"
        description="Составьте перечень работ и распечатайте предварительную смету. Она не заменяет официальный счёт или налоговый документ."
        summary={
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <FileText size={14} aria-hidden="true" />
            По смете: <AnimatedMoney amount={total} />
          </span>
        }
        records={project.estimateItems}
        emptyMessage="Пока используется общая стоимость проекта. Добавьте отдельные позиции, если нужна детализация."
        addLabel="Добавить работу"
        deleteTitle="Удалить строку сметы?"
        getRecordTitle={(item) => item.title}
        newDraft={newDraft}
        draftFromRecord={draftFromItem}
        create={(draft) => createEstimateItem(project.id, toInput(draft))}
        update={(itemId, draft) =>
          updateEstimateItem(project.id, itemId, toInput(draft))
        }
        remove={(itemId) => deleteEstimateItem(project.id, itemId)}
        renderForm={({
          draft,
          setDraft,
          isPending,
          isEditing,
          onCancel,
          onSubmit,
        }) => (
          <form className="grid gap-3" onSubmit={onSubmit}>
            <FieldGroup className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_200px]">
              <Field>
                <FieldLabel htmlFor={`estimate-title-${project.id}`}>
                  Работа или услуга *
                </FieldLabel>
                <Input
                  id={`estimate-title-${project.id}`}
                  required
                  maxLength={200}
                  value={draft.title}
                  onChange={(event) =>
                    setDraft({ ...draft, title: event.target.value })
                  }
                  placeholder="Например: дизайн и сборка главной страницы"
                />
              </Field>
              <Field>
                <FieldLabel htmlFor={`estimate-amount-${project.id}`}>
                  Стоимость, ₽ *
                </FieldLabel>
                <Input
                  id={`estimate-amount-${project.id}`}
                  required
                  type="number"
                  min="0.01"
                  step="0.01"
                  inputMode="decimal"
                  value={draft.amount}
                  onChange={(event) =>
                    setDraft({ ...draft, amount: event.target.value })
                  }
                  placeholder="0,00"
                />
              </Field>
            </FieldGroup>
            <div className="flex flex-wrap gap-2">
              <Button className="rounded-lg" disabled={isPending}>
                {isPending
                  ? "Сохраняем…"
                  : isEditing
                    ? "Сохранить"
                    : "Добавить"}
              </Button>
              <Button
                type="button"
                variant="ghost"
                className="rounded-lg"
                onClick={onCancel}
                disabled={isPending}
              >
                Отмена
              </Button>
            </div>
          </form>
        )}
        renderRecord={(item) => (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-medium">{item.title}</p>
            <p className="font-semibold">
              <AnimatedMoney amount={item.amountKopecks} />
            </p>
          </div>
        )}
      />

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/70 bg-card/80 px-4 py-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold">
            Предварительная смета для клиента
          </p>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            В документ попадут только позиции сметы, стоимость проекта и график
            оплат — без внутренних заметок.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          className="rounded-lg"
          onClick={() => window.print()}
        >
          <Printer data-icon="inline-start" size={15} />
          Печать / PDF
        </Button>
      </div>

      <article
        className="estimate-print-document"
        aria-label="Предварительная смета"
      >
        <header className="estimate-print-header">
          <p className="estimate-print-eyebrow">ЖИЗНЬ САМУРАЯ · РАБОЧАЯ ЗОНА</p>
          <h1>Предварительная смета</h1>
          <p>Подготовлено {printedAt}</p>
        </header>
        <section className="estimate-print-meta">
          <p>
            <strong>Проект:</strong> {project.title}
          </p>
          <p>
            <strong>Заказчик:</strong> {recipient}
          </p>
          {client?.company && client.company !== client.name && (
            <p>
              <strong>Контактное лицо:</strong> {client.name}
            </p>
          )}
          {project.deadlineAt && (
            <p>
              <strong>Срок проекта:</strong> {formatDate(project.deadlineAt)}
            </p>
          )}
        </section>
        <table className="estimate-print-table">
          <thead>
            <tr>
              <th>Работа или услуга</th>
              <th>Стоимость</th>
            </tr>
          </thead>
          <tbody>
            {estimateRows.map((item) => (
              <tr key={item.id}>
                <td>{item.title}</td>
                <td>{formatMoney(item.amountKopecks)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th>Итого по смете</th>
              <th>{formatMoney(total)}</th>
            </tr>
          </tfoot>
        </table>
        {hasDifference && (
          <p className="estimate-print-note">
            Текущая согласованная стоимость проекта в карточке:{" "}
            {formatMoney(project.totalKopecks)}. Детализация сметы отличается и
            не меняет эту сумму.
          </p>
        )}
        <section className="estimate-print-payments">
          <h2>План оплаты</h2>
          {paymentStages.length ? (
            <table className="estimate-print-table">
              <thead>
                <tr>
                  <th>Этап</th>
                  <th>Срок</th>
                  <th>Сумма</th>
                </tr>
              </thead>
              <tbody>
                {paymentStages.map((stage) => (
                  <tr key={stage.id}>
                    <td>
                      {stage.title}
                      {stage.payment ? " · получено" : ""}
                    </td>
                    <td>{formatDate(stage.dueAt)}</td>
                    <td>{formatMoney(stage.amountKopecks)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p>График оплаты пока не добавлен.</p>
          )}
        </section>
        <p className="estimate-print-disclaimer">
          Это предварительный расчёт стоимости, а не официальный счёт на оплату
          или налоговый документ.
        </p>
      </article>
      {hasDifference && (
        <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <Badge variant="outline">Суммы различаются</Badge>
          Детализация сметы не меняет согласованную стоимость проекта.
        </p>
      )}
    </>
  )
}
