import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { createFileRoute } from "@tanstack/react-router"
import {
  Archive,
  ArchiveRestore,
  ClipboardCopy,
  Pencil,
  Plus,
  Tags,
  Timer,
  X,
} from "lucide-react"
import { type FormEvent, useState } from "react"
import { toast } from "sonner"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import {
  createServicePrice,
  getServicePrices,
  updateServicePrice,
  type ServicePriceItemInput,
  type WorkspaceServicePriceItem,
} from "@/features/workspace/service-prices.api"
import { ErrorState, LoadingState } from "@/features/workspace/WorkspaceUI"
import {
  formatMoney,
  rublesToKopecks,
} from "@/features/workspace/workspace.api"
import {
  formatPromotionEndDate,
  isServicePromotionActive,
} from "@/lib/servicePricing"
import { LeadEstimateSettings } from "@/features/workspace/LeadEstimateSettings"
import { WorkspaceLayout } from "@/features/workspace/WorkspaceLayout"

type PriceDraft = Omit<
  ServicePriceItemInput,
  "priceKopecks" | "promotionPriceKopecks" | "promotionEndsOn"
> & {
  price: string
  promotionPrice: string
  promotionEndsOn: string
}

const emptyDraft = (): PriceDraft => ({
  title: "",
  category: "Сайты на шаблоне",
  description: "",
  price: "",
  promotionPrice: "",
  promotionEndsOn: "",
  estimatedTime: "",
  active: true,
  position: 0,
})

const draftFromItem = (item: WorkspaceServicePriceItem): PriceDraft => {
  const price = BigInt(item.priceKopecks)
  return {
    title: item.title,
    category: item.category,
    description: item.description,
    price: `${price / 100n}.${(price % 100n).toString().padStart(2, "0")}`,
    promotionPrice: item.promotionPriceKopecks
      ? `${BigInt(item.promotionPriceKopecks) / 100n}.${(BigInt(item.promotionPriceKopecks) % 100n).toString().padStart(2, "0")}`
      : "",
    promotionEndsOn: item.promotionEndsOn ?? "",
    estimatedTime: item.estimatedTime,
    active: item.active,
    position: item.position,
  }
}

