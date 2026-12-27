import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { createFileRoute } from "@tanstack/react-router"
import {
  ArchiveRestore,
  Image as ImageIcon,
  Pencil,
  Plus,
  X,
} from "lucide-react"
import { type FormEvent, useEffect, useRef, useState } from "react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import {
  createPortfolioItem,
  getPortfolioItems,
  type PortfolioItemInput,
  type WorkspacePortfolioItem,
  updatePortfolioItem,
  uploadPortfolioImage,
} from "@/features/workspace/portfolio.api"
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/features/workspace/WorkspaceUI"
import { WorkspaceLayout } from "@/features/workspace/WorkspaceLayout"

const emptyDraft = (): PortfolioDraft => ({
  title: "",
  badge: "Проект",
  description: "",
  highlightsText: "",
  active: true,
  position: 0,
})

type PortfolioDraft = Omit<PortfolioItemInput, "highlights"> & {
  highlightsText: string
}

type SavePortfolioInput = {
  itemId: string | null
  input: PortfolioItemInput
  imageFile: File | null
}

class SavedWithoutImageError extends Error {
  readonly item: WorkspacePortfolioItem

  constructor(item: WorkspacePortfolioItem, cause: unknown) {
    super(
      cause instanceof Error
        ? `Работа сохранена, но изображение не загрузилось: ${cause.message}`
        : "Работа сохранена, но изображение не загрузилось. Его можно добавить позже."
    )
    this.name = "SavedWithoutImageError"
    this.item = item
  }
}

const draftFromItem = (item: WorkspacePortfolioItem): PortfolioDraft => ({
  title: item.title,
  badge: item.badge,
  description: item.description,
  highlightsText: item.highlights.join("\n"),
  active: item.active,
  position: item.position,
})

const splitLines = (value: string) =>
  value
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)

