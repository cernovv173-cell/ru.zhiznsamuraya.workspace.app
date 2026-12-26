import { useQuery } from "@tanstack/react-query"
import { LockKeyhole, RefreshCw } from "lucide-react"
import type { ReactNode } from "react"

import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { HttpError } from "@/lib/fetchJson"

import { getAdminSession } from "./auth.api"
import { LoginScreen } from "./LoginScreen"

export const AuthBoundary = ({ children }: { children: ReactNode }) => {
  const session = useQuery({
    queryKey: ["auth", "session"],
    queryFn: getAdminSession,
    staleTime: 5 * 60_000,
  })

  if (session.isPending) {
    return (
      <main className="grid min-h-svh place-items-center bg-background p-6">
        <div className="flex items-center gap-3 text-sm text-muted-foreground">
          <span className="size-2 animate-pulse rounded-full bg-primary" />
          Проверяем защищённый сеанс…
        </div>
      </main>
    )
  }

  if (session.isError && session.error instanceof HttpError && session.error.status === 401) {
    return <LoginScreen />
  }

  if (session.isError) {
    return (
      <main className="grid min-h-svh place-items-center bg-background p-6">
        <Card className="w-full max-w-md rounded-2xl">
          <CardContent className="p-7 text-center">
            <div className="mx-auto grid size-12 place-items-center rounded-2xl bg-muted text-primary">
              <LockKeyhole size={20} aria-hidden="true" />
            </div>
            <h1 className="mt-4 text-xl font-semibold">Рабочая зона пока недоступна</h1>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              Не удалось связаться с сервером входа. Проверьте подключение и попробуйте ещё раз.
            </p>
            <Button className="mt-5" variant="outline" onClick={() => void session.refetch()}>
              <RefreshCw data-icon="inline-start" size={16} />
              Проверить снова
            </Button>
          </CardContent>
        </Card>
      </main>
    )
  }

  return children
}
