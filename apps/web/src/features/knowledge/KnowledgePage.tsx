import { useMemo, useState } from "react"
import { BookOpenCheck, Search, ShieldCheck } from "lucide-react"
import { Link } from "@tanstack/react-router"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { AnimatedNumber } from "@/features/workspace/AnimatedNumber"
import { EmptyState } from "@/features/workspace/WorkspaceUI"
import { WorkspaceLayout } from "@/features/workspace/WorkspaceLayout"
import {
  knowledgeArticles,
  knowledgeCategories,
  type KnowledgeCategory,
} from "@/features/knowledge/knowledgeContent"

const pluralizeArticles = (count: number) => {
  const lastTwoDigits = count % 100
  const lastDigit = count % 10
  const word =
    lastTwoDigits >= 11 && lastTwoDigits <= 14
      ? "материалов"
      : lastDigit === 1
        ? "материал"
        : lastDigit >= 2 && lastDigit <= 4
          ? "материала"
          : "материалов"

  return word
}

export const KnowledgePage = () => {
  const [search, setSearch] = useState("")
  const [category, setCategory] = useState<KnowledgeCategory>("all")
  const normalizedSearch = search.trim().toLocaleLowerCase("ru-RU")

  const articles = useMemo(
    () =>
      knowledgeArticles.filter((article) => {
        const matchesCategory =
          category === "all" || article.category === category
        const searchableText = [
          article.categoryLabel,
          article.title,
          article.summary,
          ...article.points,
        ]
          .join(" ")
          .toLocaleLowerCase("ru-RU")
        const matchesSearch =
          !normalizedSearch || searchableText.includes(normalizedSearch)

        return matchesCategory && matchesSearch
      }),
    [category, normalizedSearch]
  )

  return (
    <WorkspaceLayout
      title="База знаний"
      description="Практические заметки по проектам, сайтам, деньгам и сохранности данных."
      action={
        <Button asChild variant="outline" className="rounded-xl">
          <Link to="/projects">
            <BookOpenCheck data-icon="inline-start" />К проектам
          </Link>
        </Button>
      }
    >
      <Card className="workspace-panel overflow-hidden">
        <CardContent className="grid gap-4 p-5 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-center sm:p-6">
          <span className="metric-icon metric-icon-red size-12 rounded-2xl">
            <BookOpenCheck size={21} aria-hidden="true" />
          </span>
          <div>
            <p className="eyebrow">КОРОТКАЯ ОПОРА</p>
            <h2 className="mt-1 text-lg font-semibold tracking-tight">
              Сначала договорённость, потом работа, затем проверка
            </h2>
            <p className="mt-1 max-w-3xl text-sm leading-6 text-muted-foreground">
              Зафиксируйте объём и следующий шаг в карточке, проверьте готовый
              результат по списку и записывайте только фактические оплаты.
            </p>
          </div>
        </CardContent>
      </Card>

      <section className="mt-5 grid gap-4" aria-label="Поиск по базе знаний">
        <FieldGroup className="gap-3">
          <Field>
            <FieldLabel htmlFor="knowledge-search" className="sr-only">
              Поиск по материалам
            </FieldLabel>
            <InputGroup className="h-11 rounded-xl bg-background">
              <InputGroupAddon>
                <Search aria-hidden="true" />
              </InputGroupAddon>
              <InputGroupInput
                id="knowledge-search"
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Например: SSL, оплата, контакт…"
              />
            </InputGroup>
          </Field>
          <Field>
            <FieldLabel id="knowledge-category-label">Тема</FieldLabel>
            <ToggleGroup
              type="single"
              aria-labelledby="knowledge-category-label"
              value={category}
              onValueChange={(value) => {
                if (value) setCategory(value as KnowledgeCategory)
              }}
              variant="outline"
              size="sm"
              spacing={1}
              className="flex flex-wrap"
            >
              {knowledgeCategories.map((item) => (
                <ToggleGroupItem key={item.value} value={item.value}>
                  {item.label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </Field>
        </FieldGroup>

        <p className="text-sm text-muted-foreground" aria-live="polite">
          <AnimatedNumber value={articles.length} />{" "}
          {pluralizeArticles(articles.length)}
          {normalizedSearch
            ? ` по запросу «${search.trim()}»`
            : " в справочнике"}
        </p>
      </section>

      {articles.length === 0 ? (
        <Card className="workspace-panel mt-3">
          <CardContent className="p-4 sm:p-6">
            <EmptyState
              title="Ничего не нашлось"
              description="Попробуйте другое слово или выберите тему «Все темы»."
            />
          </CardContent>
        </Card>
      ) : (
        <section
          className="mt-3 grid gap-3 lg:grid-cols-2"
          aria-label="Материалы базы знаний"
        >
          {articles.map((article) => {
            const Icon = article.icon

            return (
              <Card key={article.id} className="workspace-panel h-full">
                <CardHeader className="gap-3 px-5 py-4 sm:px-6">
                  <div className="flex items-start justify-between gap-3">
                    <Badge
                      variant="secondary"
                      className="rounded-full font-medium"
                    >
                      {article.categoryLabel}
                    </Badge>
                    <span
                      className={`metric-icon metric-icon-${article.iconTone} size-9 rounded-xl`}
                    >
                      <Icon size={17} aria-hidden="true" />
                    </span>
                  </div>
                  <div>
                    <CardTitle className="text-base leading-6 sm:text-lg">
                      {article.title}
                    </CardTitle>
                    <CardDescription className="mt-1 leading-5">
                      {article.summary}
                    </CardDescription>
                  </div>
                </CardHeader>
                <CardContent className="px-5 pb-5 sm:px-6 sm:pb-6">
                  <ul className="grid gap-3">
                    {article.points.map((point) => (
                      <li
                        key={point}
                        className="flex gap-2.5 text-sm leading-6"
                      >
                        <span
                          className="mt-2 size-1.5 shrink-0 rounded-full bg-primary"
                          aria-hidden="true"
                        />
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            )
          })}
        </section>
      )}

      <Card className="workspace-panel mt-5 border-dashed">
        <CardContent className="flex gap-3 p-4 sm:p-5">
          <ShieldCheck
            className="mt-0.5 shrink-0 text-primary"
            size={18}
            aria-hidden="true"
          />
          <p className="text-xs leading-5 text-muted-foreground">
            Справочник составлен по материалам APK «Жизнь самурая» 1.9.3.
            Описания шифрования, резервных копий и синхронизации относятся к
            мобильному приложению и не являются обещанием таких же механизмов в
            этой веб-панели.
          </p>
        </CardContent>
      </Card>
    </WorkspaceLayout>
  )
}
