import type { QueryClient } from "@tanstack/react-query"
import { createRootRouteWithContext, Link, Outlet } from "@tanstack/react-router"

import { Button } from "@/components/ui/button"
import { AuthBoundary } from "@/features/auth/AuthBoundary"

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  component: () => (
    <AuthBoundary>
      <Outlet />
    </AuthBoundary>
  ),
  notFoundComponent: () => (
    <main className="grid min-h-svh place-content-center justify-items-center gap-4 p-6 text-center">
      <span className="eyebrow">404 · НЕ НАЙДЕНО</span>
      <h1 className="text-2xl font-semibold">Такого раздела нет</h1>
      <p className="max-w-sm text-sm text-muted-foreground">
        Вернитесь в рабочую зону — нужные разделы доступны из меню.
      </p>
      <Button asChild>
        <Link to="/">Открыть рабочую зону</Link>
      </Button>
    </main>
  ),
})
