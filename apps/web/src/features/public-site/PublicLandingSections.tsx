import {
  ArrowDown,
  ArrowRight,
  Check,
  Clock3,
  FileText,
  Layers3,
  LockKeyhole,
  MonitorSmartphone,
  PanelsTopLeft,
  Phone,
  Search,
  Snowflake,
  Sparkles,
} from "lucide-react"
import { useQuery } from "@tanstack/react-query"
import { useState } from "react"

import { BrandMark } from "@/components/BrandMark"
import { PublicHomepageAnnouncement } from "@/features/homepage-announcement/PublicHomepageAnnouncement"
import {
  getPublicHomepageAnnouncement,
  type PublicHomepageAnnouncement as Announcement,
  type PublicHomepageHolidayPresentation,
} from "@/features/homepage-announcement/homepage-announcement.api"
import { SakuraBackground } from "@/components/SakuraBackground"
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  publicPhoneDisplay,
  publicPhoneNumber,
} from "@/features/public-site/public-site.constants"
import {
  ScrollReveal,
  type ScrollRevealPreset,
} from "@/features/public-site/ScrollReveal"
import type { PublicPortfolioItem } from "@/features/public-site/public-portfolio.api"
import type { PublicServicePrice } from "@/features/public-site/public-service-prices.api"
import {
  formatPromotionEndDate,
  formatRubleAmount,
  isServicePromotionActive,
} from "@/lib/servicePricing"

const findPortfolioUrl = (description: string) => {
  const match = description.match(
    /https:\/\/(?:[\p{L}\p{N}-]+\.)+[\p{L}]{2,}(?:\/[^\s]*)?/iu
  )?.[0]
  if (!match) return null

  try {
    const url = new URL(match)
    return url.protocol === "https:" ? url.href : null
  } catch {
    return null
  }
}

const SectionIntro = ({
  id,
  eyebrow,
  title,
  description,
  preset,
}: {
  id: string
  eyebrow: string
  title: string
  description: string
  preset: ScrollRevealPreset
}) => (
  <ScrollReveal className="public-reveal" preset={preset}>
    <div className="public-section-intro">
      <p className="public-eyebrow">{eyebrow}</p>
      <h2 id={id}>{title}</h2>
      <p>{description}</p>
    </div>
  </ScrollReveal>
)

export const PublicHeader = () => {
  const holidayQuery = useQuery({
    queryKey: ["public-homepage-announcement"],
    queryFn: getPublicHomepageAnnouncement,
    staleTime: 30_000,
    retry: 1,
  })
  const holiday = holidayQuery.data?.holiday ?? null

  return (
    <>
      <header
        className={`public-header ${holiday ? "public-header--holiday" : ""}`}
      >
        <a
          className="public-brand"
          href="#top"
          aria-label="Жизнь самурая — наверх"
        >
          <BrandMark className="brand-symbol-small" />
          <span>
            <strong>Жизнь самурая</strong>
            <small>Создание сайтов</small>
          </span>
        </a>
        <nav className="public-nav" aria-label="Основная навигация">
          <a href="#services">Услуги и цены</a>
          <a href="#formats">Форматы</a>
          <a href="#portfolio">Примеры работ</a>
          <a href="#reviews">Отзывы</a>
          <a href="#process">Как работаем</a>
          <a href="#articles">Статьи</a>
          <a href="#faq">Вопросы</a>
        </nav>
        <a className="public-header-phone" href={`tel:${publicPhoneNumber}`}>
          <Phone aria-hidden="true" />
          <span>{publicPhoneDisplay}</span>
        </a>
        {holiday ? (
          <Sparkles
            className="public-header-holiday-sparkle"
            aria-hidden="true"
          />
        ) : null}
      </header>
      {holiday ? <PublicHolidayBanner holiday={holiday} /> : null}
    </>
  )
}

const PublicHolidayBanner = ({
  holiday,
}: {
  holiday: PublicHomepageHolidayPresentation
}) => (
  <aside className="public-holiday-banner" aria-label="Новогоднее объявление">
    <div className="public-holiday-banner-message">
      <Snowflake aria-hidden="true" />
      <p>{holiday.bannerText}</p>
    </div>
    {holiday.workScheduleText ? (
      <div className="public-holiday-banner-schedule">
        <Clock3 aria-hidden="true" />
        <p>
          <strong>График работы</strong>
          <span>{holiday.workScheduleText}</span>
        </p>
      </div>
    ) : null}
  </aside>
)