const ServicePriceForm = ({
  initial,
  pending,
  onCancel,
  onSave,
}: {
  initial: PriceDraft
  pending: boolean
  onCancel: () => void
  onSave: (input: ServicePriceItemInput) => void
}) => {
  const [draft, setDraft] = useState(initial)

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const priceKopecks = rublesToKopecks(draft.price)
    if (!priceKopecks) {
      toast.error("Укажите положительную цену в рублях.")
      return
    }
    const promotionPriceKopecks = draft.promotionPrice.trim()
      ? rublesToKopecks(draft.promotionPrice)
      : null
    if (draft.promotionPrice.trim() && !promotionPriceKopecks) {
      toast.error("Укажите положительную акционную цену в рублях.")
      return
    }
    const promotionEndsOn = draft.promotionEndsOn || null
    if ((promotionPriceKopecks === null) !== (promotionEndsOn === null)) {
      toast.error("Для акции укажите и цену, и дату окончания.")
      return
    }
    if (
      promotionPriceKopecks !== null &&
      BigInt(promotionPriceKopecks) >= BigInt(priceKopecks)
    ) {
      toast.error("Акционная цена должна быть ниже обычной.")
      return
    }
    onSave({
      title: draft.title.trim(),
      category: draft.category.trim(),
      description: draft.description.trim(),
      priceKopecks,
      promotionPriceKopecks,
      promotionEndsOn,
      estimatedTime: draft.estimatedTime.trim(),
      active: draft.active,
      position: draft.position,
    })
  }

  return (
    <form
      className="grid gap-4 rounded-xl border border-border/70 bg-background/70 p-4"
      onSubmit={submit}
    >
      <FieldGroup className="grid gap-3 sm:grid-cols-2">
        <Field>
          <FieldLabel htmlFor="service-price-title">Услуга *</FieldLabel>
          <Input
            id="service-price-title"
            required
            maxLength={160}
            value={draft.title}
            onChange={(event) =>
              setDraft({ ...draft, title: event.target.value })
            }
            placeholder="Например, лендинг на шаблоне"
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="service-price-category">Категория *</FieldLabel>
          <Input
            id="service-price-category"
            required
            maxLength={80}
            value={draft.category}
            onChange={(event) =>
              setDraft({ ...draft, category: event.target.value })
            }
            placeholder="Сайты на шаблоне"
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="service-price-amount">
            Обычная цена от, ₽ *
          </FieldLabel>
          <Input
            id="service-price-amount"
            required
            inputMode="decimal"
            value={draft.price}
            onChange={(event) =>
              setDraft({ ...draft, price: event.target.value })
            }
            placeholder="15 000"
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="service-price-promotion-amount">
            Цена по акции от, ₽
          </FieldLabel>
          <Input
            id="service-price-promotion-amount"
            inputMode="decimal"
            value={draft.promotionPrice}
            onChange={(event) =>
              setDraft({ ...draft, promotionPrice: event.target.value })
            }
            placeholder="49 500"
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="service-price-promotion-end">
            Акция действует до включительно
          </FieldLabel>
          <Input
            id="service-price-promotion-end"
            type="date"
            value={draft.promotionEndsOn}
            onChange={(event) =>
              setDraft({ ...draft, promotionEndsOn: event.target.value })
            }
          />
        </Field>
        <p className="text-xs leading-relaxed text-muted-foreground sm:col-span-2">
          Для акции заполните оба поля. Дата окончания включительна и
          рассчитывается по московскому времени; чтобы убрать акцию, очистите
          цену и дату.
        </p>
        <Field>
          <FieldLabel htmlFor="service-price-time">
            Ориентир по сроку
          </FieldLabel>
          <Input
            id="service-price-time"
            maxLength={80}
            value={draft.estimatedTime}
            onChange={(event) =>
              setDraft({ ...draft, estimatedTime: event.target.value })
            }
            placeholder="3–5 рабочих дней"
          />
        </Field>
        <Field className="sm:col-span-2">
          <FieldLabel htmlFor="service-price-description">
            Что входит в услугу
          </FieldLabel>
          <Textarea
            id="service-price-description"
            maxLength={2000}
            rows={4}
            value={draft.description}
            onChange={(event) =>
              setDraft({ ...draft, description: event.target.value })
            }
            placeholder="Опишите состав работ и ограничения"
          />
        </Field>
      </FieldGroup>
      <div className="flex flex-wrap gap-2">
        <Button className="rounded-lg" disabled={pending}>
          {pending ? "Сохраняем…" : "Сохранить услугу"}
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
  )
}

