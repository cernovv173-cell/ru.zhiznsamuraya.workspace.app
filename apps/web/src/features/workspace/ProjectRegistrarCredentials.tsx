import { useQuery, useQueryClient } from "@tanstack/react-query"
import { type FormEvent, useEffect, useState } from "react"
import { toast } from "sonner"
import {
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  KeyRound,
  Save,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import { Input } from "@/components/ui/input"
import {
  getProjectNicRuCredentials,
  getProjectRegistrarCredentials,
  saveProjectNicRuCredentials,
  saveProjectRegistrarCredentials,
  type ProjectRegistrarCredentials as Credentials,
} from "@/features/workspace/workspace.api"

const emptyCredentials = (): Credentials => ({ login: "", password: "" })

const registrarProviders = [
  {
    id: "regru",
    name: "REG.RU",
    getCredentials: getProjectRegistrarCredentials,
    saveCredentials: saveProjectRegistrarCredentials,
  },
  {
    id: "nicru",
    name: "NIC.RU",
    getCredentials: getProjectNicRuCredentials,
    saveCredentials: saveProjectNicRuCredentials,
  },
] as const

type RegistrarProvider = (typeof registrarProviders)[number]

const RegistrarCredentialFields = ({
  projectId,
  provider,
}: {
  projectId: string
  provider: RegistrarProvider
}) => {
  const queryClient = useQueryClient()
  const queryKey = ["project-registrar-credentials", provider.id, projectId]
  const [draft, setDraft] = useState<Credentials | null>(null)
  const [hasSaved, setHasSaved] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const query = useQuery({
    queryKey,
    queryFn: ({ signal }) => provider.getCredentials(projectId, signal),
    gcTime: 0,
    retry: false,
  })
  const credentials = draft ?? query.data?.credentials ?? emptyCredentials()
  useEffect(
    () => () => {
      queryClient.removeQueries({
        queryKey: ["project-registrar-credentials", provider.id, projectId],
        exact: true,
      })
    },
    [projectId, provider.id, queryClient]
  )

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const login = credentials.login.trim()
    if (!login || !credentials.password) {
      toast.error(`Укажите логин и пароль ${provider.name}.`)
      return
    }

    const input = { login, password: credentials.password }
    setIsSaving(true)
    try {
      await provider.saveCredentials(projectId, input)
      setDraft(input)
      setHasSaved(true)
      toast.success(`Доступы ${provider.name} сохранены.`)
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : `Не удалось сохранить доступы ${provider.name}.`
      )
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <Card className="workspace-panel">
      <div className="workspace-panel-heading">
        <div>
          <p className="eyebrow">ДОСТУПЫ ПРОЕКТА</p>
          <h2 className="mt-1 text-lg font-semibold">
            Аккаунт {provider.name}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Пароль сохраняется в зашифрованном виде и не попадает в общий список
            проектов.
          </p>
        </div>
      </div>
      <CardContent className="grid gap-4 p-4 pt-0 sm:p-5 sm:pt-0">
        {query.isPending ? (
          <p className="text-sm text-muted-foreground" role="status">
            Загружаем сохранённые данные…
          </p>
        ) : query.isError ? (
          <div className="grid gap-3 rounded-xl border border-destructive/20 bg-destructive/5 p-4">
            <p className="text-sm text-destructive" role="alert">
              {query.error instanceof Error
                ? query.error.message
                : `Не удалось загрузить данные ${provider.name}.`}
            </p>
            <Button
              type="button"
              variant="outline"
              className="w-fit rounded-lg"
              onClick={() => void query.refetch()}
            >
              Повторить загрузку
            </Button>
          </div>
        ) : (
          <form className="grid gap-4" onSubmit={submit}>
            <FieldGroup className="grid gap-4 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor={`${provider.id}-login-${projectId}`}>
                  Логин {provider.name}
                </FieldLabel>
                <Input
                  id={`${provider.id}-login-${projectId}`}
                  required
                  maxLength={255}
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  value={credentials.login}
                  onChange={(event) =>
                    setDraft({ ...credentials, login: event.target.value })
                  }
                  disabled={isSaving}
                  placeholder="Логин аккаунта"
                />
              </Field>
              <Field>
                <FieldLabel htmlFor={`${provider.id}-password-${projectId}`}>
                  Пароль {provider.name}
                </FieldLabel>
                <InputGroup className="h-10">
                  <InputGroupInput
                    id={`${provider.id}-password-${projectId}`}
                    required
                    type={showPassword ? "text" : "password"}
                    maxLength={2048}
                    autoComplete="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    value={credentials.password}
                    onChange={(event) =>
                      setDraft({ ...credentials, password: event.target.value })
                    }
                    disabled={isSaving}
                    placeholder="Пароль аккаунта"
                  />
                  <InputGroupAddon align="inline-end">
                    <InputGroupButton
                      type="button"
                      size="icon-sm"
                      aria-label={
                        showPassword ? "Скрыть пароль" : "Показать пароль"
                      }
                      disabled={isSaving}
                      onClick={() => setShowPassword((visible) => !visible)}
                    >
                      {showPassword ? (
                        <EyeOff data-icon="inline-start" />
                      ) : (
                        <Eye data-icon="inline-start" />
                      )}
                    </InputGroupButton>
                  </InputGroupAddon>
                </InputGroup>
              </Field>
            </FieldGroup>
            <div className="flex flex-wrap items-center gap-3">
              <Button className="rounded-xl" disabled={isSaving}>
                <Save data-icon="inline-start" size={15} />
                {isSaving ? "Сохраняем…" : "Сохранить доступы"}
              </Button>
              {(hasSaved || Boolean(query.data?.credentials)) && (
                <span className="text-sm text-muted-foreground" role="status">
                  Сохранённые данные загружены в форму
                </span>
              )}
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  )
}

const RegistrarCredentialSection = ({
  projectId,
  provider,
}: {
  projectId: string
  provider: RegistrarProvider
}) => {
  const [open, setOpen] = useState(false)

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
              <KeyRound data-icon="inline-start" />
              Доступ к {provider.name}
            </span>
            <span className="text-xs font-normal text-muted-foreground">
              Логин и пароль хранятся отдельно для каждого проекта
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
        {open && (
          <RegistrarCredentialFields
            key={`${projectId}-${provider.id}`}
            projectId={projectId}
            provider={provider}
          />
        )}
      </CollapsibleContent>
    </Collapsible>
  )
}

export const ProjectRegistrarCredentials = ({
  projectId,
}: {
  projectId: string
}) => (
  <div className="grid gap-3">
    {registrarProviders.map((provider) => (
      <RegistrarCredentialSection
        key={provider.id}
        projectId={projectId}
        provider={provider}
      />
    ))}
  </div>
)
