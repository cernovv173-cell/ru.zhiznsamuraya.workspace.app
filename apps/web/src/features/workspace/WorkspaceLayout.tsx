import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Link, useRouterState } from "@tanstack/react-router"
import {
  BookOpenText,
  BriefcaseBusiness,
  CircleDollarSign,
  Ellipsis,
  Image as ImageIcon,
  LayoutDashboard,
  CalendarDays,
  ListTodo,
  LogOut,
  MessageSquareQuote,
  ShieldCheck,
  Smartphone,
  Tags,
  Timer,
  UsersRound,
} from "lucide-react"
import type { ReactNode } from "react"
import { toast } from "sonner"

import { BrandMark } from "@/components/BrandMark"
import { SakuraBackground } from "@/components/SakuraBackground"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { getAdminSession, logoutAdmin } from "@/features/auth/auth.api"

const navigation = [
  { to: "/workspace", label: "Сегодня", icon: LayoutDashboard, exact: true },
  { to: "/projects", label: "Проекты", icon: BriefcaseBusiness },
  { to: "/clients", label: "Клиенты", icon: UsersRound },
  { to: "/money", label: "Деньги", icon: CircleDollarSign },
  { to: "/price-list", label: "Прайс", icon: Tags },
  { to: "/portfolio", label: "Работы", icon: ImageIcon },
  { to: "/week", label: "Неделя", icon: CalendarDays },
  { to: "/knowledge", label: "Знания", icon: BookOpenText },
  { to: "/templates", label: "Шаблоны", icon: ListTodo },
  { to: "/announcement", label: "Вывеска", icon: Timer },
  { to: "/reviews", label: "Отзывы", icon: MessageSquareQuote },
  { to: "/android-updates", label: "Android-приложение", icon: Smartphone },
] as const

const activeFor = (pathname: string, item: (typeof navigation)[number]) =>
  "exact" in item && item.exact
    ? pathname === item.to
    : pathname.startsWith(item.to)

const primaryLinks = navigation.slice(0, 4)
const additionalLinks = navigation.slice(4)

const LogoutButton = ({ mobile = false }: { mobile?: boolean }) => {
  const queryClient = useQueryClient()
  const logout = useMutation({
    mutationFn: logoutAdmin,
    onSuccess: async () => {
      queryClient.removeQueries({ queryKey: ["workspace"] })
      await queryClient.invalidateQueries({ queryKey: ["auth", "session"] })
    },
    onError: () =>
      toast.error("Не удалось завершить сеанс. Попробуйте ещё раз."),
  })

  return (
    <Button
      type="button"
      variant="ghost"
      size={mobile ? "icon" : "default"}
      aria-label={mobile ? "Выйти из аккаунта" : undefined}
      className={
        mobile
          ? "workspace-logout-button size-10 rounded-xl"
          : "workspace-logout-button h-10 w-full justify-start rounded-xl px-3 text-muted-foreground"
      }
      onClick={() => logout.mutate()}
      disabled={logout.isPending}
    >
      <LogOut
        data-icon={mobile ? undefined : "inline-start"}
        size={17}
        aria-hidden="true"
      />
      {!mobile && (logout.isPending ? "Завершаем сеанс…" : "Выйти")}
    </Button>
  )
}

const Brand = ({ dark = false }: { dark?: boolean }) => (
  <Link
    to="/"
    className={`workspace-brand flex items-center gap-3 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring ${dark ? "workspace-brand-dark" : ""}`}
  >
    <BrandMark className="brand-symbol-small" />
    <span className="min-w-0">
      <span className="workspace-brand-title block truncate text-sm font-semibold tracking-tight">
        Жизнь самурая
      </span>
      <span className="workspace-brand-subtitle mt-0.5 block text-[11px] text-muted-foreground">
        ЛИЧНОЕ ПРОСТРАНСТВО
      </span>
    </span>
  </Link>
)