const PortfolioForm = ({
  initial,
  imageUrl,
  pending,
  onCancel,
  onSave,
}: {
  initial: PortfolioDraft
  imageUrl: string | null
  pending: boolean
  onCancel: () => void
  onSave: (input: PortfolioItemInput, imageFile: File | null) => void
}) => {
  const [draft, setDraft] = useState(initial)
  const [imageFile, setImageFile] = useState<File | null>(null)
  const [localPreview, setLocalPreview] = useState<string | null>(null)
  const previewRef = useRef<string | null>(null)

  useEffect(
    () => () => {
      if (previewRef.current) URL.revokeObjectURL(previewRef.current)
    },
    []
  )

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const highlights = splitLines(draft.highlightsText)
    if (highlights.length > 6) {
      toast.error("Можно добавить не больше шести пунктов.")
      return
    }
    onSave(
      {
        title: draft.title.trim(),
        badge: draft.badge.trim(),
        description: draft.description.trim(),
        highlights,
        active: draft.active,
        position: draft.position,
      },
      imageFile
    )
  }

  const chooseImage = (file: File | null) => {
    if (previewRef.current) URL.revokeObjectURL(previewRef.current)
    previewRef.current = file ? URL.createObjectURL(file) : null
    setLocalPreview(previewRef.current)
    setImageFile(file)
  }

  const preview = localPreview ?? imageUrl

  return (
    <Card className="workspace-panel">
      <CardContent className="p-4 sm:p-5">
        <div className="mb-4">
          <p className="eyebrow">ПРИМЕРЫ РАБОТ</p>
          <h2 className="mt-1 text-lg font-semibold">
            {imageUrl || initial.title
              ? "Редактировать работу"
              : "Новая работа"}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Опишите задачу, для кого сделан сайт, его страницы и функции. Если
            это демонстрационный пример, так и укажите; скрытые работы останутся
            в админке, но не будут видны посетителям.
          </p>
        </div>
        <form className="grid gap-4" onSubmit={submit}>
          <FieldGroup className="grid gap-3 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="portfolio-title">
                Название работы *
              </FieldLabel>
              <Input
                id="portfolio-title"
                required
                maxLength={160}
                value={draft.title}
                onChange={(event) =>
                  setDraft({ ...draft, title: event.target.value })
                }
                placeholder="Например, сайт кофейни"
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="portfolio-badge">
                Подпись-категория *
              </FieldLabel>
              <Input
                id="portfolio-badge"
                required
                maxLength={80}
                value={draft.badge}
                onChange={(event) =>
                  setDraft({ ...draft, badge: event.target.value })
                }
                placeholder="Клиентский проект или демонстрационный пример"
              />
            </Field>
            <Field className="sm:col-span-2">
              <FieldLabel htmlFor="portfolio-description">
                Коротко о работе *
              </FieldLabel>
              <Textarea
                id="portfolio-description"
                required
                maxLength={2000}
                rows={4}
                value={draft.description}
                onChange={(event) =>
                  setDraft({ ...draft, description: event.target.value })
                }
                placeholder="Для кого сайт, какую задачу решает, какие страницы и функции сделаны? Уточните, если это демонстрационный пример."
              />
            </Field>
            <Field className="sm:col-span-2">
              <FieldLabel htmlFor="portfolio-highlights">
                Что особенно важно — до 6 пунктов
              </FieldLabel>
              <Textarea
                id="portfolio-highlights"
                maxLength={1100}
                rows={4}
                value={draft.highlightsText}
                onChange={(event) =>
                  setDraft({ ...draft, highlightsText: event.target.value })
                }
                placeholder={
                  "Адаптация для телефона\nФорма заявки\nУдобная структура"
                }
              />
              <p className="text-xs leading-relaxed text-muted-foreground">
                Каждый пункт — с новой строки. Не указывайте личные данные и
                материалы клиента без его согласия.
              </p>
            </Field>
            <Field>
              <FieldLabel htmlFor="portfolio-position">
                Порядок показа
              </FieldLabel>
              <Input
                id="portfolio-position"
                type="number"
                min={0}
                max={10000}
                step={1}
                value={draft.position}
                onChange={(event) =>
                  setDraft({
                    ...draft,
                    position: Number(event.target.value) || 0,
                  })
                }
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="portfolio-image">
                Обложка PNG, JPG или WebP
              </FieldLabel>
              <Input
                id="portfolio-image"
                type="file"
                accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
                onChange={(event) =>
                  chooseImage(event.target.files?.[0] ?? null)
                }
              />
              <p className="text-xs text-muted-foreground">
                До 8 МиБ. Новая обложка заменит текущую.
              </p>
            </Field>
          </FieldGroup>

          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border/70 bg-background/60 p-3 text-sm">
            <Checkbox
              checked={draft.active}
              onCheckedChange={(checked) =>
                setDraft({ ...draft, active: checked === true })
              }
              aria-label="Показывать работу на сайте"
            />
            <span>
              <span className="block font-semibold">Показывать на сайте</span>
              <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
                Если снять отметку, работа останется здесь и её можно будет
                вернуть позже.
              </span>
            </span>
          </label>

          {preview ? (
            <div className="overflow-hidden rounded-xl border border-border/70 bg-muted/30">
              <img
                src={preview}
                alt="Предпросмотр обложки работы"
                className="max-h-72 w-full object-contain"
              />
            </div>
          ) : (
            <div className="flex min-h-32 items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-muted/20 text-sm text-muted-foreground">
              <ImageIcon size={18} aria-hidden="true" />
              Обложка ещё не добавлена
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <Button className="rounded-lg" disabled={pending}>
              {pending ? "Сохраняем…" : "Сохранить работу"}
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

const PortfolioCard = ({
  item,
  pending,
  onEdit,
  onToggle,
}: {
  item: WorkspacePortfolioItem
  pending: boolean
  onEdit: () => void
  onToggle: () => void
}) => (
  <Card className="workspace-panel">
    <CardContent className="grid gap-4 p-4 sm:grid-cols-[150px_minmax(0,1fr)] sm:p-5">
      <div className="flex min-h-32 items-center justify-center overflow-hidden rounded-xl border border-border/70 bg-muted/30">
        {item.imageUrl ? (
          <img
            src={item.imageUrl}
            alt={`Обложка: ${item.title}`}
            className="h-full max-h-40 w-full object-cover"
            loading="lazy"
          />
        ) : (
          <ImageIcon
            size={24}
            className="text-muted-foreground"
            aria-hidden="true"
          />
        )}
      </div>
      <div className="min-w-0">
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <Badge variant="outline">{item.badge}</Badge>
          {item.active ? (
            <Badge>На сайте</Badge>
          ) : (
            <Badge variant="secondary">Скрыта</Badge>
          )}
          <span className="text-xs text-muted-foreground">
            Позиция {item.position + 1}
          </span>
        </div>
        <h2 className="text-base font-semibold">{item.title}</h2>
        <p className="mt-2 text-sm leading-relaxed whitespace-pre-wrap text-muted-foreground">
          {item.description}
        </p>
        {item.highlights.length > 0 && (
          <ul className="mt-3 grid gap-1.5 text-sm text-muted-foreground">
            {item.highlights.map((highlight) => (
              <li key={highlight}>• {highlight}</li>
            ))}
          </ul>
        )}
        <div className="mt-4 flex flex-wrap gap-2 border-t border-border/70 pt-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="rounded-lg"
            onClick={onEdit}
          >
            <Pencil data-icon="inline-start" size={15} /> Изменить
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="rounded-lg"
            disabled={pending}
            onClick={onToggle}
          >
            <ArchiveRestore data-icon="inline-start" size={15} />
            {item.active ? "Скрыть с сайта" : "Показать на сайте"}
          </Button>
        </div>
      </div>
    </CardContent>
  </Card>
)

const PortfolioPage = () => {
  const queryClient = useQueryClient()
  const query = useQuery({
    queryKey: ["portfolio-items"],
    queryFn: getPortfolioItems,
  })
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<WorkspacePortfolioItem | null>(null)

  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: ["portfolio-items"] })

  const saveMutation = useMutation({
    mutationFn: async ({ itemId, input, imageFile }: SavePortfolioInput) => {
      let item = itemId
        ? (await updatePortfolioItem(itemId, input)).item
        : (await createPortfolioItem(input)).item
      if (imageFile) {
        try {
          item = (await uploadPortfolioImage(item.id, imageFile)).item
        } catch (error) {
          throw new SavedWithoutImageError(item, error)
        }
      }
      return item
    },
    onSuccess: async () => {
      await refresh()
      setAdding(false)
      setEditing(null)
      toast.success("Пример работы сохранён.")
    },
    onError: async (error) => {
      if (error instanceof SavedWithoutImageError) {
        setAdding(false)
        setEditing(error.item)
        await refresh()
        toast.error(error.message)
        return
      }
      toast.error(
        error instanceof Error ? error.message : "Не удалось сохранить работу."
      )
    },
  })

  const statusMutation = useMutation({
    mutationFn: ({ itemId, active }: { itemId: string; active: boolean }) =>
      updatePortfolioItem(itemId, { active }),
    onSuccess: async (_result, variables) => {
      await refresh()
      toast.success(
        variables.active
          ? "Работа опубликована на сайте."
          : "Работа скрыта с сайта."
      )
    },
    onError: (error) =>
      toast.error(
        error instanceof Error
          ? error.message
          : "Не удалось изменить показ работы."
      ),
  })

  const items = query.data?.items ?? []

  return (
    <WorkspaceLayout
      title="Примеры работ"
      description="Добавляйте проекты, редактируйте описание и обложки, а готовые карточки показывайте на главной странице сайта."
      action={
        !adding && !editing ? (
          <Button className="rounded-xl" onClick={() => setAdding(true)}>
            <Plus data-icon="inline-start" size={16} />
            Добавить работу
          </Button>
        ) : undefined
      }
    >
      <Card className="workspace-panel border-primary/20">
        <CardContent className="p-4 sm:p-5">
          <p className="text-sm leading-relaxed text-muted-foreground">
            В примерах показывайте только те изображения и результаты, которые
            можно публиковать. Скрытие убирает карточку с сайта, но сохраняет её
            в админке.
          </p>
        </CardContent>
      </Card>

      {(adding || editing) && (
        <PortfolioForm
          key={editing?.id ?? "new-portfolio-item"}
          initial={editing ? draftFromItem(editing) : emptyDraft()}
          imageUrl={editing?.imageUrl ?? null}
          pending={saveMutation.isPending}
          onCancel={() => {
            setAdding(false)
            setEditing(null)
          }}
          onSave={(input, imageFile) =>
            saveMutation.mutate({
              itemId: editing?.id ?? null,
              input,
              imageFile,
            })
          }
        />
      )}

      {query.isPending && <LoadingState label="Загружаем примеры работ…" />}
      {query.isError && <ErrorState onRetry={() => void query.refetch()} />}
      {query.isSuccess && items.length === 0 && !adding && (
        <Card className="workspace-panel">
          <CardContent className="p-5">
            <EmptyState
              title="Примеров работ пока нет"
              description="Добавьте первый проект — он появится на главной странице после публикации."
              action={
                <Button
                  className="mt-2 rounded-xl"
                  onClick={() => setAdding(true)}
                >
                  <Plus data-icon="inline-start" size={16} /> Добавить работу
                </Button>
              }
            />
          </CardContent>
        </Card>
      )}
      {items.length > 0 && (
        <section className="grid gap-3" aria-label="Все примеры работ">
          {items.map((item) => (
            <PortfolioCard
              key={item.id}
              item={item}
              pending={statusMutation.isPending}
              onEdit={() => {
                setAdding(false)
                setEditing(item)
              }}
              onToggle={() =>
                statusMutation.mutate({ itemId: item.id, active: !item.active })
              }
            />
          ))}
        </section>
      )}
    </WorkspaceLayout>
  )
}

export const Route = createFileRoute("/portfolio")({
  component: PortfolioPage,
})
