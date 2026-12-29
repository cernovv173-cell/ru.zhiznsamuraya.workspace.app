import { useMutation, useQueryClient } from "@tanstack/react-query"
import { type FormEvent, useMemo, useState } from "react"
import { toast } from "sonner"
import {
  CheckCheck,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Plus,
  Trash2,
  X,
} from "lucide-react"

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
import { Checkbox } from "@/components/ui/checkbox"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  AnimatedNumber,
  AnimatedProgress,
} from "@/features/workspace/AnimatedNumber"
import { ProjectFileAttachments } from "@/features/workspace/ProjectFiles"
import {
  createProjectCheck,
  deleteProjectCheck,
  updateProjectCheck,
  type WorkspaceProjectCheck,
  type WorkspaceProjectFile,
} from "@/features/workspace/workspace.api"
import { pluralizeRu } from "@/lib/russianPlural"

export const ProjectWebsiteChecklist = ({
  projectId,
  checks,
  files,
}: {
  projectId: string
  checks: WorkspaceProjectCheck[]
  files: WorkspaceProjectFile[]
}) => {
  const queryClient = useQueryClient()
  const [title, setTitle] = useState("")
  const [open, setOpen] = useState(false)
  const [checkToDelete, setCheckToDelete] =
    useState<WorkspaceProjectCheck | null>(null)
  const completedCount = useMemo(
    () => checks.filter((check) => check.completed).length,
    [checks]
  )
  const progress = checks.length
    ? Math.round((completedCount / checks.length) * 100)
    : 0

  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: ["workspace"] })
  const toggleMutation = useMutation({
    mutationFn: ({
      checkId,
      completed,
    }: {
      checkId: string
      completed: boolean
    }) => updateProjectCheck(projectId, checkId, completed),
    onSuccess: refresh,
    onError: (error) =>
      toast.error(
        error instanceof Error ? error.message : "Не удалось обновить проверку."
      ),
  })
  const addMutation = useMutation({
    mutationFn: (value: string) => createProjectCheck(projectId, value),
    onSuccess: async () => {
      await refresh()
      setTitle("")
      toast.success("Пункт проверки добавлен.")
    },
    onError: (error) =>
      toast.error(
        error instanceof Error ? error.message : "Не удалось добавить пункт."
      ),
  })
  const deleteMutation = useMutation({
    mutationFn: (checkId: string) => deleteProjectCheck(projectId, checkId),
    onSuccess: async () => {
      await refresh()
      setCheckToDelete(null)
      toast.success("Дополнительный пункт удалён.")
    },
    onError: (error) =>
      toast.error(
        error instanceof Error ? error.message : "Не удалось удалить пункт."
      ),
  })

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const value = title.trim()
    if (!value) return
    addMutation.mutate(value)
  }

  return (
    <Collapsible open={open} onOpenChange={setOpen} className="grid gap-3">
      <CollapsibleTrigger asChild>
        <Button
          type="button"
          variant="outline"
          className="workspace-disclosure-trigger h-auto w-full justify-between rounded-xl px-4 py-3 text-left whitespace-normal"
        >
          <span className="grid min-w-0 gap-0.5">
            <span className="flex items-center gap-2 font-semibold">
              <ClipboardCheck data-icon="inline-start" />
              {open
                ? "Скрыть проверку готовности сайта"
                : "Открыть проверку готовности сайта"}
            </span>
            <span className="text-xs font-normal text-muted-foreground">
              Выполнено <AnimatedNumber value={completedCount} /> из{" "}
              <AnimatedNumber value={checks.length} />{" "}
              {pluralizeRu(checks.length, ["пункт", "пункта", "пунктов"])} ·{" "}
              <AnimatedNumber value={progress} suffix="%" />
            </span>
          </span>
          {open ? (
            <ChevronUp data-icon="inline-end" />
          ) : (
            <ChevronDown data-icon="inline-end" />
          )}
        </Button>
      </CollapsibleTrigger>
      <CollapsibleContent className="pt-1">
        <Card className="workspace-panel">
          <div className="workspace-panel-heading">
            <div>
              <p className="eyebrow">ПЕРЕД СДАЧЕЙ</p>
              <h2 className="mt-1 text-lg font-semibold">
                Проверка готовности сайта
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Отмечайте пункты по мере проверки. Прогресс сохраняется для
                этого проекта.
              </p>
            </div>
            <span className="rounded-full bg-primary/10 px-3 py-1.5 text-sm font-semibold text-primary">
              <AnimatedNumber value={completedCount} /> из{" "}
              <AnimatedNumber value={checks.length} />
            </span>
          </div>
          <CardContent className="grid gap-4 p-4 pt-0 sm:p-5 sm:pt-0">
            <div>
              <div className="mb-2 flex items-center justify-between text-xs text-muted-foreground">
                <span>Готовность</span>
                <span>
                  <AnimatedNumber value={progress} suffix="%" />
                </span>
              </div>
              <AnimatedProgress
                className="h-2 overflow-hidden rounded-full bg-muted"
                indicatorClassName="block h-full rounded-full bg-primary"
                label="Готовность сайта по чек-листу"
                value={progress}
              />
            </div>
            {checks.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border px-4 py-6 text-center">
                <CheckCheck
                  className="mx-auto text-muted-foreground"
                  size={22}
                  aria-hidden="true"
                />
                <p className="mt-2 text-sm font-medium">Пунктов пока нет</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Добавьте первую проверку ниже.
                </p>
              </div>
            ) : (
              <ul className="grid gap-2">
                {checks.map((check) => (
                  <li
                    key={check.id}
                    className="grid gap-2 rounded-xl border border-border/70 bg-muted/20 px-3 py-3"
                  >
                    <div className="flex items-start gap-3">
                      <Checkbox
                        id={`website-check-${check.id}`}
                        checked={check.completed}
                        disabled={toggleMutation.isPending}
                        onCheckedChange={(value) =>
                          toggleMutation.mutate({
                            checkId: check.id,
                            completed: value === true,
                          })
                        }
                        className="mt-0.5"
                      />
                      <Field className="min-w-0 flex-1">
                        <FieldLabel
                          htmlFor={`website-check-${check.id}`}
                          className={`cursor-pointer text-sm leading-relaxed ${check.completed ? "text-muted-foreground line-through" : ""}`}
                        >
                          {check.title}
                        </FieldLabel>
                      </Field>
                      {check.isCustom && (
                        <Button
                          type="button"
                          size="icon-sm"
                          variant="ghost"
                          className="-my-1 shrink-0 rounded-lg text-muted-foreground hover:text-destructive"
                          aria-label={`Удалить пункт «${check.title}»`}
                          onClick={() => setCheckToDelete(check)}
                          disabled={deleteMutation.isPending}
                        >
                          <Trash2 size={15} />
                        </Button>
                      )}
                    </div>
                    <ProjectFileAttachments
                      projectId={projectId}
                      files={files}
                      contextType="CHECK"
                      contextId={check.id}
                      contextTitle={check.title}
                    />
                  </li>
                ))}
              </ul>
            )}
            <form
              className="flex flex-col gap-2 border-t border-border/70 pt-4 sm:flex-row"
              onSubmit={submit}
            >
              <Input
                aria-label="Дополнительная проверка сайта"
                required
                maxLength={200}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="Добавить свой пункт проверки"
              />
              <div className="flex gap-2">
                <Button className="rounded-xl" disabled={addMutation.isPending}>
                  <Plus data-icon="inline-start" size={16} />
                  {addMutation.isPending ? "Добавляем…" : "Добавить"}
                </Button>
                {title && (
                  <Button
                    type="button"
                    variant="ghost"
                    className="rounded-xl"
                    onClick={() => setTitle("")}
                    disabled={addMutation.isPending}
                  >
                    <X data-icon="inline-start" size={15} />
                    Очистить
                  </Button>
                )}
              </div>
            </form>
          </CardContent>
          <AlertDialog
            open={checkToDelete !== null}
            onOpenChange={(open) => {
              if (!open && !deleteMutation.isPending) setCheckToDelete(null)
            }}
          >
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Удалить свой пункт?</AlertDialogTitle>
                <AlertDialogDescription>
                  «{checkToDelete?.title}» будет удалён из чек-листа этого
                  проекта.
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
                    if (checkToDelete) deleteMutation.mutate(checkToDelete.id)
                  }}
                >
                  {deleteMutation.isPending ? "Удаляем…" : "Удалить"}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </Card>
      </CollapsibleContent>
    </Collapsible>
  )
}