const NavigationLinks = ({ mobile = false }: { mobile?: boolean }) => {
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  })
  const sessionQuery = useQuery({
    queryKey: ["auth", "session"],
    queryFn: getAdminSession,
    staleTime: 60_000,
    retry: false,
  })
  const visibleAdditionalLinks = additionalLinks.filter(
    (item) => item.to !== "/reviews" || sessionQuery.data?.role === "OWNER"
  )

  const renderLink = (item: (typeof navigation)[number]) => {
    const Icon = item.icon
    const active = activeFor(pathname, item)
    return (
      <Link
        key={item.to}
        to={item.to}
        aria-current={active ? "page" : undefined}
        className={`workspace-nav-link ${mobile ? "workspace-nav-link-mobile" : ""} ${active ? "workspace-nav-link-active" : ""}`}
      >
        <Icon size={mobile ? 19 : 17} aria-hidden="true" />
        <span>{item.label}</span>
      </Link>
    )
  }

  const additionalActive = visibleAdditionalLinks.some((item) =>
    activeFor(pathname, item)
  )

  if (mobile) {
    return (
      <nav
        aria-label="Разделы рабочего пространства"
        className="grid grid-cols-5 gap-1"
      >
        {primaryLinks.map(renderLink)}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label="Ещё разделы"
              className={`workspace-nav-link workspace-nav-link-mobile ${additionalActive ? "workspace-nav-link-active" : ""}`}
            >
              <Ellipsis
                size={20}
                className="workspace-nav-more-icon"
                aria-hidden="true"
              />
              <span>Ещё</span>
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            side="top"
            align="end"
            sideOffset={9}
            className="workspace-mobile-menu"
          >
            <p className="workspace-mobile-menu-heading">Другие разделы</p>
            {visibleAdditionalLinks.map((item) => {
              const Icon = item.icon
              const active = activeFor(pathname, item)
              return (
                <DropdownMenuItem
                  key={item.to}
                  asChild
                  className={`workspace-mobile-menu-item ${active ? "workspace-mobile-menu-item-active" : ""}`}
                >
                  <Link to={item.to} aria-current={active ? "page" : undefined}>
                    <Icon size={17} aria-hidden="true" />
                    <span>{item.label}</span>
                  </Link>
                </DropdownMenuItem>
              )
            })}
          </DropdownMenuContent>
        </DropdownMenu>
      </nav>
    )
  }

  return (
    <nav aria-label="Разделы рабочего пространства" className="grid gap-1.5">
      {primaryLinks.map(renderLink)}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label="Ещё разделы"
            className={`workspace-nav-link ${additionalActive ? "workspace-nav-link-active" : ""}`}
          >
            <Ellipsis
              size={17}
              className="workspace-nav-more-icon"
              aria-hidden="true"
            />
            <span>Ещё</span>
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          side="right"
          align="start"
          sideOffset={8}
          className="workspace-sidebar-menu"
        >
          <p className="workspace-sidebar-menu-heading">Другие разделы</p>
          {visibleAdditionalLinks.map((item) => {
            const Icon = item.icon
            const active = activeFor(pathname, item)
            return (
              <DropdownMenuItem
                key={item.to}
                asChild
                className={`workspace-sidebar-menu-item ${active ? "workspace-sidebar-menu-item-active" : ""}`}
              >
                <Link to={item.to} aria-current={active ? "page" : undefined}>
                  <Icon size={17} aria-hidden="true" />
                  <span>{item.label}</span>
                </Link>
              </DropdownMenuItem>
            )
          })}
        </DropdownMenuContent>
      </DropdownMenu>
    </nav>
  )
}

export const WorkspaceLayout = ({
  title,
  description,
  action,
  children,
}: {
  title: string
  description?: string
  action?: ReactNode
  children: ReactNode
}) => {
  const today = new Intl.DateTimeFormat("ru-RU", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date())

  return (
    <div className="workspace-shell dark">
      <SakuraBackground />
      <aside className="workspace-sidebar">
        <Brand dark />
        <div className="workspace-private-tag">
          <ShieldCheck size={15} aria-hidden="true" />
          <span>Закрытая рабочая зона</span>
        </div>
        <div className="workspace-nav-label">РАБОТА</div>
        <NavigationLinks />
        <div className="workspace-sidebar-bottom">
          <div className="workspace-account">
            <span className="account-avatar">А</span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold">Администратор</span>
              <span className="block text-xs text-muted-foreground">
                Личный доступ
              </span>
            </span>
            <ShieldCheck
              size={16}
              className="text-primary"
              aria-label="Защищённый аккаунт"
            />
          </div>
          <LogoutButton />
        </div>
      </aside>

      <div className="workspace-main-column">
        <header className="workspace-mobile-header">
          <Brand />
          <div className="flex items-center gap-1">
            <LogoutButton mobile />
          </div>
        </header>

        <main className="workspace-main">
          <div className="workspace-page-heading">
            <div>
              <p className="eyebrow">{today}</p>
              <h1>{title}</h1>
              {description && (
                <p className="workspace-page-description">{description}</p>
              )}
            </div>
            {action && <div className="workspace-page-action">{action}</div>}
          </div>
          {children}
        </main>
      </div>

      <div className="workspace-mobile-nav">
        <NavigationLinks mobile />
      </div>
    </div>
  )
}
