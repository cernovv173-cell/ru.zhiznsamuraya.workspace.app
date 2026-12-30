import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState, type FormEvent } from "react"
import {
  Archive,
  Check,
  CircleAlert,
  Download,
  FileUp,
  PackageCheck,
  Smartphone,
  Upload,
} from "lucide-react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { getAdminSession } from "@/features/auth/auth.api"
import {
  createAndroidRelease,
  getAndroidReleases,
  setAndroidReleaseActive,
  uploadAndroidApk,
  type AndroidRelease,
} from "@/features/android-updates/android-updates.api"
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/features/workspace/WorkspaceUI"
import { WorkspaceLayout } from "@/features/workspace/WorkspaceLayout"

const releasesQueryKey = ["workspace", "android-updates"]
const sessionQueryKey = ["auth", "session"]
const maxApkBytes = 200 * 1024 * 1024
const packageName = "ru.zhiznsamuraya.workspace.app"

const formatBytes = (bytes: number) => {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} КБ`
  return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`
}

const formatDate = (value: string) =>
  new Intl.DateTimeFormat("ru-RU", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value))

const ReleaseCard = ({
  release,
  owner,
  pending,
  onToggle,
  onUpload,
}: {
  release: AndroidRelease
  owner: boolean
  pending: boolean
  onToggle: (release: AndroidRelease) => void
  onUpload: (versionCode: number, file: File) => void
}) => {
  const [file, setFile] = useState<File | null>(null)
  const upload = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!file) {
      toast.error("Сначала выберите APK-файл.")
      return
    }
    if (file.size > maxApkBytes) {
      toast.error("Размер APK не должен превышать 200 МиБ.")
      return
    }
    onUpload(release.versionCode, file)
  }

  return (
    <Card className="workspace-panel">
      <CardContent className="grid gap-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="grid min-w-0 gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold">
                Версия {release.versionName}
              </h2>
              <Badge variant="outline">код {release.versionCode}</Badge>
              {release.ready ? (
                <Badge variant={release.active ? "default" : "secondary"}>
                  {release.active ? "Активна" : "Отключена"}
                </Badge>
              ) : (
                <Badge variant="secondary">Ожидает APK</Badge>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              Добавлена {formatDate(release.createdAt)}
              {release.uploadedAt &&
                ` · APK загружен ${formatDate(release.uploadedAt)}`}
            </p>
          </div>
          {release.ready && (
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline">
                <Archive data-icon="inline-start" />
                {release.sizeBytes ? formatBytes(release.sizeBytes) : "APK"}
              </Badge>
              {release.downloadUrl && (
                <Button
                  asChild
                  variant="outline"
                  size="sm"
                  className="rounded-lg"
                >
                  <a href={release.downloadUrl}>
                    <Download data-icon="inline-start" />
                    Скачать
                  </a>
                </Button>
              )}
              {owner && (
                <Button
                  type="button"
                  size="sm"
                  variant={release.active ? "secondary" : "default"}
                  className="rounded-lg"
                  disabled={pending}
                  onClick={() => onToggle(release)}
                >
                  {release.active ? "Отключить" : "Включить"}
                </Button>
              )}
            </div>
          )}
        </div>

        <p className="text-sm leading-relaxed whitespace-pre-wrap text-muted-foreground">
          {release.releaseNotes}
        </p>

        {owner && !release.ready && (
          <form
            onSubmit={upload}
            className="grid gap-3 rounded-xl border border-border/70 bg-background/45 p-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end"
          >
            <Field>
              <FieldLabel htmlFor={`apk-${release.versionCode}`}>
                APK-файл для этой версии
              </FieldLabel>
              <Input
                id={`apk-${release.versionCode}`}
                type="file"
                accept=".apk,application/vnd.android.package-archive"
                onChange={(event) => setFile(event.target.files?.[0] ?? null)}
                disabled={pending}
              />
              <p className="text-xs text-muted-foreground">
                До 200 МиБ. После загрузки заменить APK в этой записи нельзя —
                для новой сборки создайте следующий код версии.
              </p>
            </Field>
            <Button
              type="submit"
              className="rounded-lg"
              disabled={!file || pending}
            >
              <Upload data-icon="inline-start" />
              {pending ? "Загружаем…" : "Загрузить APK"}
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  )
}

const AndroidUpdatesPage = () => {
  const queryClient = useQueryClient()
  const [versionCode, setVersionCode] = useState("")
  const [versionName, setVersionName] = useState("")
  const [releaseNotes, setReleaseNotes] = useState("")
  const sessionQuery = useQuery({
    queryKey: sessionQueryKey,
    queryFn: getAdminSession,
  })
  const releasesQuery = useQuery({
    queryKey: releasesQueryKey,
    queryFn: getAndroidReleases,
  })
  const owner = sessionQuery.data?.role === "OWNER"

  const refresh = async () =>
    queryClient.invalidateQueries({ queryKey: releasesQueryKey })

  const createMutation = useMutation({
    mutationFn: createAndroidRelease,
    onSuccess: async ({ release }) => {
      setVersionCode("")
      setVersionName("")
      setReleaseNotes("")
      await refresh()
      toast.success(
        `Версия ${release.versionName} добавлена. Теперь загрузите APK.`
      )
    },
    onError: (error) =>
      toast.error(
        error instanceof Error ? error.message : "Не удалось добавить версию."
      ),
  })
  const uploadMutation = useMutation({
    mutationFn: ({
      versionCode: code,
      file,
    }: {
      versionCode: number
      file: File
    }) => uploadAndroidApk(code, file),
    onSuccess: async ({ release }) => {
      await refresh()
      toast.success(`APK версии ${release.versionName} загружен.`)
    },
    onError: (error) =>
      toast.error(
        error instanceof Error
          ? error.message
          : "Не удалось загрузить APK. Черновик версии сохранён — попробуйте ещё раз."
      ),
  })
  const toggleMutation = useMutation({
    mutationFn: (release: AndroidRelease) =>
      setAndroidReleaseActive(release.versionCode, !release.active),
    onSuccess: async ({ release }) => {
      await refresh()
      toast.success(
        `Версия ${release.versionName} ${release.active ? "включена" : "отключена"}.`
      )
    },
    onError: (error) =>
      toast.error(
        error instanceof Error
          ? error.message
          : "Не удалось изменить доступность версии."
      ),
  })

  const releases = releasesQuery.data?.releases ?? []
  const highestCode = releases.reduce(
    (highest, release) => Math.max(highest, release.versionCode),
    0
  )
  const submitting =
    createMutation.isPending ||
    uploadMutation.isPending ||
    toggleMutation.isPending
  const submitNewRelease = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const code = Number(versionCode)
    if (!Number.isSafeInteger(code) || code <= highestCode) {
      toast.error(`Код версии должен быть целым числом больше ${highestCode}.`)
      return
    }
    createMutation.mutate({
      versionCode: code,
      versionName: versionName.trim(),
      releaseNotes: releaseNotes.trim(),
    })
  }

  return (
    <WorkspaceLayout
      title="Android-приложение"
      description="Закрытый архив версий и загрузка APK для администраторов."
      action={<Smartphone className="size-5 text-primary" aria-hidden="true" />}
    >
      <div className="mx-auto grid w-full max-w-4xl gap-4">
        <Card className="workspace-panel">
          <CardContent className="grid gap-3 p-4 sm:p-5">
            <div className="flex items-start gap-3">
              <PackageCheck
                className="mt-0.5 size-5 shrink-0 text-primary"
                aria-hidden="true"
              />
              <div className="grid gap-1">
                <h2 className="text-sm font-semibold">
                  Только для вошедших администраторов
                </h2>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  APK и список версий закрыты авторизацией. Создавать версии,
                  загружать файлы и менять активную версию может только
                  владелец. Приложение сверяет пакет, подпись и контрольную
                  сумму; Android всё равно попросит пользователя подтвердить
                  установку.
                </p>
                <p className="text-xs text-muted-foreground">
                  Пакет приложения:{" "}
                  <code className="rounded bg-muted px-1.5 py-0.5">
                    {packageName}
                  </code>
                </p>
              </div>
            </div>
            <div className="flex items-start gap-2 rounded-lg border border-primary/20 bg-primary/5 p-3 text-sm leading-relaxed">
              <CircleAlert
                className="mt-0.5 size-4 shrink-0 text-primary"
                aria-hidden="true"
              />
              <p>
                Каждая сборка должна быть подписана тем же постоянным релизным
                ключом, что и первая установленная версия. Не теряйте его:
                сборка с другим ключом не сможет обновить приложение.
              </p>
            </div>
          </CardContent>
        </Card>

        {owner && (
          <Card className="workspace-panel">
            <CardContent className="p-4 sm:p-5">
              <form className="grid gap-4" onSubmit={submitNewRelease}>
                <div>
                  <h2 className="text-base font-semibold">Добавить версию</h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Сначала сохраните номер и описание, затем прикрепите готовый
                    APK в карточке черновика.
                  </p>
                </div>
                <FieldGroup className="grid gap-4 sm:grid-cols-2">
                  <Field>
                    <FieldLabel htmlFor="android-version-code">
                      Код версии *
                    </FieldLabel>
                    <Input
                      id="android-version-code"
                      type="number"
                      min={highestCode + 1}
                      max={2_100_000_000}
                      step="1"
                      required
                      value={versionCode}
                      onChange={(event) => setVersionCode(event.target.value)}
                      placeholder={String(highestCode + 1)}
                    />
                    <p className="text-xs text-muted-foreground">
                      Целое число больше {highestCode}; используйте тот же
                      versionCode, что в Android-сборке.
                    </p>
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="android-version-name">
                      Название версии *
                    </FieldLabel>
                    <Input
                      id="android-version-name"
                      required
                      maxLength={64}
                      value={versionName}
                      onChange={(event) => setVersionName(event.target.value)}
                      placeholder="Например, 1.1.0"
                    />
                  </Field>
                  <Field className="sm:col-span-2">
                    <FieldLabel htmlFor="android-release-notes">
                      Что нового *
                    </FieldLabel>
                    <Textarea
                      id="android-release-notes"
                      required
                      maxLength={6000}
                      rows={4}
                      value={releaseNotes}
                      onChange={(event) => setReleaseNotes(event.target.value)}
                      placeholder="Коротко перечислите изменения этой версии."
                    />
                  </Field>
                </FieldGroup>
                <div className="flex flex-wrap items-center gap-3 border-t border-border/60 pt-4">
                  <Button
                    type="submit"
                    className="rounded-lg"
                    disabled={
                      createMutation.isPending || sessionQuery.isPending
                    }
                  >
                    <FileUp data-icon="inline-start" />
                    {createMutation.isPending
                      ? "Сохраняем…"
                      : "Добавить версию"}
                  </Button>
                  <span className="text-xs text-muted-foreground">
                    Метаданные берутся из релизной сборки Android.
                  </span>
                </div>
              </form>
            </CardContent>
          </Card>
        )}

        <section
          className="grid gap-3"
          aria-label="История версий Android-приложения"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <h2 className="text-lg font-semibold">История версий</h2>
            {releases.length > 0 && (
              <Badge variant="outline">
                {releases.length} {releases.length === 1 ? "версия" : "версий"}
              </Badge>
            )}
          </div>
          {releasesQuery.isPending ? (
            <LoadingState label="Загружаем версии приложения…" />
          ) : releasesQuery.isError || !releasesQuery.data ? (
            <ErrorState
              onRetry={() => void releasesQuery.refetch()}
              label="Не удалось загрузить историю версий."
            />
          ) : releases.length === 0 ? (
            <EmptyState
              title="Пока нет сохранённых версий"
              description={
                owner
                  ? "Добавьте версию, укажите заметки и загрузите релизную сборку."
                  : "Владелец ещё не добавил версию приложения."
              }
            />
          ) : (
            releases.map((release) => (
              <ReleaseCard
                key={release.versionCode}
                release={release}
                owner={owner}
                pending={submitting}
                onToggle={(item) => toggleMutation.mutate(item)}
                onUpload={(code, file) =>
                  uploadMutation.mutate({ versionCode: code, file })
                }
              />
            ))
          )}
        </section>

        <p className="flex items-start gap-2 px-1 text-xs leading-relaxed text-muted-foreground">
          <Check className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          Отключение версии прекращает предложение обновления в Android. Уже
          скачанные APK не удаляются автоматически; скачивание требует
          действующий вход администратора.
        </p>
      </div>
    </WorkspaceLayout>
  )
}

export { AndroidUpdatesPage }
