import { useMutation, useQueryClient } from "@tanstack/react-query"
import {
  ArrowRight,
  Eye,
  EyeOff,
  KeyRound,
  LockKeyhole,
  ShieldCheck,
} from "lucide-react"
import { type FormEvent, useState } from "react"

import { SakuraBackground } from "@/components/SakuraBackground"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

import { loginAdmin } from "./auth.api"

export const LoginScreen = () => {
  const queryClient = useQueryClient()
  const [username, setUsername] = useState("")
  const [password, setPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const login = useMutation({
    mutationFn: loginAdmin,
    onSuccess: (session) => {
      queryClient.setQueryData(["auth", "session"], session)
    },
  })

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    login.mutate({ username: username.trim(), password })
  }

  return (
    <main className="login-shell">
      <SakuraBackground tone="ink" />
      <div className="login-grid" aria-hidden="true" />
      <div className="login-orbit login-orbit-one" aria-hidden="true" />
      <div className="login-orbit login-orbit-two" aria-hidden="true" />

      <div className="login-content">
        <section className="login-brand">
          <div className="brand-symbol" aria-hidden="true">
            <span>武</span>
          </div>
          <p className="eyebrow">ЛИЧНОЕ РАБОЧЕЕ ПРОСТРАНСТВО</p>
          <h1>Жизнь самурая</h1>
          <p className="login-lead">
            Проекты, клиенты и деньги — собраны в одном спокойном месте.
          </p>
          <div className="private-note">
            <ShieldCheck size={17} aria-hidden="true" />
            <span>Доступ только для администратора</span>
          </div>
        </section>

        <Card className="login-card">
          <CardContent className="p-6 sm:p-8">
            <div className="login-card-icon">
              <LockKeyhole size={19} aria-hidden="true" />
            </div>
            <p className="eyebrow text-primary">ЗАКРЫТЫЙ ВХОД</p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight">
              Войти в кабинет
            </h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              Используйте данные администратора, чтобы открыть рабочую зону.
            </p>

            <form className="mt-7 grid gap-5" onSubmit={submit}>
              <div className="grid gap-2">
                <Label htmlFor="admin-username">Логин</Label>
                <Input
                  autoComplete="username"
                  autoCapitalize="none"
                  autoCorrect="off"
                  id="admin-username"
                  name="username"
                  required
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                  placeholder="Логин администратора"
                  className="h-11 rounded-xl bg-background px-3"
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="admin-password">Пароль</Label>
                <div className="relative">
                  <KeyRound
                    className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted-foreground"
                    size={16}
                    aria-hidden="true"
                  />
                  <Input
                    autoComplete="current-password"
                    id="admin-password"
                    name="password"
                    required
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="••••••••"
                    className="h-11 rounded-xl bg-background pr-12 pl-10"
                  />
                  <Button
                    aria-controls="admin-password"
                    aria-label={
                      showPassword ? "Скрыть пароль" : "Показать пароль"
                    }
                    aria-pressed={showPassword}
                    className="absolute top-1/2 right-2.5 -translate-y-1/2 text-muted-foreground"
                    onClick={() => setShowPassword((visible) => !visible)}
                    size="icon-sm"
                    type="button"
                    variant="ghost"
                  >
                    {showPassword ? <EyeOff /> : <Eye />}
                  </Button>
                </div>
              </div>

              {login.isError && (
                <p
                  role="alert"
                  className="rounded-xl bg-destructive/8 px-3.5 py-3 text-sm text-destructive"
                >
                  {login.error instanceof Error
                    ? login.error.message
                    : "Не удалось войти. Проверьте логин и пароль."}
                </p>
              )}

              <Button
                className="h-11 w-full rounded-xl text-sm font-semibold"
                disabled={login.isPending}
              >
                {login.isPending ? "Проверяем доступ…" : "Войти в рабочую зону"}
                {!login.isPending && (
                  <ArrowRight data-icon="inline-end" size={16} />
                )}
              </Button>
            </form>

            <div className="login-security-note">
              <span className="security-dot" />
              Сеанс защищён и завершится автоматически
            </div>
          </CardContent>
        </Card>
      </div>

      <footer className="login-footer">
        <span>ЖИЗНЬ САМУРАЯ</span>
        <span>Личный кабинет · вход по приглашению</span>
      </footer>
    </main>
  )
}
