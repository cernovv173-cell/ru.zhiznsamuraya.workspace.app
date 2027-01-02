import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Link, useRouterState } from "@tanstack/react-router"
import {
  BookOpenText,
  BriefcaseBusiness,
  CalendarDays,
  ChevronDown,
  CircleDollarSign,
  Ellipsis,
  Gift,
  Image as ImageIcon,
  LayoutDashboard,
  ListTodo,
  LogOut,
  MessageSquareQuote,
  ShieldCheck,
  Smartphone,
  Tags,
  Timer,
  UsersRound,
} from "lucide-react"
import { useState } from "react"
import type { ReactNode } from "react"
import { toast } from "sonner"

import { BrandMark } from "@/components/BrandMark"
import { SakuraBackground } from "@/components/SakuraBackground"
import { Button } from "@/components/ui/button"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { getAdminSession, logoutAdmin } from "@/features/auth/auth.api"

const navigationSections = [
  {
    label: "Работа",
    items: [
      {
        to: "/workspace",
        label: "Сегодня",
        icon: LayoutDashboard,
        exact: true,
      },
      { to: "/week", label: "План на неделю", icon: CalendarDays },
      { to: "/projects", label: "Проекты", icon: BriefcaseBusiness },
      { to: "/clients", label: "Клиенты", icon: UsersRound },
    ],
  },
  {
    label: "Финансы",
    items: [
      { to: "/money", label: "Деньги", icon: CircleDollarSign },
      { to: "/price-list", label: "Прайс услуг", icon: Tags },
    ],
  },
  {
    label: "Сайт",
    items: [
      { to: "/portfolio", label: "Примеры работ", icon: ImageIcon },
      { to: "/promotions", label: "Акции", icon: Gift },
      { to: "/reviews", label: "Отзывы", icon: MessageSquareQuote },
      { to: "/announcement", label: "Объявление и график", icon: Timer },
    ],
  },
  {
    label: "Инструменты",
    items: [
      { to: "/templates", label: "Шаблоны проектов", icon: ListTodo },
      { to: "/knowledge", label: "База знаний", icon: BookOpenText },
      { to: "/android-updates", label: "Обновления Android", icon: Smartphone },
    ],
  },
] as const

type NavigationItem = (typeof navigationSections)[number]["items"][number]

const navigation = navigationSections.reduce<NavigationItem[]>(
  (items, section) => {
    items.push(...section.items)
    return items
  },
  []
)
const primaryNavigationPaths = new Set<string>([
  "/workspace",
  "/projects",
  "/clients",
  "/money",
])

const activeFor = (pathname: string, item: NavigationItem) =>
  "exact" in item && item.exact
    ? pathname === item.to
    : pathname.startsWith(item.to)

const getOpenNavigationSection = (pathname: string) => {
  const collapsedSections = getCollapsedNavigationSections()
  const activeSection = navigationSections.find((section) =>
    section.items.some((item) => activeFor(pathname, item))
  )
  if (activeSection && !collapsedSections.has(activeSection.label)) {
    return activeSection.label
  }
  return (
    navigationSections.find((section) => !collapsedSections.has(section.label))
      ?.label ?? null
  )
}

const primaryLinks = navigation.filter((item) =>
  primaryNavigationPaths.has(item.to)
)
const additionalLinks = navigation.filter(
  (item) => !primaryNavigationPaths.has(item.to)
)

const collapsedSectionsStorageKey =
  "life-samurai.workspace.collapsed-navigation-sections"

const getCollapsedNavigationSections = () => {
  if (typeof window === "undefined") return new Set<string>()
  try {
    const stored: unknown = JSON.parse(
      window.localStorage.getItem(collapsedSectionsStorageKey) ?? "[]"
    )
    if (!Array.isArray(stored)) return new Set<string>()
    const sectionLabels = new Set<string>(
      navigationSections.map((section) => section.label)
    )
    return new Set(
      stored.filter(
        (label): label is string =>
          typeof label === "string" && sectionLabels.has(label)
      )
    )
  } catch {
    return new Set<string>()
  }
}

const saveOpenNavigationSection = (openSection: string | null) => {
  if (typeof window === "undefined") return
  try {
    const collapsedSections = navigationSections
      .filter((section) => section.label !== openSection)
      .map((section) => section.label)
    window.localStorage.setItem(
      collapsedSectionsStorageKey,
      JSON.stringify(collapsedSections)
    )
  } catch {
    // The navigation still works when browser storage is unavailable.
  }
}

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
  const canViewItem = (item: NavigationItem) =>
    item.to !== "/reviews" || sessionQuery.data?.role === "OWNER"
  const visibleAdditionalLinks = additionalLinks.filter(canViewItem)
  const [openSection, setOpenSection] = useState(() =>
    getOpenNavigationSection(pathname)
  )

  const renderLink = (item: NavigationItem) => {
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
            {navigationSections.map((section) => {
              const sectionItems = section.items.filter(
                (item) =>
                  !primaryNavigationPaths.has(item.to) && canViewItem(item)
              )
              if (sectionItems.length === 0) return null
              return (
                <div key={section.label}>
                  <p className="workspace-mobile-menu-heading">
                    {section.label}
                  </p>
                  {sectionItems.map((item) => {
                    const Icon = item.icon
                    const active = activeFor(pathname, item)
                    return (
                      <DropdownMenuItem
                        key={item.to}
                        asChild
                        className={`workspace-mobile-menu-item ${active ? "workspace-mobile-menu-item-active" : ""}`}
                      >
                        <Link
                          to={item.to}
                          aria-current={active ? "page" : undefined}
                        >
                          <Icon size={17} aria-hidden="true" />
                          <span>{item.label}</span>
                        </Link>
                      </DropdownMenuItem>
                    )
                  })}
                </div>
              )
            })}
          </DropdownMenuContent>
        </DropdownMenu>
      </nav>
    )
  }

  return (
    <nav
      aria-label="Разделы рабочего пространства"
      className="workspace-sidebar-navigation"
    >
      <div className="workspace-nav-sections">
        {navigationSections.map((section) => (
          <section key={section.label}>
            <Collapsible
              className="workspace-nav-section-disclosure"
              open={openSection === section.label}
              onOpenChange={(open) => {
                const nextOpenSection = open ? section.label : null
                setOpenSection(nextOpenSection)
                saveOpenNavigationSection(nextOpenSection)
              }}
            >
              <h2 className="workspace-nav-section-heading">
                <CollapsibleTrigger asChild>
                  <button
                    type="button"
                    className="workspace-nav-section-trigger"
                  >
                    <span className="workspace-nav-section-label">
                      {section.label}
                    </span>
                    <ChevronDown
                      size={14}
                      className="workspace-nav-section-chevron"
                      aria-hidden="true"
                    />
                  </button>
                </CollapsibleTrigger>
              </h2>
              <CollapsibleContent className="workspace-nav-section-content overflow-hidden duration-200 data-open:animate-accordion-down data-closed:animate-accordion-up">
                {section.items.filter(canViewItem).map(renderLink)}
              </CollapsibleContent>
            </Collapsible>
          </section>
        ))}
      </div>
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
