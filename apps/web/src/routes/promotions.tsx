import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { createFileRoute } from "@tanstack/react-router"
import {
  Archive,
  ArchiveRestore,
  CalendarDays,
  Gift,
  Pencil,
  Plus,
  X,
} from "lucide-react"
import { type FormEvent, useState } from "react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import {
  getWorkspacePromotions,
  saveWorkspacePromotions,
  type WorkspacePromotion,
} from "@/features/workspace/promotions.api"
import { ErrorState, LoadingState } from "@/features/workspace/WorkspaceUI"
import { WorkspaceLayout } from "@/features/workspace/WorkspaceLayout"

type PromotionDraft = Pick<
  WorkspacePromotion,
  "dateLabel" | "title" | "conditions"
>
type EditorState = { mode: "new" } | { mode: "edit"; promotionId: string }

const emptyDraft = (): PromotionDraft => ({
  dateLabel: "",
  title: "",
  conditions: "",
})

const PromotionForm = ({
  initial,
  isNew,
  pending,
  onCancel,
  onSave,
}: {
  initial: PromotionDraft
  isNew: boolean
  pending: boolean
  onCancel: () => void
  onSave: (draft: PromotionDraft) => void
}) => {
  const [draft, setDraft] = useState(initial)

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    onSave({
      dateLabel: draft.dateLabel.trim(),
      title: draft.title.trim(),
      conditions: draft.conditions.trim(),
    })
  }

  return (
    <Card className="workspace-panel border-primary/25">
      <CardContent className="grid gap-4 p-4 sm:p-5">
        <div>
          <p className="eyebrow">УПРАВЛЕНИЕ АКЦИЯМИ</p>
          <h2 className="mt-1 text-lg font-semibold">
            {isNew ? "Новая акция" : "Изменить акцию"}
          </h2>
        </div>
        <form className="grid gap-4" onSubmit={submit}>
          <FieldGroup className="grid gap-3 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="promotion-date">Дата или повод *</FieldLabel>
              <Input
                id="promotion-date"
                required
                maxLength={80}
                value={draft.dateLabel}
                onChange={(event) =>
                  setDraft({ ...draft, dateLabel: event.target.value })
                }
                placeholder="К 25 января"
              />
              <p className="text-xs text-muted-foreground">
                Можно указать сезонную дату обычным текстом.
              </p>
            </Field>
            <Field>
              <FieldLabel htmlFor="promotion-title">Название *</FieldLabel>
              <Input
                id="promotion-title"
                required
                maxLength={160}
                value={draft.title}
                onChange={(event) =>
                  setDraft({ ...draft, title: event.target.value })
                }
                placeholder="Например, Идея в сайт"
              />
            </Field>
            <Field className="sm:col-span-2">
              <FieldLabel htmlFor="promotion-conditions">Условия *</FieldLabel>
              <Textarea
                id="promotion-conditions"
                required
                maxLength={2000}
                rows={4}
                value={draft.conditions}
                onChange={(event) =>
                  setDraft({ ...draft, conditions: event.target.value })
                }
                placeholder="Что входит в предложение и до какого срока оно действует?"
              />
              <p className="text-xs text-muted-foreground">
                До 2000 символов. Условия сохраняются вместе с акцией.
              </p>
            </Field>
          </FieldGroup>
          <div className="flex flex-wrap gap-2 border-t border-border/60 pt-3">
            <Button className="rounded-lg" disabled={pending}>
              {pending ? "Сохраняем…" : "Сохранить акцию"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="rounded-lg"
              onClick={onCancel}
              disabled={pending}
            >
              <X data-icon="inline-start" size={15} /> Отмена
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  )
}

const PromotionCard = ({
  promotion,
  disabled,
  onEdit,
  onToggleActive,
}: {
  promotion: WorkspacePromotion
  disabled: boolean
  onEdit: () => void
  onToggleActive: () => void
}) => (
  <Card className="workspace-panel">
    <CardContent className="grid gap-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className="list-marker mt-0.5 grid size-10 shrink-0 place-items-center rounded-xl">
            <Gift size={18} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <Badge variant="outline" className="gap-1.5">
                <CalendarDays size={13} aria-hidden="true" />
                {promotion.dateLabel}
              </Badge>
              {!promotion.active && <Badge variant="secondary">В архиве</Badge>}
            </div>
            <h2 className="text-base font-semibold">{promotion.title}</h2>
          </div>
        </div>
      </div>
      <p className="max-w-3xl text-sm leading-relaxed whitespace-pre-line text-muted-foreground">
        {promotion.conditions}
      </p>
      <div className="flex flex-wrap gap-2 border-t border-border/70 pt-3">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="rounded-lg"
          onClick={onEdit}
          disabled={disabled}
        >
          <Pencil data-icon="inline-start" size={15} /> Изменить
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="rounded-lg text-muted-foreground"
          onClick={onToggleActive}
          disabled={disabled}
        >
          {promotion.active ? (
            <>
              <Archive data-icon="inline-start" size={15} /> В архив
            </>
          ) : (
            <>
              <ArchiveRestore data-icon="inline-start" size={15} /> Вернуть в
              акции
            </>
          )}
        </Button>
      </div>
    </CardContent>
  </Card>
)