export const PublicHero = () => (
  <section className="public-hero" id="top" aria-labelledby="public-hero-title">
    <SakuraBackground tone="ink" className="public-hero-background" />
    <PublicHeader />
    <ScrollReveal className="public-hero-reveal" preset="rise" duration={0.9}>
      <div className="public-hero-content">
        <ScrollReveal
          className="public-hero-title-reveal"
          preset="bloom"
          delay={0.12}
          duration={1.05}
        >
          <h1 id="public-hero-title">
            Сайт, который <span>понятно расскажет</span> о вашем деле
          </h1>
        </ScrollReveal>
        <p className="public-hero-description">
          С помощью ИИ и шаблонов создаю сайт под вашу задачу и проверяю перед
          запуском.
        </p>
        <div className="public-hero-actions">
          <Button
            asChild
            className="public-hero-primary-cta h-14 rounded-full px-8 text-base"
          >
            <a href="#contact">
              Обсудить проект
              <ArrowRight data-icon="inline-end" />
            </a>
          </Button>
        </div>
      </div>
    </ScrollReveal>
    <a className="public-scroll-cue" href="#services">
      <span>Посмотреть услуги</span>
      <ArrowDown aria-hidden="true" />
    </a>
  </section>
)

export const PublicServicePrices = ({
  items,
  announcement,
  isLoading,
  isError,
  onChoose,
}: {
  items: PublicServicePrice[]
  announcement: Announcement | null
  isLoading: boolean
  isError: boolean
  onChoose: (service: string) => void
}) => (
  <section
    className="public-section public-prices-section"
    id="services"
    aria-labelledby="services-title"
  >
    <div className="public-section-inner">
      <PublicHomepageAnnouncement announcement={announcement} />
      <SectionIntro
        id="services-title"
        eyebrow="УСЛУГИ И СТАРТОВЫЕ ЦЕНЫ"
        title="Выберите подходящий формат"
        description="Ниже — актуальные ориентиры по стоимости и срокам. Состав страниц, материалы и итоговую цену согласуем до начала работы."
        preset="rise"
      />

      {isLoading ? (
        <p className="public-catalog-state" role="status">
          Загружаю актуальные услуги и цены…
        </p>
      ) : isError ? (
        <div className="public-catalog-state" role="status">
          <p>
            Не получилось загрузить прайс. Цены не буду подменять догадками.
          </p>
          <a href={`tel:${publicPhoneNumber}`}>
            Уточнить по телефону {publicPhoneDisplay}
          </a>
        </div>
      ) : items.length > 0 ? (
        <div className="public-price-grid">
          {items.map((item, index) => (
            <ScrollReveal
              className="public-grid-reveal"
              key={item.title}
              preset={
                index === 0 ? "tilt-left" : index === 1 ? "bloom" : "tilt-right"
              }
              delay={index * 0.12}
            >
              <Card className="public-price-card">
                <CardHeader className="public-price-card-header">
                  <span className="public-price-category">{item.category}</span>
                  <CardTitle>{item.title}</CardTitle>
                  <p className="public-price-included">
                    В стартовый вариант входит
                  </p>
                  <p className="public-price-description">{item.description}</p>
                </CardHeader>
                <CardContent className="public-price-card-details">
                  {item.promotionPriceKopecks && item.promotionEndsOn ? (
                    <div className="public-price-promotion">
                      <p className="public-price-amount public-price-amount--promotion">
                        <small>от</small>
                        <del
                          aria-label={`Обычная цена: ${formatRubleAmount(item.priceKopecks)}`}
                        >
                          {formatRubleAmount(item.priceKopecks)}
                        </del>
                        <ins
                          aria-label={`Цена по акции: ${formatRubleAmount(item.promotionPriceKopecks)}`}
                        >
                          {formatRubleAmount(item.promotionPriceKopecks)}
                        </ins>
                      </p>
                      <p className="public-price-promotion-note">
                        Акция до {formatPromotionEndDate(item.promotionEndsOn)}
                      </p>
                    </div>
                  ) : (
                    <p className="public-price-amount">
                      <small>от</small> {formatRubleAmount(item.priceKopecks)}
                    </p>
                  )}
                  {item.estimatedTime && (
                    <p className="public-price-time">
                      <Clock3 aria-hidden="true" />
                      <span>{item.estimatedTime}</span>
                    </p>
                  )}
                </CardContent>
                <CardFooter className="public-price-card-footer">
                  <Button
                    asChild
                    variant="outline"
                    className="h-11 w-full rounded-xl"
                  >
                    <a href="#contact" onClick={() => onChoose(item.title)}>
                      Обсудить формат
                      <ArrowRight data-icon="inline-end" />
                    </a>
                  </Button>
                </CardFooter>
              </Card>
            </ScrollReveal>
          ))}
        </div>
      ) : (
        <p className="public-catalog-state">
          Сейчас услуги не опубликованы. Позвоните — обсудим задачу напрямую.
        </p>
      )}
      <ScrollReveal className="public-reveal" preset="drift-right" delay={0.1}>
        <p className="public-price-disclaimer">
          Описание карточки показывает состав стартового варианта. До начала
          отдельно согласуем итоговый объём, стоимость и сроки; дополнительные
          пожелания оценим до выполнения.
        </p>
      </ScrollReveal>
    </div>
  </section>
)

