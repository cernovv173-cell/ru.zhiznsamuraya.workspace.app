import { useQuery } from "@tanstack/react-query"
import {
  BellRing,
  Copy,
  Download,
  LayoutDashboard,
  LockKeyhole,
  Paperclip,
  ShieldAlert,
  Smartphone,
  UsersRound,
} from "lucide-react"
import { toast } from "sonner"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import {
  ANDROID_DOWNLOAD_URL,
  androidReleaseQuery,
  formatMegabytes,
  type AndroidRelease,
} from "@/features/mobile-app/mobileApp.api"
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/features/workspace/WorkspaceUI"
import { WorkspaceLayout } from "@/features/workspace/WorkspaceLayout"

const features = [
  {
    icon: LockKeyhole,
    title: "Вход как на сайте",
    text: "Тот же логин и пароль, затем свой PIN и вход по отпечатку.",
  },
  {
    icon: LayoutDashboard,
    title: "Обзор дня",
    text: "Задачи, финансовая сводка и последние проекты на одном экране.",
  },
  {
    icon: UsersRound,
    title: "Клиенты и проекты",
    text: "Карточки клиентов, задачи и чек-листы — отметки сразу видны на сайте.",
  },
  {
    icon: Paperclip,
    title: "Файлы проектов",
    text: "Просмотр списка и загрузка фото, PDF и документов до 10 МБ.",
  },
  {
    icon: BellRing,
    title: "Напоминания",
    text: "Уведомления о сроках задач, продлениях и запланированных контактах.",
  },
] as const

const formatBuildDate = (value: string) =>
  new Intl.DateTimeFormat("ru-RU", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(value))

const DownloadButton = ({
  release,
  className = "",
}: {
  release: AndroidRelease
  className?: string
}) => (
  <Button asChild size="lg" className={`h-11 rounded-xl px-5 ${className}`}>
    <a href={ANDROID_DOWNLOAD_URL} download={release.fileName}>
      <Download data-icon="inline-start" size={17} />
      Скачать APK · {formatMegabytes(release.sizeBytes)}
    </a>
  </Button>
)

