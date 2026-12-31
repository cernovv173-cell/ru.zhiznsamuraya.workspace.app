import {
  ArrowRight,
  Clock3,
  MonitorSmartphone,
  Snowflake,
  Sparkles,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import type { PublicPortfolioItem } from "@/features/public-site/public-portfolio.api"
import type { PublicServicePrice } from "@/features/public-site/public-service-prices.api"

const featuredServiceTitles = [
  "Лендинг на шаблоне · до 6–8 блоков",
  "Сайт компании на шаблоне · до 5 страниц",
  "Интернет-магазин на шаблоне · до 30 товаров",
] as const

const featuredPortfolioTitles = [
  "Автосервис + Запчасти для корейских авто",
  "Автомойка и детейлинг",
  "Фабрика-студия мебели",
] as const

const selectByTitle = <T extends { title: string }>(
  items: T[],
  titles: readonly string[]
) => titles.flatMap((title) => items.filter((item) => item.title === title))

export const PublicSeasonalShowcase = ({
  holidayActive,
  services,
  servicesLoading,
  servicesError,
  portfolio,
  portfolioLoading,
  portfolioError,
  onChooseService,
}: {
  holidayActive: boolean
  services: PublicServicePrice[]
  servicesLoading: boolean
  servicesError: boolean
  portfolio: PublicPortfolioItem[]
  portfolioLoading: boolean
  portfolioError: boolean
  onChooseService: (service: string) => void
}) => {
  if (!holidayActive) return null

  const featuredServices = selectByTitle(services, featuredServiceTitles)
  const featuredPortfolio = selectByTitle(portfolio, featuredPortfolioTitles)

  return (
    <section
      className="public-section public-seasonal-section"
      aria-labelledby="public-seasonal-title"
    >
      <div className="public-section-inner">
        <header className="public-section-intro public-seasonal-intro">
          <p className="public-eyebrow public-seasonal-eyebrow">
            <Snowflake aria-hidden="true" />
            Новогодняя подборка
          </p>
          <h2 id="public-seasonal-title">Идеи для сайта к праздникам</h2>
          <p>
            Несколько форматов из действующего каталога и опубликованные работы
            — без новых пакетов и непроверенных примеров.
          </p>
        </header>

        <section
          className="public-seasonal-group"
          aria-labelledby="public-seasonal-services-title"
        >
          <div className="public-seasonal-group-heading">
            <span className="public-seasonal-icon" aria-hidden="true">
              <Sparkles />
            </span>
            <div>
              <p className="public-seasonal-label">Услуги</p>
              <h3 id="public-seasonal-services-title">Форматы из каталога</h3>
            </div>
          </div>

          {servicesLoading ? (
            <p className="public-seasonal-state" role="status">
              Загружаю актуальные форматы…
            </p>
          ) : servicesError ? (
            <p className="public-seasonal-state" role="status">
              Не получилось загрузить каталог услуг. Попробуйте позже.
            </p>
          ) : featuredServices.length > 0 ? (
            <div className="public-seasonal-service-grid">
              {featuredServices.map((service) => (
                <article
                  className="public-seasonal-service-card"
                  key={service.title}
                >
                  <span className="public-price-category">
                    {service.category}
                  </span>
                  <h4>{service.title}</h4>
                  <p className="public-seasonal-service-description">
                    {service.description}
                  </p>
                  {service.estimatedTime ? (
                    <p className="public-seasonal-service-time">
                      <Clock3 aria-hidden="true" />
                      <span>{service.estimatedTime}</span>
                    </p>
                  ) : null}
                  <Button
                    asChild
                    variant="outline"
                    className="public-seasonal-service-action h-11 rounded-xl"
                  >
                    <a
                      href="#contact"
                      onClick={() => onChooseService(service.title)}
                    >
                      Обсудить формат
                      <ArrowRight data-icon="inline-end" />
                    </a>
                  </Button>
                </article>
              ))}
            </div>
          ) : (
            <p className="public-seasonal-state">
              В каталоге пока нет опубликованных форматов для этой подборки.
            </p>
          )}
        </section>

        <section
          className="public-seasonal-group public-seasonal-portfolio"
          aria-labelledby="public-seasonal-portfolio-title"
        >
          <div className="public-seasonal-group-heading">
            <span className="public-seasonal-icon" aria-hidden="true">
              <MonitorSmartphone />
            </span>
            <div>
              <p className="public-seasonal-label">Портфолио</p>
              <h3 id="public-seasonal-portfolio-title">
                Реальные опубликованные проекты
              </h3>
            </div>
          </div>

          {portfolioLoading ? (
            <p className="public-seasonal-state" role="status">
              Загружаю опубликованные работы…
            </p>
          ) : portfolioError ? (
            <p className="public-seasonal-state" role="status">
              Не получилось загрузить портфолио. Попробуйте позже.
            </p>
          ) : featuredPortfolio.length > 0 ? (
            <div className="public-seasonal-project-grid">
              {featuredPortfolio.map((item) => (
                <article className="public-seasonal-project" key={item.id}>
                  <div className="public-seasonal-project-image">
                    {item.imageUrl ? (
                      <img
                        src={item.imageUrl}
                        alt={`${item.title} — ${item.badge}`}
                        loading="lazy"
                        decoding="async"
                      />
                    ) : (
                      <div className="public-seasonal-project-placeholder">
                        <MonitorSmartphone aria-hidden="true" />
                        <span>Изображение пока не добавлено</span>
                      </div>
                    )}
                  </div>
                  <div className="public-seasonal-project-copy">
                    <span className="public-seasonal-label">{item.badge}</span>
                    <h4>{item.title}</h4>
                    <p>{item.description}</p>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <p className="public-seasonal-state">
              Для этой подборки пока нет опубликованных работ.
            </p>
          )}

          <Button
            asChild
            variant="outline"
            className="public-seasonal-portfolio-action h-11 rounded-xl"
          >
            <a href="#portfolio">
              Смотреть всё портфолио
              <ArrowRight data-icon="inline-end" />
            </a>
          </Button>
        </section>
      </div>
    </section>
  )
}
