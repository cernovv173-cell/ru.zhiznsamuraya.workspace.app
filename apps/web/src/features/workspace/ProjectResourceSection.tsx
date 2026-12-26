import { useMutation, useQueryClient } from "@tanstack/react-query"
import { type FormEvent, type ReactNode, useState } from "react"
import { toast } from "sonner"
import { ChevronDown, ChevronUp, Pencil, Plus, Trash2, X } from "lucide-react"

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
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible"

type Identified = { id: string }

type ResourceFormProps<Draft> = {
  draft: Draft
  setDraft: (draft: Draft) => void
  isPending: boolean
  isEditing: boolean
  onCancel: () => void
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
}

type ProjectResourceSectionProps<RecordType extends Identified, Draft> = {
  eyebrow: string
  title: string
  description: string
  summary: ReactNode
  records: RecordType[]
  emptyMessage: string
  addLabel: string
  deleteTitle: string
  getRecordTitle: (record: RecordType) => string
  newDraft: () => Draft
  draftFromRecord: (record: RecordType) => Draft
  create: (draft: Draft) => Promise<unknown>
  update: (recordId: string, draft: Draft) => Promise<unknown>
  remove: (recordId: string) => Promise<unknown>
  renderForm: (props: ResourceFormProps<Draft>) => ReactNode
  renderRecord: (record: RecordType) => ReactNode
}

export const ProjectResourceSection = <RecordType extends Identified, Draft>(
  props: ProjectResourceSectionProps<RecordType, Draft>
) => {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const [adding, setAdding] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [draft, setDraft] = useState(props.newDraft)
  const [recordToDelete, setRecordToDelete] = useState<RecordType | null>(null)

  const resetForm = () => {
    setAdding(false)
    setEditingId(null)
    setDraft(props.newDraft())
  }
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: ["workspace"] })
  const saveMutation = useMutation({
    mutationFn: () =>
      editingId ? props.update(editingId, draft) : props.create(draft),
    onSuccess: async () => {
      await refresh()
      resetForm()
      toast.success(
        editingId ? "Изменения сохранены." : "Запись добавлена в проект."
      )
    },
    onError: (error) =>
      toast.error(
        error instanceof Error ? error.message : "Не удалось сохранить запись."
      ),
  })
  const deleteMutation = useMutation({
    mutationFn: (recordId: string) => props.remove(recordId),
    onSuccess: async () => {
      await refresh()
      setRecordToDelete(null)
      toast.success("Запись удалена.")
    },
    onError: (error) =>
      toast.error(
        error instanceof Error ? error.message : "Не удалось удалить запись."
      ),
  })

  const startAdding = () => {
    setEditingId(null)
    setDraft(props.newDraft())
    setAdding(true)
    setOpen(true)
  }
  const startEditing = (record: RecordType) => {
    setAdding(false)
    setEditingId(record.id)
    setDraft(props.draftFromRecord(record))
    setOpen(true)
  }
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    saveMutation.mutate()
  }
  const formProps = (isEditing: boolean): ResourceFormProps<Draft> => ({
    draft,
    setDraft,
    isPending: saveMutation.isPending,
    isEditing,
    onCancel: resetForm,
    onSubmit: submit,
  })

  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <Card className="workspace-panel">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-5">
          <div className="min-w-0">
            <p className="eyebrow">{props.eyebrow}</p>
            <h2 className="mt-1 text-lg font-semibold">{props.title}</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {props.description}
            </p>
            <p className="mt-2 text-xs font-medium text-primary">
              {props.summary}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="rounded-lg"
              onClick={startAdding}
              disabled={saveMutation.isPending || deleteMutation.isPending}
            >
              <Plus data-icon="inline-start" size={15} />
              {props.addLabel}
            </Button>
            <CollapsibleTrigger asChild>
              <Button
                type="button"
                size="icon-sm"
                variant="ghost"
                className="rounded-lg"
                aria-label={`${open ? "Свернуть" : "Развернуть"}: ${props.title}`}
                aria-expanded={open}
              >
                {open ? <ChevronUp size={17} /> : <ChevronDown size={17} />}
              </Button>
            </CollapsibleTrigger>
          </div>
        </div>
        <CollapsibleContent>
          <CardContent className="grid gap-3 p-4 pt-4 sm:p-5 sm:pt-4">
            {adding && props.renderForm(formProps(false))}
            {props.records.length === 0 && !adding && (
              <p className="rounded-xl border border-dashed border-border px-4 py-5 text-center text-sm text-muted-foreground">
                {props.emptyMessage}
              </p>
            )}
            {props.records.length > 0 && (
              <ul className="grid gap-2">
                {props.records.map((record) => (
                  <li
                    key={record.id}
                    className="rounded-xl border border-border/70 bg-muted/20 p-3"
                  >
                    {editingId === record.id ? (
                      props.renderForm(formProps(true))
                    ) : (
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          {props.renderRecord(record)}
                        </div>
                        <div className="flex shrink-0 gap-1">
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="rounded-lg"
                            aria-label={`Изменить запись «${props.getRecordTitle(record)}»`}
                            onClick={() => startEditing(record)}
                            disabled={
                              saveMutation.isPending || deleteMutation.isPending
                            }
                          >
                            <Pencil size={14} />
                            <span className="sr-only sm:not-sr-only sm:ml-1">
                              Изменить
                            </span>
                          </Button>
                          <Button
                            type="button"
                            size="icon-sm"
                            variant="ghost"
                            className="rounded-lg text-muted-foreground hover:text-destructive"
                            aria-label={`Удалить запись «${props.getRecordTitle(record)}»`}
                            onClick={() => setRecordToDelete(record)}
                            disabled={
                              saveMutation.isPending || deleteMutation.isPending
                            }
                          >
                            <Trash2 size={14} />
                          </Button>
                        </div>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </CollapsibleContent>
      </Card>
      <AlertDialog
        open={recordToDelete !== null}
        onOpenChange={(nextOpen) => {
          if (!nextOpen && !deleteMutation.isPending) setRecordToDelete(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{props.deleteTitle}</AlertDialogTitle>
            <AlertDialogDescription>
              «{recordToDelete ? props.getRecordTitle(recordToDelete) : ""}»
              будет удалено из этого проекта. Это действие нельзя отменить.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteMutation.isPending}>
              Оставить
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={deleteMutation.isPending}
              onClick={(event) => {
                event.preventDefault()
                if (recordToDelete) deleteMutation.mutate(recordToDelete.id)
              }}
            >
              {deleteMutation.isPending ? "Удаляем…" : "Удалить"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Collapsible>
  )
}

export const ResourceFormActions = ({
  isPending,
  isEditing,
  onCancel,
}: Pick<
  ResourceFormProps<unknown>,
  "isPending" | "isEditing" | "onCancel"
>) => (
  <div className="flex flex-wrap gap-2">
    <Button className="rounded-lg" disabled={isPending}>
      {isPending ? "Сохраняем…" : isEditing ? "Сохранить" : "Добавить"}
    </Button>
    <Button
      type="button"
      variant="ghost"
      className="rounded-lg"
      onClick={onCancel}
      disabled={isPending}
    >
      <X data-icon="inline-start" size={15} />
      Отмена
    </Button>
  </div>
)
