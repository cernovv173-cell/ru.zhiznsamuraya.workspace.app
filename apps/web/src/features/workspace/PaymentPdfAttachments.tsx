import { useQueryClient } from "@tanstack/react-query"
import { Download, FileText, Paperclip, Trash2, Upload } from "lucide-react"
import { useRef, useState, type ChangeEvent } from "react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { AnimatedFileSize } from "@/features/workspace/AnimatedNumber"
import {
  uploadProjectFile,
  type WorkspaceProjectFile,
} from "@/features/workspace/workspace.api"

const MAX_FILE_BYTES = 10 * 1024 * 1024

export const PaymentPdfAttachments = ({
  projectId,
  paymentId,
  files,
  initialFiles = [],
  allowUpload = true,
}: {
  projectId: string
  paymentId: string
  files: WorkspaceProjectFile[]
  initialFiles?: File[]
  allowUpload?: boolean
}) => {
  const queryClient = useQueryClient()
  const inputRef = useRef<HTMLInputElement>(null)
  const [pendingFiles, setPendingFiles] = useState<File[]>(() => initialFiles)
  const [isUploading, setIsUploading] = useState(false)
  const [downloadingId, setDownloadingId] = useState<string | null>(null)
  const paymentFiles = files.filter(
    (file) => file.contextType === "PAYMENT" && file.contextId === paymentId
  )

  const selectFiles = (event: ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(event.target.files ?? [])
    event.target.value = ""
    const valid: File[] = []
    for (const file of selected) {
      if (
        !file.name.toLowerCase().endsWith(".pdf") ||
        (file.type && file.type !== "application/pdf")
      ) {
        toast.error(`«${file.name}»: выберите PDF-файл.`)
      } else if (file.size === 0 || file.size > MAX_FILE_BYTES) {
        toast.error(`«${file.name}»: размер PDF должен быть до 10 МБ.`)
      } else {
        valid.push(file)
      }
    }
    if (valid.length) setPendingFiles((current) => [...current, ...valid])
  }

  const uploadFiles = async () => {
    if (isUploading || pendingFiles.length === 0) return
    setIsUploading(true)
    const failed: File[] = []
    let uploadedCount = 0
    for (const file of pendingFiles) {
      try {
        await uploadProjectFile(projectId, file, "", "PAYMENT", paymentId)
        uploadedCount += 1
      } catch {
        failed.push(file)
      }
    }
    setPendingFiles(failed)
    await queryClient.invalidateQueries({ queryKey: ["workspace"] })
    setIsUploading(false)
    if (failed.length) {
      toast.error(
        uploadedCount
          ? `${uploadedCount} PDF загружен; ${failed.length} не загрузился — их можно повторить.`
          : "Не удалось загрузить PDF. Файлы оставлены для повторной попытки."
      )
    } else {
      toast.success(
        `${uploadedCount} ${uploadedCount === 1 ? "PDF прикреплён" : "PDF прикреплены"} к поступлению.`
      )
    }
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
            : "Не удалось скачать PDF."
        throw new Error(message)
      }
      const objectUrl = URL.createObjectURL(await response.blob())
      const anchor = document.createElement("a")
      anchor.href = objectUrl
      anchor.download = file.fileName
      anchor.rel = "noopener"
      document.body.append(anchor)
      anchor.click()
      anchor.remove()
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000)
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Не удалось скачать PDF."
      )
    } finally {
      setDownloadingId(null)
    }
  }

  if (!allowUpload && paymentFiles.length === 0) return null

  return (
    <section
      className="grid gap-2 border-t border-border/60 pt-2"
      aria-label="PDF-документы к поступлению"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-medium">
          <Paperclip size={14} className="text-primary" aria-hidden="true" />
          <span>PDF к поступлению</span>
          <span className="text-xs font-normal text-muted-foreground">
            {paymentFiles.length}
          </span>
        </div>
        {allowUpload && (
          <>
            <Input
              ref={inputRef}
              type="file"
              accept=".pdf,application/pdf"
              multiple
              className="hidden"
              onChange={selectFiles}
              aria-label="Выбрать PDF к оплате"
            />
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8 rounded-lg"
              disabled={isUploading}
              onClick={() => inputRef.current?.click()}
            >
              <Upload data-icon="inline-start" size={14} />
              Добавить PDF
            </Button>
          </>
        )}
      </div>

      {paymentFiles.length > 0 && (
        <ul className="grid gap-1.5">
          {paymentFiles.map((file) => (
            <li
              key={file.id}
              className="flex min-w-0 items-center gap-2 rounded-lg bg-muted/40 px-2.5 py-2"
            >
              <FileText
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
                <p className="text-xs text-muted-foreground">
                  <AnimatedFileSize bytes={file.sizeBytes} /> · всегда
                  внутренний
                </p>
              </div>
              <Button
                type="button"
                size="icon-sm"
                variant="ghost"
                className="shrink-0 rounded-lg"
                aria-label={`Скачать ${file.fileName}`}
                disabled={downloadingId === file.id}
                onClick={() => void downloadFile(file)}
              >
                <Download size={15} />
              </Button>
            </li>
          ))}
        </ul>
      )}

      {pendingFiles.length > 0 && (
        <div className="grid gap-2 rounded-lg border border-border/70 bg-muted/20 p-2.5">
          <ul className="grid gap-1">
            {pendingFiles.map((file, index) => (
              <li
                key={`${file.name}-${file.lastModified}-${index}`}
                className="flex items-center gap-2 text-xs text-muted-foreground"
              >
                <FileText size={14} aria-hidden="true" />
                <span className="min-w-0 flex-1 truncate">{file.name}</span>
                <span>{(file.size / (1024 * 1024)).toFixed(1)} МБ</span>
                {allowUpload && (
                  <Button
                    type="button"
                    size="icon-sm"
                    variant="ghost"
                    className="size-7 rounded-lg"
                    aria-label={`Убрать ${file.name}`}
                    disabled={isUploading}
                    onClick={() =>
                      setPendingFiles((current) =>
                        current.filter((_, fileIndex) => fileIndex !== index)
                      )
                    }
                  >
                    <Trash2 size={13} />
                  </Button>
                )}
              </li>
            ))}
          </ul>
          {allowUpload && (
            <Button
              type="button"
              size="sm"
              className="h-8 justify-self-start rounded-lg"
              disabled={isUploading}
              onClick={() => void uploadFiles()}
            >
              <Upload data-icon="inline-start" size={14} />
              {isUploading ? "Загружаем…" : "Прикрепить выбранные PDF"}
            </Button>
          )}
        </div>
      )}

      {allowUpload && (
        <p className="text-xs leading-relaxed text-muted-foreground">
          Только PDF до 10 МБ каждый. Документы доступны администраторам и не
          показываются клиенту.
        </p>
      )}
    </section>
  )
}