const PromotionsPage = () => {
  const queryClient = useQueryClient()
  const query = useQuery({
    queryKey: ["workspace", "promotions"],
    queryFn: getWorkspacePromotions,
  })
  const [editor, setEditor] = useState<EditorState | null>(null)
  const promotions = query.data?.promotions ?? []
  const editingPromotion =
    editor?.mode === "edit"
      ? promotions.find((promotion) => promotion.id === editor.promotionId)
      : undefined

  const saveMutation = useMutation({
    mutationFn: saveWorkspacePromotions,
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ["workspace", "promotions"],
      })
      setEditor(null)
      toast.success("Акции сохранены.")
    },
    onError: (error) =>
      toast.error(
        error instanceof Error ? error.message : "Не удалось сохранить акции."
      ),
  })

  const saveDraft = (draft: PromotionDraft) => {
    if (editor?.mode === "edit") {
      saveMutation.mutate(
        promotions.map((promotion) =>
          promotion.id === editor.promotionId
            ? { ...promotion, ...draft }
            : promotion
        )
      )
      return
    }
    saveMutation.mutate([
      {
        id: crypto.randomUUID(),
        ...draft,
        active: true,
      },
      ...promotions,
    ])
  }

  const toggleActive = (promotion: WorkspacePromotion) => {
    saveMutation.mutate(
      promotions.map((item) =>
        item.id === promotion.id ? { ...item, active: !item.active } : item
      )
    )
  }

  const activePromotions = promotions.filter((promotion) => promotion.active)
  const archivedPromotions = promotions.filter((promotion) => !promotion.active)

  return (
    <WorkspaceLayout
      title="Акции"
      description="Управляйте сезонными предложениями и их условиями. Изменения сохраняются в закрытой рабочей зоне."
      action={
        !editor && query.data ? (
          <Button
            className="rounded-xl"
            onClick={() => setEditor({ mode: "new" })}
          >
            <Plus data-icon="inline-start" size={16} />
            Добавить акцию
          </Button>
        ) : undefined
      }
    >
      <Card className="workspace-panel border-primary/20">
        <CardContent className="flex items-start gap-3 p-4 sm:p-5">
          <span className="list-marker mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl">
            <Gift size={17} aria-hidden="true" />
          </span>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Акции можно редактировать, добавлять и убирать в архив. Этот раздел
            предназначен для управления в админке; он сам по себе не меняет
            публичную страницу сайта.
          </p>
        </CardContent>
      </Card>

      {editor && query.data && (
        <PromotionForm
          key={editor.mode === "new" ? "new-promotion" : editor.promotionId}
          initial={editingPromotion ?? emptyDraft()}
          isNew={editor.mode === "new"}
          pending={saveMutation.isPending}
          onCancel={() => setEditor(null)}
          onSave={saveDraft}
        />
      )}

      {query.isPending && <LoadingState label="Загружаем акции…" />}
      {query.isError && <ErrorState onRetry={() => void query.refetch()} />}
      {query.isSuccess && promotions.length === 0 && (
        <Card className="workspace-panel">
          <CardContent className="flex flex-col items-center gap-3 p-8 text-center">
            <span className="list-marker grid size-12 place-items-center rounded-2xl">
              <Gift size={21} aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-semibold">Акций пока нет</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Добавьте предложение — оно появится в этом списке.
              </p>
            </div>
          </CardContent>
        </Card>
      )}
      {activePromotions.length > 0 && (
        <section className="grid gap-3" aria-label="Активные акции">
          {activePromotions.map((promotion) => (
            <PromotionCard
              key={promotion.id}
              promotion={promotion}
              disabled={editor !== null || saveMutation.isPending}
              onEdit={() =>
                setEditor({ mode: "edit", promotionId: promotion.id })
              }
              onToggleActive={() => toggleActive(promotion)}
            />
          ))}
        </section>
      )}
      {archivedPromotions.length > 0 && (
        <section className="grid gap-3" aria-label="Архив акций">
          <div>
            <p className="eyebrow">АРХИВ</p>
            <h2 className="mt-1 text-lg font-semibold">Скрытые акции</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Архивные акции остаются сохранёнными и их можно вернуть.
            </p>
          </div>
          {archivedPromotions.map((promotion) => (
            <PromotionCard
              key={promotion.id}
              promotion={promotion}
              disabled={editor !== null || saveMutation.isPending}
              onEdit={() =>
                setEditor({ mode: "edit", promotionId: promotion.id })
              }
              onToggleActive={() => toggleActive(promotion)}
            />
          ))}
        </section>
      )}
    </WorkspaceLayout>
  )
}

export const Route = createFileRoute("/promotions")({
  component: PromotionsPage,
})
