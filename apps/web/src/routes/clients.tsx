import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { createFileRoute } from "@tanstack/react-router"
import { BriefcaseBusiness, CirclePlus, Search, UserRound } from "lucide-react"
import { type FormEvent, useMemo, useState } from "react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/features/workspace/WorkspaceUI"
import { WorkspaceLayout } from "@/features/workspace/WorkspaceLayout"
import {
  createClient,
  formatMoney,
  getWorkspace,
  type NewClient,
} from "@/features/workspace/workspace.api"

const ClientForm = ({ onDone }: { onDone: () => void }) => {
  const queryClient = useQueryClient()
  const [name, setName] = useState("")
  const [phone, setPhone] = useState("")
  const [website, setWebsite] = useState("")
  const [address, setAddress] = useState("")
  const mutation = useMutation({
    mutationFn: (input: NewClient) => createClient(input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["workspace"] })
      setName("")
      setPhone("")
      setWebsite("")
      setAddress("")
      onDone()
      toast.success("Клиент добавлен в рабочую зону.")
    },
    onError: (error) =>
      toast.error(
        error instanceof Error ? error.message : "Не удалось сохранить клиента."
      ),
  })

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const normalizedWebsite =
      website.trim() && !/^https?:\/\//iu.test(website.trim())
        ? `https://${website.trim()}`
        : website.trim()
    mutation.mutate({
      name: name.trim(),
      phone: phone.trim(),
      website: normalizedWebsite,
      address: address.trim(),
    })
  }

  return (
    <Card className="workspace-panel">
      <CardContent className="p-5 sm:p-6">
        <div className="mb-5">
          <p className="eyebrow">НОВАЯ КАРТОЧКА</p>
          <h2 className="mt-1 text-lg font-semibold">Добавить клиента</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Только рабочие контакты — без паролей и секретов.
          </p>
        </div>
        <form className="grid gap-4 sm:grid-cols-2" onSubmit={submit}>
          <div className="grid gap-2">
            <Label htmlFor="client-name">Имя или название *</Label>
            <Input
              id="client-name"
              autoComplete="name"
              required
              maxLength={120}
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Например, Анна Иванова"
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="client-phone">Телефон *</Label>
            <Input
              id="client-phone"
              type="tel"
              autoComplete="tel"
              required
              minLength={3}
              maxLength={32}
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              placeholder="+7 900 000-00-00"
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="client-website">Сайт или домен</Label>
            <Input
              id="client-website"
              inputMode="url"
              maxLength={255}
              value={website}
              onChange={(event) => setWebsite(event.target.value)}
              placeholder="example.ru"
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="client-address">Город или заметка</Label>
            <Input
              id="client-address"
              maxLength={500}
              value={address}
              onChange={(event) => setAddress(event.target.value)}
              placeholder="Удобное время для связи"
            />
          </div>
          <div className="sm:col-span-2">
            <Button className="h-10 rounded-xl" disabled={mutation.isPending}>
              <CirclePlus data-icon="inline-start" size={16} />
              {mutation.isPending ? "Сохраняем…" : "Сохранить клиента"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  )
}

const ClientsPage = () => {
  const query = useQuery({ queryKey: ["workspace"], queryFn: getWorkspace })
  const [search, setSearch] = useState("")
  const [showForm, setShowForm] = useState(false)
  const clients = useMemo(
    () => query.data?.clients ?? [],
    [query.data?.clients]
  )
  const projects = query.data?.projects ?? []
  const visibleClients = useMemo(() => {
    const needle = search.trim().toLocaleLowerCase("ru")
    return clients.filter((client) =>
      `${client.name} ${client.phone} ${client.website} ${client.address}`
        .toLocaleLowerCase("ru")
        .includes(needle)
    )
  }, [clients, search])

  if (query.isPending)
    return (
      <WorkspaceLayout title="Клиенты">
        <LoadingState label="Загружаем список клиентов…" />
      </WorkspaceLayout>
    )
  if (query.isError || !query.data)
    return (
      <WorkspaceLayout title="Клиенты">
        <ErrorState onRetry={() => void query.refetch()} />
      </WorkspaceLayout>
    )

  return (
    <WorkspaceLayout
      title="Клиенты"
      description="Контакты и текущие проекты — без лишних деталей и открытых страниц."
      action={
        <Button
          className="rounded-xl"
          onClick={() => setShowForm((value) => !value)}
          aria-expanded={showForm}
        >
          <CirclePlus data-icon="inline-start" size={16} />
          {showForm ? "Свернуть" : "Новый клиент"}
        </Button>
      }
    >
      {showForm && <ClientForm onDone={() => setShowForm(false)} />}

      <div className="workspace-toolbar">
        <div>
          <p className="text-sm font-semibold">Ваша база</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {clients.length} {clients.length === 1 ? "клиент" : "клиентов"}
          </p>
        </div>
        <div className="relative w-full sm:max-w-xs">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground"
            size={16}
            aria-hidden="true"
          />
          <Input
            aria-label="Найти клиента"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Имя или телефон"
            className="h-10 rounded-xl pl-9"
          />
        </div>
      </div>

      {visibleClients.length === 0 ? (
        <EmptyState
          title={
            clients.length === 0 ? "Клиентов пока нет" : "Ничего не найдено"
          }
          description={
            clients.length === 0
              ? "Создайте первую карточку — и связывайте с ней проекты и оплаты."
              : "Попробуйте поискать по другому имени или номеру."
          }
          action={
            clients.length === 0 ? (
              <Button
                className="mt-4 rounded-xl"
                onClick={() => setShowForm(true)}
              >
                <CirclePlus data-icon="inline-start" size={16} />
                Добавить клиента
              </Button>
            ) : undefined
          }
        />
      ) : (
        <section className="record-grid" aria-label="Список клиентов">
          {visibleClients.map((client) => {
            const clientProjects = projects.filter(
              (project) => project.clientId === client.id
            )
            const balance = clientProjects.reduce((sum, project) => {
              const paid = project.payments.reduce(
                (paymentSum, payment) =>
                  paymentSum + BigInt(payment.amountKopecks),
                0n
              )
              const remaining = BigInt(project.totalKopecks) - paid
              return (
                sum +
                (remaining > 0n && project.status !== "COMPLETED"
                  ? remaining
                  : 0n)
              )
            }, 0n)
            return (
              <Card key={client.id} className="workspace-panel record-card">
                <CardContent className="p-5">
                  <div className="flex items-start gap-3">
                    <span className="list-marker">
                      <UserRound size={17} aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <h2 className="truncate text-base font-semibold">
                        {client.name}
                      </h2>
                      <a
                        href={`tel:${client.phone.replace(/[^\d+]/gu, "")}`}
                        className="mt-1 inline-block text-sm text-primary hover:underline"
                      >
                        {client.phone}
                      </a>
                    </div>
                  </div>
                  <div className="client-card-details">
                    {client.website && (
                      <p className="truncate">{client.website}</p>
                    )}
                    {client.address && (
                      <p className="truncate">{client.address}</p>
                    )}
                  </div>
                  <div className="client-card-footer">
                    <span>
                      <BriefcaseBusiness size={14} aria-hidden="true" />
                      {clientProjects.length} проектов
                    </span>
                    <span
                      className={
                        balance > 0n
                          ? "text-foreground"
                          : "text-muted-foreground"
                      }
                    >
                      {balance > 0n
                        ? `К оплате ${formatMoney(balance)}`
                        : "Нет долга"}
                    </span>
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </section>
      )}
    </WorkspaceLayout>
  )
}

export const Route = createFileRoute("/clients")({ component: ClientsPage })