const formatOffers = [
  {
    serviceTitle: "Лендинг на шаблоне · до 6–8 блоков",
    icon: PanelsTopLeft,
    title: "Лендинг на шаблоне",
    audience:
      "Подойдёт, если нужно быстро представить одну услугу или продукт.",
    scope: "Одна страница, до 6–8 блоков, готовая визуальная основа.",
  },
  {
    serviceTitle: "Сайт компании на шаблоне · до 5 страниц",
    icon: MonitorSmartphone,
    title: "Сайт компании на шаблоне",
    audience:
      "Для нескольких услуг или направлений, которым нужны отдельные страницы.",
    scope: "До 5 страниц на основе готового шаблона.",
  },
  {
    serviceTitle: "Лендинг без шаблона · до 8 блоков",
    icon: Sparkles,
    title: "Индивидуальный лендинг",
    audience:
      "Для одного предложения, когда важны своя структура и оформление.",
    scope: "Одна страница, индивидуальная структура, до 8 смысловых блоков.",
  },
  {
    serviceTitle: "Сайт компании без шаблона · до 5 страниц",
    icon: Layers3,
    title: "Индивидуальный сайт компании",
    audience:
      "Для бизнеса с несколькими направлениями и более подробной подачей.",
    scope: "До 5 страниц с индивидуальной структурой и оформлением.",
  },
]

export const PublicFormatsSection = ({
  items,
  isLoading,
  isError,
  onChoose,
}: {
  items: PublicServicePrice[]
  isLoading: boolean
  isError: boolean
  onChoose: (service: string) => void
}) => (
  <section
    className="public-section public-formats-section"
    id="formats"
    aria-labelledby="formats-title"
  >
    <div className="public-section-inner">
      <SectionIntro
        id="formats-title"
        eyebrow="СРАВНЕНИЕ ФОРМАТОВ"
        title="Шаблон или индивидуальная разработка?"
        description="Сравните стартовый объём, сроки и цены. Если сомневаетесь — выберите любой вариант или оставьте поле формата пустым: обсудим задачу вместе."
        preset="drift-right"
      />
      {isLoading ? (
        <p className="public-catalog-state" role="status">
          Загружаю актуальные форматы и цены…
        </p>
      ) : isError ? (
        <p className="public-catalog-state" role="status">
          Сравнение временно недоступно. Актуальные цены можно посмотреть в
          разделе услуг выше.
        </p>
      ) : (
        <div className="public-formats-grid">
          {formatOffers.flatMap((offer, index) => {
            const item = items.find(
              (price) => price.title === offer.serviceTitle
            )
            if (!item) return []
            const Icon = offer.icon
            const promotionActive = isServicePromotionActive(item)

            return [
              <ScrollReveal
                className="public-grid-reveal"
                key={item.title}
                preset={index % 2 === 0 ? "bloom" : "tilt-left"}
                delay={index * 0.12}
              >
                <article className="public-format-card">
                  <div className="public-format-icon" aria-hidden="true">
                    <Icon />
                  </div>
                  <span className="public-format-index">0{index + 1}</span>
                  <span className="public-format-audience">
                    {offer.audience}
                  </span>
                  <h3>{offer.title}</h3>
                  <p className="public-format-scope">{offer.scope}</p>
                  <p className="public-format-time">
                    <Clock3 aria-hidden="true" /> {item.estimatedTime}
                  </p>
                  <p
                    className={`public-format-price${promotionActive ? "public-format-price--promotion" : ""}`}
                  >
                    <small>от</small>
                    {promotionActive && item.promotionPriceKopecks ? (
                      <>
                        <del
                          aria-label={`Обычная цена: ${formatRubleAmount(item.priceKopecks)}`}
                        >
                          {formatRubleAmount(item.priceKopecks)}
                        </del>
                        <ins
                          aria-label={`Цена по акции: ${formatRubleAmount(item.promotionPriceKopecks)}`}
                        >
                          {formatRubleAmount(item.promotionPriceKopecks)}
                        </ins>
                      </>
                    ) : (
                      formatRubleAmount(item.priceKopecks)
                    )}
                  </p>
                  {promotionActive && item.promotionEndsOn && (
                    <p className="public-format-promotion-note">
                      Акция до {formatPromotionEndDate(item.promotionEndsOn)}
                    </p>
                  )}
                  <Button
                    asChild
                    variant="outline"
                    className="public-format-select h-11 w-full rounded-xl"
                  >
                    <a href="#contact" onClick={() => onChoose(item.title)}>
                      Выбрать формат
                      <ArrowRight data-icon="inline-end" />
                    </a>
                  </Button>
                </article>
              </ScrollReveal>,
            ]
          })}
        </div>
      )}
      <p className="public-format-note">
        Интернет-магазин и другие варианты из прайса — в карточках услуг выше:
        для них объём работ отличается от обычного сайта компании.
      </p>
    </div>
  </section>
)

