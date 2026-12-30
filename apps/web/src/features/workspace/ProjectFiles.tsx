import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useRef, useState, type ChangeEvent } from "react"
import { toast } from "sonner"
import { Download, File, Paperclip, Trash2, Upload } from "lucide-react"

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
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import {
  AnimatedFileSize,
  AnimatedNumber,
} from "@/features/workspace/AnimatedNumber"
import {
  deleteProjectFile,
  setProjectFileClientVisible,
  type WorkspaceProjectFile,
  type WorkspaceProjectFileContextType,
  uploadProjectFile,
} from "@/features/workspace/workspace.api"

const ACCEPTED_FILES =
  ".png,.jpg,.jpeg,.webp,.pdf,.txt,.md,.csv,.doc,.docx,.xls,.xlsx,.ppt,.pptx"
const MAX_FILE_BYTES = 10 * 1024 * 1024

const fileContextLabel = (file: WorkspaceProjectFile) =>
  file.contextType === "PROJECT"
    ? "Файл проекта"
    : file.contextType === "PAYMENT"
      ? "Подтверждение оплаты"
      : `К пункту: ${file.contextTitle || "без названия"}`

export const ProjectFileAttachments = ({
  projectId,
  files,
  contextType,
  contextId = null,
  contextTitle,
  showAllFiles = false,
}: {
  projectId: string
  files: WorkspaceProjectFile[]
  contextType: WorkspaceProjectFileContextType
  contextId?: string | null
  contextTitle?: string
  showAllFiles?: boolean
}) => {
  const queryClient = useQueryClient()
  const inputRef = useRef<HTMLInputElement>(null)
  const [caption, setCaption] = useState("")
  const [fileToDelete, setFileToDelete] = useState<WorkspaceProjectFile | null>(
    null
  )
  const [downloadingId, setDownloadingId] = useState<string | null>(null)
  const scopedFiles = showAllFiles
    ? files
    : files.filter(
        (file) =>
          file.contextType === contextType && file.contextId === contextId
      )

  const uploadMutation = useMutation({
    mutationFn: (file: File) =>
      uploadProjectFile(
        projectId,
        file,
        caption.trim(),
        contextType,
        contextId
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["workspace"] })
      setCaption("")
      toast.success("Файл добавлен в проект.")
    },
    onError: (error) =>
      toast.error(
        error instanceof Error ? error.message : "Не удалось загрузить файл."
      ),
  })
  const deleteMutation = useMutation({
    mutationFn: (fileId: string) => deleteProjectFile(projectId, fileId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["workspace"] })
      setFileToDelete(null)
      toast.success("Файл удалён.")
    },
    onError: (error) =>
      toast.error(
        error instanceof Error ? error.message : "Не удалось удалить файл."
      ),
  })
  const visibilityMutation = useMutation({
    mutationFn: (input: { fileId: string; clientVisible: boolean }) =>
      setProjectFileClientVisible(projectId, input.fileId, input.clientVisible),
    onSuccess: async (_response, input) => {
      await queryClient.invalidateQueries({ queryKey: ["workspace"] })
      toast.success(
        input.clientVisible
          ? "Файл теперь доступен клиенту по ссылке проекта."
          : "Файл скрыт от клиента."
      )
    },
    onError: (error) =>
      toast.error(
        error instanceof Error
          ? error.message
          : "Не удалось изменить видимость файла."
      ),
  })

  const selectFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ""
    if (!file) return
    if (file.size > MAX_FILE_BYTES) {
      toast.error("Максимальный размер файла — 10 МБ.")
      return
    }
    uploadMutation.mutate(file)
  }

  const downloadFile = async (file: WorkspaceProjectFile) => {
    setDownloadingId(file.id)
    try {
      const response = await fetch(
        `/api/workspace/projects/${projectId}/files/${file.id}/download`
      )
      if (!response.ok) {
        const payload: unknown = await response.json().catch(() => null)
        const message =
          payload &&
          typeof payload === "object" &&
          "message" in payload &&
          typeof payload.message === "string"
            ? payload.message
            : "Не удалось открыть файл."
        throw new Error(message)
      }
      const blob = await response.blob()
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement("a")
      anchor.href = url
      anchor.download = file.fileName
      anchor.rel = "noopener"
      document.body.append(anchor)
      anchor.click()
      anchor.remove()
      URL.revokeObjectURL(url)
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Не удалось скачать файл."
      )
    } finally {
      setDownloadingId(null)
    }
  }

  return (
    <section
      className={
        showAllFiles
          ? "workspace-panel grid gap-3 p-4 sm:p-5"
          : "mt-2 grid gap-2 border-t border-border/60 pt-2"
      }
      aria-label={
        showAllFiles
          ? "Файлы проекта"
          : `Файлы: ${contextTitle ?? "пункта проекта"}`
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2 text-sm font-medium">
          <Paperclip
            size={15}
            className="shrink-0 text-primary"
            aria-hidden="true"
          />
          <span>{showAllFiles ? "Файлы проекта" : "Файлы к пункту"}</span>
          <span className="text-xs font-normal text-muted-foreground">
            <AnimatedNumber value={scopedFiles.length} />
          </span>
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-8 rounded-lg"
          onClick={() => inputRef.current?.click()}
          disabled={uploadMutation.isPending}
        >
          <Upload data-icon="inline-start" size={14} />
          {uploadMutation.isPending ? "Загружаем…" : "Добавить файл"}
        </Button>
      </div>
      {showAllFiles && (
        <p className="text-xs leading-relaxed text-muted-foreground">
          PNG, JPG, WebP, PDF, тексты, таблицы и документы Office · до 10 МБ.
          Файлы привязаны к проекту или конкретному пункту.
        </p>
      )}
      <Input
        ref={inputRef}
        type="file"
        accept={ACCEPTED_FILES}
        className="hidden"
        onChange={selectFile}
        aria-label="Выбрать файл для загрузки"
      />
      {!showAllFiles && (
        <Input
          maxLength={500}
          value={caption}
          onChange={(event) => setCaption(event.target.value)}
          placeholder="Примечание к файлу (необязательно)"
          aria-label="Примечание к файлу"
          className="h-8 text-xs"
        />
      )}
      {scopedFiles.length > 0 ? (
        <ul className="grid gap-1.5">
          {scopedFiles.map((file) => (
            <li
              key={file.id}
              className="flex min-w-0 items-center gap-2 rounded-lg bg-muted/40 px-2.5 py-2"
            >
              <File
                size={15}
                className="shrink-0 text-muted-foreground"
                aria-hidden="true"
              />
              <div className="min-w-0 flex-1">
                <p
                  className="truncate text-sm font-medium"
                  title={file.fileName}
                >
                  {file.fileName}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {showAllFiles ? (
                    fileContextLabel(file)
                  ) : (
                    <AnimatedFileSize bytes={file.sizeBytes} />
                  )}
                  {file.caption ? ` · ${file.caption}` : ""}
                  {showAllFiles && (
                    <>
                      {" "}
                      · <AnimatedFileSize bytes={file.sizeBytes} />
                    </>
                  )}
                </p>
              </div>
              {showAllFiles && (
                <div
                  className="flex shrink-0 items-center gap-1.5 rounded-lg px-1.5 py-1 text-xs text-muted-foreground"
                  title={
                    file.contextType === "PAYMENT"
                      ? "Подтверждения оплат всегда остаются внутренними"
                      : file.clientVisible
                        ? "Клиент сможет скачать этот файл по ссылке проекта"
                        : "Файл останется виден только в рабочей зоне"
                  }
                >
                  {file.contextType === "PAYMENT" ? (
                    <span className="px-1.5 py-1 text-xs">
                      Всегда внутренний
                    </span>
                  ) : (
                    <>
                      <Switch
                        id={`project-file-client-visible-${file.id}`}
                        size="sm"
                        checked={file.clientVisible}
                        onCheckedChange={(checked) =>
                          visibilityMutation.mutate({
                            fileId: file.id,
                            clientVisible: checked,
                          })
                        }
                        disabled={visibilityMutation.isPending}
                        aria-label={`${file.clientVisible ? "Скрыть" : "Показать"} файл «${file.fileName}» клиенту`}
                      />
                      <span className="hidden sm:inline">
                        {file.clientVisible ? "Клиенту" : "Внутренний"}
                      </span>
                    </>
                  )}
                </div>
              )}
              <Button
                type="button"
                size="icon-sm"
                variant="ghost"
                className="shrink-0 rounded-lg"
                aria-label={`Скачать файл «${file.fileName}»`}
                onClick={() => void downloadFile(file)}
                disabled={downloadingId === file.id}
              >
                <Download size={15} />
              </Button>
              <Button
                type="button"
                size="icon-sm"
                variant="ghost"
                className="shrink-0 rounded-lg text-muted-foreground hover:text-destructive"
                aria-label={`Удалить файл «${file.fileName}»`}
                onClick={() => setFileToDelete(file)}
                disabled={deleteMutation.isPending}
              >
                <Trash2 size={15} />
              </Button>
            </li>
          ))}
        </ul>
      ) : showAllFiles ? (
        <p className="rounded-lg border border-dashed border-border px-3 py-4 text-center text-sm text-muted-foreground">
          Здесь пока пусто. Добавьте логотип, текст, изображение или документ.
        </p>
      ) : null}
      <AlertDialog
        open={fileToDelete !== null}
        onOpenChange={(open) => {
          if (!open && !deleteMutation.isPending) setFileToDelete(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Удалить файл?</AlertDialogTitle>
            <AlertDialogDescription>
              «{fileToDelete?.fileName}» будет удалён и из проекта, и из
              хранилища.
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
                if (fileToDelete) deleteMutation.mutate(fileToDelete.id)
              }}
            >
              {deleteMutation.isPending ? "Удаляем…" : "Удалить"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  )
}

export const ProjectFilesSection = ({
  projectId,
  files,
}: {
  projectId: string
  files: WorkspaceProjectFile[]
}) => (
  <ProjectFileAttachments
    projectId={projectId}
    files={files}
    contextType="PROJECT"
    showAllFiles
  />
)