const ReleaseCard = ({ release }: { release: AndroidRelease }) => {
  const details = [
    {
      label: "Версия",
      value: `${release.version} (сборка ${release.buildNumber})`,
    },
    { label: "Размер", value: formatMegabytes(release.sizeBytes) },
    { label: "Собрана", value: formatBuildDate(release.builtAt) },
    { label: "Нужен", value: `Android ${release.minAndroidVersion} и новее` },
  ]

  return (
    <Card className="workspace-panel">
      <CardContent className="grid gap-6 p-5 sm:p-6 lg:grid-cols-[1fr_auto] lg:items-center">
        <div className="flex min-w-0 items-start gap-4">
          <span className="brand-symbol shrink-0" aria-hidden="true">
            武
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap gap-1.5">
              <Badge variant="secondary">
                <Smartphone aria-hidden="true" />
                Android
              </Badge>
              <Badge variant="outline">Внутренняя сборка</Badge>
            </div>
            <h2 className="mt-2 text-xl font-semibold tracking-tight">
              Жизнь самурая
            </h2>
            <dl className="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
              {details.map((detail) => (
                <div key={detail.label} className="flex gap-2">
                  <dt className="text-muted-foreground">{detail.label}:</dt>
                  <dd className="font-medium">{detail.value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
        <div className="grid gap-2 lg:justify-items-end">
          <DownloadButton release={release} className="w-full lg:w-auto" />
          <p className="text-xs text-muted-foreground">
            Файл {release.fileName}
          </p>
        </div>
      </CardContent>
    </Card>
  )
}

const InstallSteps = ({ release }: { release: AndroidRelease }) => (
  <Card className="workspace-panel">
    <div className="workspace-panel-heading">
      <h2>Как установить</h2>
    </div>
    <CardContent className="p-5 sm:p-6">
      <ol className="grid gap-4">
        {[
          "Откройте эту страницу на Android-телефоне и войдите тем же логином и паролем, что и здесь.",
          `Нажмите «Скачать APK» и дождитесь загрузки — около ${formatMegabytes(release.sizeBytes)}.`,
          "Откройте файл из уведомления или папки «Загрузки». Если Android спросит, разрешите браузеру установку неизвестных приложений.",
          "Запустите «Жизнь самурая», войдите и задайте PIN — дальше можно входить по отпечатку.",
        ].map((step, index) => (
          <li key={step} className="flex gap-3 text-sm leading-relaxed">
            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
              {index + 1}
            </span>
            <span className="pt-0.5">{step}</span>
          </li>
        ))}
      </ol>
    </CardContent>
  </Card>
)

const FeatureList = () => (
  <Card className="workspace-panel">
    <div className="workspace-panel-heading">
      <h2>Что умеет приложение</h2>
    </div>
    <CardContent className="p-5 sm:p-6">
      <ul className="grid gap-4">
        {features.map(({ icon: Icon, title, text }) => (
          <li key={title} className="flex gap-3">
            <span className="metric-icon metric-icon-red size-9 rounded-xl">
              <Icon size={17} aria-hidden="true" />
            </span>
            <span className="text-sm">
              <span className="block font-semibold">{title}</span>
              <span className="text-muted-foreground">{text}</span>
            </span>
          </li>
        ))}
      </ul>
    </CardContent>
  </Card>
)

const ReleaseDetails = ({ release }: { release: AndroidRelease }) => {
  const copyChecksum = async () => {
    try {
      await navigator.clipboard.writeText(release.sha256)
      toast.success("Контрольная сумма скопирована.")
    } catch {
      toast.error("Не удалось скопировать. Выделите строку вручную.")
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Alert>
        <ShieldAlert aria-hidden="true" />
        <AlertTitle>Предупреждение Android — это нормально</AlertTitle>
        <AlertDescription>
          Приложения нет в Google Play, поэтому Play Защита может назвать его
          неизвестным. Новую версию скачивайте с этой страницы и ставьте поверх
          старой. Приложение работает с данными этой рабочей зоны: если сайт
          недоступен, данные не загрузятся.
        </AlertDescription>
      </Alert>
      <Card className="workspace-panel">
        <CardContent className="grid gap-2 p-5 text-sm">
          <p className="eyebrow">ПРОВЕРКА ФАЙЛА</p>
          <p className="text-muted-foreground">
            Пакет <span className="font-mono">{release.packageName}</span>.
            Контрольная сумма SHA-256:
          </p>
          <div className="flex items-start gap-2">
            <code className="min-w-0 flex-1 rounded-lg bg-muted/50 px-2.5 py-2 font-mono text-xs break-all">
              {release.sha256}
            </code>
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="size-9 shrink-0 rounded-lg"
              aria-label="Скопировать контрольную сумму"
              onClick={() => void copyChecksum()}
            >
              <Copy size={15} />
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

export const MobileAppPage = () => {
  const query = useQuery(androidReleaseQuery)
  const release = query.data

  return (
    <WorkspaceLayout
      title="Мобильное приложение"
      description="Рабочая зона в телефоне: установите Android-версию и входите тем же логином, что и на сайте."
    >
      {query.isPending ? <LoadingState label="Проверяем сборку…" /> : null}
      {query.isError ? (
        <ErrorState
          label="Не удалось получить сведения о приложении."
          onRetry={() => void query.refetch()}
        />
      ) : null}
      {query.isSuccess && !release ? (
        <Card className="workspace-panel">
          <CardContent className="p-5">
            <EmptyState
              title="Сборка ещё не загружена"
              description="Когда Android-версия будет готова, здесь появится кнопка скачивания."
            />
          </CardContent>
        </Card>
      ) : null}
      {release ? (
        <div className="grid gap-4">
          <ReleaseCard release={release} />
          <div className="grid gap-4 lg:grid-cols-2">
            <InstallSteps release={release} />
            <FeatureList />
          </div>
          <ReleaseDetails release={release} />
          <p className="text-sm text-muted-foreground">
            Версия для iPhone пока не собиралась.
          </p>
        </div>
      ) : null}
    </WorkspaceLayout>
  )
}