const processSteps = [
  {
    icon: FileText,
    title: "Уточняем задачу",
    description:
      "Обсуждаем, для кого сайт, что нужно рассказать и какое действие ждём от посетителя.",
  },
  {
    icon: Layers3,
    title: "Согласуем формат",
    description:
      "Фиксируем состав работ, цену и срок, а также заранее обсуждаем порядок правок, оплату и то, какие материалы и доступы будут переданы.",
  },
  {
    icon: Sparkles,
    title: "Собираю сайт с помощью ИИ",
    description:
      "ИИ помогает ускорить подготовку структуры и материалов. Я адаптирую результат под вашу задачу и проверяю страницы.",
  },
  {
    icon: MonitorSmartphone,
    title: "Проверяем и готовим к запуску",
    description:
      "Проверяем отображение на телефоне. Если нужен домен, его регистрируем только на имя собственника будущего сайта.",
  },
]

export const PublicPortfolioSection = ({
  items,
  isLoading,
  isError,
}: {
  items: PublicPortfolioItem[]
  isLoading: boolean
  isError: boolean
}) => {
  const [search, setSearch] = useState("")
  const [selectedBadge, setSelectedBadge] = useState("")
  const badges = Array.from(
    new Set(items.map((item) => item.badge.trim()).filter(Boolean))
  ).sort((left, right) => left.localeCompare(right, "ru"))
  const normalizedSearch = search.trim().toLocaleLowerCase("ru-RU")
  const filteredItems = items.filter((item) => {
    const matchesBadge = !selectedBadge || item.badge === selectedBadge
    const searchableText = [
      item.title,
      item.badge,
      item.description,
      ...item.highlights,
    ]
      .join(" ")
      .toLocaleLowerCase("ru-RU")
    return matchesBadge && searchableText.includes(normalizedSearch)
  })

  return (
    <section
      className="public-section public-portfolio-section"
      id="portfolio"
      aria-labelledby="portfolio-title"
    >
      <div className="public-section-inner">
        <SectionIntro
          id="portfolio-title"
          eyebrow="ПРИМЕРЫ РАБОТ"
          title="Примеры сайтов и проектов"
          description="В карточках указаны задача, сделанные элементы и особенности проекта — если эти сведения добавлены. Собственные демонстрационные работы отдельно помечены, чтобы их не путать с заказами клиентов."
          preset="bloom"
        />
        {isLoading ? (
          <p className="public-catalog-state" role="status">
            Загружаю примеры работ…
          </p>
        ) : isError ? (
          <p className="public-catalog-state" role="status">
            Не удалось загрузить примеры работ. Попробуйте обновить страницу или
            свяжитесь со мной по телефону.
          </p>
        ) : items.length > 0 ? (
          <>
            <div className="public-portfolio-filters" role="search">
              <label className="public-portfolio-search">
                <Search aria-hidden="true" />
                <span className="sr-only">Поиск по примерам работ</span>
                <input
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Найти работу по названию или описанию"
                />
              </label>
              <label className="public-portfolio-category-filter">
                <span className="sr-only">Тип проекта</span>
                <select
                  value={selectedBadge}
                  onChange={(event) => setSelectedBadge(event.target.value)}
                >
                  <option value="">Все типы проектов</option>
                  {badges.map((badge) => (
                    <option key={badge} value={badge}>
                      {badge}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {filteredItems.length > 0 ? (
              <div className="public-portfolio-list" aria-live="polite">
                {filteredItems.map((item, index) => {
                  const portfolioUrl = findPortfolioUrl(item.description)

                  return (
                    <ScrollReveal
                      className="public-reveal"
                      key={item.id}
                      preset={index % 2 === 0 ? "drift-left" : "drift-right"}
                      delay={index * 0.14}
                    >
                      <article className="public-portfolio-card">
                        <div className="public-portfolio-image-wrap">
                          {item.imageUrl ? (
                            <img
                              src={item.imageUrl}
                              alt={`${item.title} — ${item.badge}`}
                              loading="lazy"
                              decoding="async"
                            />
                          ) : (
                            <div className="public-portfolio-image-placeholder">
                              <MonitorSmartphone aria-hidden="true" />
                              <span>Изображение добавляется</span>
                            </div>
                          )}
                        </div>
                        <div className="public-portfolio-copy">
                          <span className="public-portfolio-badge">
                            <Sparkles aria-hidden="true" />
                            {item.badge}
                          </span>
                          <h3>{item.title}</h3>
                          <p className="public-portfolio-description">
                            {item.description}
                          </p>
                          {item.highlights.length > 0 && (
                            <ul className="public-portfolio-points">
                              {item.highlights.map((highlight) => (
                                <li key={highlight}>
                                  <Check aria-hidden="true" />
                                  {highlight}
                                </li>
                              ))}
                            </ul>
                          )}
                          <div className="public-portfolio-actions">
                            {portfolioUrl && (
                              <Button
                                asChild
                                variant="outline"
                                className="h-11 rounded-xl px-5"
                              >
                                <a
                                  href={portfolioUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                >
                                  Открыть сайт проекта
                                  <ArrowRight data-icon="inline-end" />
                                </a>
                              </Button>
                            )}
                            <Button asChild className="h-11 rounded-xl px-5">
                              <a href="#contact">
                                Обсудить ваш сайт
                                <ArrowRight data-icon="inline-end" />
                              </a>
                            </Button>
                          </div>
                        </div>
                      </article>
                    </ScrollReveal>
                  )
                })}
              </div>
            ) : (
              <p className="public-catalog-state" role="status">
                По этим фильтрам работы не найдены. Измените запрос или выберите
                «Все типы проектов».
              </p>
            )}
          </>
        ) : (
          <p className="public-catalog-state">
            Новые примеры скоро появятся. Расскажите о своей задаче — подберём
            подходящий формат.
          </p>
        )}
      </div>
    </section>
  )
}

export const PublicProcessSection = () => (
  <section
    className="public-section public-process-section"
    id="process"
    aria-labelledby="process-title"
  >
    <div className="public-section-inner">
      <SectionIntro
        id="process-title"
        eyebrow="ПОНЯТНЫЙ ПРОЦЕСС"
        title="От идеи — к готовым страницам"
        description="Сначала разбираемся, что действительно нужно. Затем фиксируем формат, цену и примерный срок, чтобы не начинать вслепую."
        preset="drift-left"
      />
      <ol className="public-process-grid">
        {processSteps.map(({ icon: Icon, title, description }, index) => (
          <li key={title}>
            <ScrollReveal
              className="public-process-step"
              preset={
                index === 0
                  ? "step"
                  : index === 1
                    ? "drift-right"
                    : index === 2
                      ? "bloom"
                      : "drift-left"
              }
              delay={index * 0.1}
            >
              <div className="public-process-step-top">
                <span className="public-process-number">0{index + 1}</span>
                <Icon aria-hidden="true" />
              </div>
              <h3>{title}</h3>
              <p>{description}</p>
            </ScrollReveal>
          </li>
        ))}
      </ol>
      <ScrollReveal className="public-reveal" preset="drift-right" delay={0.12}>
        <div className="public-process-note">
          <Check aria-hidden="true" />
          <p>
            В прайсе указаны ориентиры. Конкретный список работ и срок
            подтверждаются после обсуждения проекта.
          </p>
        </div>
      </ScrollReveal>
    </div>
  </section>
)

const faqItems = [
  {
    question: "Почему цена указана «от»?",
    answer:
      "Это стартовый ориентир из прайса. Итог зависит от числа страниц, объёма материалов и согласованного состава работ — всё это уточним до начала.",
  },
  {
    question: "Что нужно подготовить?",
    answer:
      "Если уже есть тексты, фотографии, логотип и контакты — подготовьте их. Если чего-то пока нет, просто расскажите об идее: сначала определим, какие материалы понадобятся.",
  },
  {
    question: "Сколько занимает работа?",
    answer:
      "В карточках услуг указан примерный срок в рабочих днях. Точный срок подтвержу после того, как согласуем объём страниц и исходные материалы.",
  },
  {
    question: "На кого регистрируется домен?",
    answer:
      "Если проекту нужен домен, он регистрируется только на имя собственника будущего сайта, а не на исполнителя.",
  },
  {
    question: "Как согласуются правки и передача сайта?",
    answer:
      "До старта отдельно договоримся о порядке и объёме правок, а также о том, какие файлы и доступы входят в передачу. Эти условия фиксируются вместе с составом работ, ценой и сроком.",
  },
  {
    question: "Будут ли дополнительные расходы после запуска?",
    answer:
      "Домен, хостинг, платные сервисы и дальнейшее сопровождение могут оплачиваться отдельно. Если для выбранного решения они понадобятся, их стоимость и условия обсудим заранее — до подключения и начала работ.",
  },
  {
    question: "Нужно ли продолжать платить за поддержку сайта?",
    answer:
      "Постоянная поддержка не добавляется автоматически. Если она вам нужна, отдельно согласуем её состав, сроки и стоимость; домен, хостинг и сторонние сервисы оплачиваются по условиям их поставщиков.",
  },
  {
    question: "Можно обратиться, если я ещё не выбрал формат?",
    answer:
      "Да. Оставьте заявку или позвоните — обсудим, что именно нужно рассказать о вашем деле и какой вариант подойдёт.",
  },
]

export const PublicFaqSection = () => (
  <section
    className="public-section public-faq-section"
    id="faq"
    aria-labelledby="faq-title"
  >
    <div className="public-section-inner public-faq-layout">
      <ScrollReveal className="public-faq-reveal" preset="drift-left">
        <div className="public-faq-aside">
          <div className="public-faq-icon" aria-hidden="true">
            <FileText />
          </div>
          <p className="public-eyebrow">ПЕРЕД СТАРТОМ</p>
          <h2 id="faq-title">Частые вопросы</h2>
          <p>
            Если ваш вопрос не попал в список — напишите его в заявке, и я
            отвечу.
          </p>
          <a href="#contact">
            Задать свой вопрос <ArrowRight aria-hidden="true" />
          </a>
        </div>
      </ScrollReveal>
      <ScrollReveal
        className="public-faq-reveal"
        preset="drift-right"
        delay={0.12}
      >
        <Accordion
          type="single"
          collapsible
          className="public-faq-list"
          defaultValue="question-1"
        >
          {faqItems.map(({ question, answer }, index) => (
            <AccordionItem
              className="public-faq-item"
              key={question}
              value={`question-${index + 1}`}
            >
              <AccordionTrigger>{question}</AccordionTrigger>
              <AccordionContent>{answer}</AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </ScrollReveal>
    </div>
  </section>
)

export const PublicSiteFooter = () => (
  <footer className="public-site-footer">
    <ScrollReveal className="public-reveal" preset="rise">
      <div className="public-section-inner public-footer-inner">
        <a className="public-brand public-footer-brand" href="#top">
          <BrandMark className="brand-symbol-small" />
          <span>
            <strong>Жизнь самурая</strong>
            <small>Создание сайтов</small>
          </span>
        </a>
        <a className="public-footer-phone" href={`tel:${publicPhoneNumber}`}>
          <Phone aria-hidden="true" /> {publicPhoneDisplay}
        </a>
        <p className="public-footer-operator">
          Исполнитель — Картышов Владимир Александрович, самозанятый · г.
          Пушкино, Московская область
        </p>
        <p className="public-footer-privacy">
          <LockKeyhole aria-hidden="true" />
          <span>
            Данные из заявки не публикуются ·{" "}
            <a href="/privacy">Информация о данных</a>
          </span>
        </p>
        <Button
          asChild
          variant="outline"
          className="public-admin-link h-10 rounded-xl"
        >
          <a href="/workspace">
            <LockKeyhole data-icon="inline-start" />
            Вход для администратора
          </a>
        </Button>
        <small className="public-footer-note">
          Стоимость и сроки в прайсе — стартовые ориентиры; детали согласуются
          до начала работ.
        </small>
      </div>
    </ScrollReveal>
  </footer>
)