const ServicePriceCard = ({
  item,
  onEdit,
  onArchive,
  onRestore,
}: {
  item: WorkspaceServicePriceItem
  onEdit: () => void
  onArchive: () => void
  onRestore: () => void
}) => {
  const promotionActive = isServicePromotionActive(item)

  const copyForClient = async () => {
    const text = [
      promotionActive && item.promotionPriceKopecks && item.promotionEndsOn
        ? `${item.title} — от ${formatMoney(item.promotionPriceKopecks)} вместо ${formatMoney(item.priceKopecks)} до ${formatPromotionEndDate(item.promotionEndsOn)}`
        : `${item.title} — от ${formatMoney(item.priceKopecks)}`,
      item.estimatedTime ? `Срок: ${item.estimatedTime}` : "",
      item.description,
      "Итоговая стоимость уточняется после обсуждения объёма работ и материалов.",
      "Лицензия шаблона, домен, тариф платформы, отдельный копирайтинг и фотосъёмка оплачиваются отдельно, если понадобятся.",
    ]
      .filter(Boolean)
      .join("\n")
    try {
      await navigator.clipboard.writeText(text)
      toast.success("Описание и цена скопированы.")
    } catch {
      toast.error(
        "Не удалось скопировать текст. Проверьте разрешение браузера."
      )
    }
  }

  return (
    <Card className="workspace-panel">
      <CardContent className="grid gap-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <Badge variant="outline">{item.category}</Badge>
              {!item.active && <Badge variant="secondary">В архиве</Badge>}
            </div>
            <h2 className="text-base font-semibold">{item.title}</h2>
          </div>
          <div className="shrink-0 text-right">
            {promotionActive && item.promotionPriceKopecks ? (
              <>
                <p className="text-xs font-medium text-muted-foreground line-through">
                  {formatMoney(item.priceKopecks)}
                </p>
                <p className="text-lg font-bold text-primary">
                  от {formatMoney(item.promotionPriceKopecks)}
                </p>
                {item.promotionEndsOn && (
                  <p className="text-xs text-muted-foreground">
                    до {formatPromotionEndDate(item.promotionEndsOn)}
                  </p>
                )}
              </>
            ) : (
              <>
                <p className="text-lg font-bold text-primary">
                  от {formatMoney(item.priceKopecks)}
                </p>
                {item.promotionEndsOn && (
                  <p className="text-xs text-muted-foreground">
                    Акция завершилась{" "}
                    {formatPromotionEndDate(item.promotionEndsOn)}
                  </p>
                )}
              </>
            )}
          </div>
        </div>
        {item.description && (
          <p className="text-sm leading-relaxed text-muted-foreground">
            {item.description}
          </p>
        )}
        {item.estimatedTime && (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Timer size={15} aria-hidden="true" />
            Ориентир: {item.estimatedTime}
          </p>
        )}
        <div className="flex flex-wrap gap-2 border-t border-border/70 pt-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="rounded-lg"
            onClick={() => void copyForClient()}
          >
            <ClipboardCopy data-icon="inline-start" size={15} />
            Скопировать текст
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="rounded-lg"
            onClick={onEdit}
          >
            <Pencil data-icon="inline-start" size={15} /> Изменить
          </Button>
          {item.active ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="rounded-lg text-muted-foreground"
              onClick={onArchive}
            >
              <Archive data-icon="inline-start" size={15} /> В архив
            </Button>
          ) : (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="rounded-lg"
              onClick={onRestore}
            >
              <ArchiveRestore data-icon="inline-start" size={15} /> Вернуть в
              прайс
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  )
}

const PriceListPage = () => {
  const queryClient = useQueryClient()
  const query = useQuery({
    queryKey: ["service-prices"],
    queryFn: getServicePrices,
  })
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<WorkspaceServicePriceItem | null>(null)
  const [archiving, setArchiving] = useState<WorkspaceServicePriceItem | null>(
    null
  )
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: ["service-prices"] })

  const saveMutation = useMutation({
    mutationFn: ({
      itemId,
      input,
    }: {
      itemId: string | null
      input: ServicePriceItemInput
    }) =>
      itemId ? updateServicePrice(itemId, input) : createServicePrice(input),
    onSuccess: async () => {
      await refresh()
      setAdding(false)
      setEditing(null)
      toast.success("Прайс сохранён.")
    },
    onError: (error) =>
      toast.error(
        error instanceof Error ? error.message : "Не удалось сохранить прайс."
      ),
  })

  const activeMutation = useMutation({
    mutationFn: ({ itemId, active }: { itemId: string; active: boolean }) =>
      updateServicePrice(itemId, { active }),
    onSuccess: async (_result, variables) => {
      await refresh()
      setArchiving(null)
      toast.success(
        variables.active
          ? "Услуга возвращена в прайс."
          : "Услуга убрана в архив."
      )
    },
    onError: (error) =>
      toast.error(
        error instanceof Error ? error.message : "Не удалось изменить статус."
      ),
  })

  const items = query.data?.items ?? []
  const activeItems = items.filter((item) => item.active)
  const archivedItems = items.filter((item) => !item.active)

  return (
    <WorkspaceLayout
      title="Прайс услуг"
      description="Ваш внутренний каталог цен и сроков. Выберите услугу при создании проекта — цена подставится автоматически."
      action={
        !adding && !editing ? (
          <Button className="rounded-xl" onClick={() => setAdding(true)}>
            <Plus data-icon="inline-start" size={16} />
            Добавить услугу
          </Button>
        ) : undefined
      }
    >
      <LeadEstimateSettings />

      <Card className="workspace-panel border-primary/20">
        <CardContent className="p-4 sm:p-5">
          <p className="text-sm leading-relaxed text-muted-foreground">
            Это стартовые ориентиры, а не фиксированная оферта. Цена и срок
            уточняются по объёму работ и готовности материалов. Лицензия
            шаблона, домен, тариф платформы, отдельный копирайтинг и фотосъёмка
            в базовую цену не входят. Изменения здесь не меняют стоимость уже
            созданных проектов.
          </p>
        </CardContent>
      </Card>

      {(adding || editing) && (
        <Card className="workspace-panel">
          <CardContent className="p-4 sm:p-5">
            <div className="mb-4">
              <p className="eyebrow">КАТАЛОГ УСЛУГ</p>
              <h2 className="mt-1 text-lg font-semibold">
                {editing ? "Изменить услугу" : "Новая услуга"}
              </h2>
            </div>
            <ServicePriceForm
              key={editing?.id ?? "new-service-price"}
              initial={editing ? draftFromItem(editing) : emptyDraft()}
              pending={saveMutation.isPending}
              onCancel={() => {
                setAdding(false)
                setEditing(null)
              }}
              onSave={(input) =>
                saveMutation.mutate({ itemId: editing?.id ?? null, input })
              }
            />
          </CardContent>
        </Card>
      )}

      {query.isPending && <LoadingState label="Загружаем прайс…" />}
      {query.isError && <ErrorState onRetry={() => void query.refetch()} />}
      {query.isSuccess && activeItems.length === 0 && (
        <Card className="workspace-panel">
          <CardContent className="p-5">
            <div className="flex items-start gap-3">
              <span className="list-marker">
                <Tags size={17} aria-hidden="true" />
              </span>
              <div>
                <h2 className="font-semibold">Активных услуг пока нет</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Добавьте услугу, и она появится в выборе при создании проекта.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}
      {activeItems.length > 0 && (
        <section className="grid gap-3" aria-label="Активные услуги">
          {activeItems.map((item) => (
            <ServicePriceCard
              key={item.id}
              item={item}
              onEdit={() => {
                setAdding(false)
                setEditing(item)
              }}
              onArchive={() => setArchiving(item)}
              onRestore={() =>
                activeMutation.mutate({ itemId: item.id, active: true })
              }
            />
          ))}
        </section>
      )}
      {archivedItems.length > 0 && (
        <section className="grid gap-3">
          <div>
            <p className="eyebrow">АРХИВ</p>
            <h2 className="mt-1 text-lg font-semibold">Скрытые услуги</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Их не будет в списке при создании новых проектов. Сами записи и
              цены останутся сохранены.
            </p>
          </div>
          {archivedItems.map((item) => (
            <ServicePriceCard
              key={item.id}
              item={item}
              onEdit={() => {
                setAdding(false)
                setEditing(item)
              }}
              onArchive={() => setArchiving(item)}
              onRestore={() =>
                activeMutation.mutate({ itemId: item.id, active: true })
              }
            />
          ))}
        </section>
      )}

      <AlertDialog
        open={archiving !== null}
        onOpenChange={(open) => {
          if (!open && !activeMutation.isPending) setArchiving(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Убрать услугу из выбора?</AlertDialogTitle>
            <AlertDialogDescription>
              «{archiving?.title}» останется в архиве и будет доступна для
              восстановления. В уже созданных проектах ничего не изменится.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={activeMutation.isPending}>
              Оставить
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={activeMutation.isPending}
              onClick={(event) => {
                event.preventDefault()
                if (archiving)
                  activeMutation.mutate({ itemId: archiving.id, active: false })
              }}
            >
              {activeMutation.isPending ? "Убираем…" : "В архив"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </WorkspaceLayout>
  )
}

export const Route = createFileRoute("/price-list")({
  component: PriceListPage,
})
