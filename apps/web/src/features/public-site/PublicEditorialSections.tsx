import { useQuery } from "@tanstack/react-query"
import { BookOpen, Quote } from "lucide-react"

import { PublicReviewForm } from "@/features/public-site/PublicReviewForm"
import { getPublicReviews } from "@/features/public-site/public-reviews.api"

const articles = [
  {
    label: "ФОРМАТ САЙТА",
    title: "Лендинг или сайт компании: как выбрать",
    summary:
      "Ориентируйтесь не на моду, а на число задач, которые посетитель должен решить.",
    content: (
      <>
        <p>
          <strong>Лендинг</strong> подходит, когда нужно рассказать об одном
          продукте, услуге или предложении и привести человека к одному главному
          действию: оставить заявку, записаться или позвонить. Его содержание
          обычно можно собрать на одной странице в понятный путь: задача
          клиента, решение, условия и контакт.
        </p>
        <p>
          <strong>Сайт компании</strong> удобнее, если у вас несколько услуг,
          направлений или аудиторий. Отдельные страницы помогают посетителю
          быстро найти нужное, а вам — подробно показать услуги, команду,
          проекты, ответы на вопросы и контакты.
        </p>
        <div className="public-article-callout">
          <strong>Простое правило</strong>
          <p>
            Если всё ведёт к одному предложению и одному действию — начните с
            лендинга. Если посетителям нужно выбирать между разными
            направлениями и изучать их отдельно — рассмотрите сайт компании. До
            начала работ можно обсудить структуру и уточнить подходящий формат.
          </p>
        </div>
      </>
    ),
  },
  {
    label: "ПОДГОТОВКА К ЗАКАЗУ",
    title: "Что подготовить перед заказом сайта",
    summary:
      "Необязательно писать готовые тексты — достаточно собрать исходные факты.",
    content: (
      <>
        <p>
          Для первого разговора хватит коротких заметок. Подготовьте то, что уже
          знаете, а пробелы можно спокойно уточнить вместе.
        </p>
        <ul>
          <li>
            <strong>Цель и аудиторию:</strong> кому нужен сайт и какое действие
            посетитель должен совершить.
          </li>
          <li>
            <strong>Информацию об услугах:</strong> что предлагаете, чем
            отличаются варианты, какие цены или условия уже определены.
          </li>
          <li>
            <strong>Материалы:</strong> логотип, фотографии, фирменные цвета и
            тексты, если они есть.
          </li>
          <li>
            <strong>Контакты и примеры:</strong> куда направлять обращения и
            какие сайты вам нравятся — с пояснением, что именно в них удобно.
          </li>
        </ul>
        <div className="public-article-callout">
          <strong>Если домен уже есть</strong>
          <p>
            Достаточно сообщить его адрес. Не отправляйте пароли в заявке или
            обычном сообщении: если доступ понадобится, способ передачи можно
            обсудить отдельно и безопасно.
          </p>
        </div>
      </>
    ),
  },
]

export const PublicReviewsSection = () => {
  const reviewsQuery = useQuery({
    queryKey: ["public-reviews"],
    queryFn: getPublicReviews,
    staleTime: 60_000,
    retry: 1,
  })
  const reviews = reviewsQuery.data?.items ?? []

  return (
    <section
      className="public-section public-reviews-section"
      id="reviews"
      aria-labelledby="reviews-title"
    >
      <div className="public-section-inner">
        <div className="public-section-intro public-editorial-intro">
          <p className="public-eyebrow">ОТКРЫТО И ЧЕСТНО</p>
          <h2 id="reviews-title">Отзывы клиентов</h2>
          <p>
            Здесь публикуются только настоящие отзывы — после проверки и с
            разрешения их авторов.
          </p>
          <PublicReviewForm />
        </div>

        {reviewsQuery.isPending && (
          <p className="text-sm text-muted-foreground" role="status">
            Загружаем отзывы…
          </p>
        )}
        {reviewsQuery.isError && (
          <p className="text-sm text-muted-foreground" role="alert">
            Не удалось загрузить отзывы. Попробуйте обновить страницу позже.
          </p>
        )}
        {!reviewsQuery.isPending &&
          !reviewsQuery.isError &&
          reviews.length === 0 && (
            <article className="public-review-empty">
              <span className="public-review-icon" aria-hidden="true">
                <Quote />
              </span>
              <div>
                <p className="public-review-status">Без выдуманных цитат</p>
                <h3>Пока нет отзывов, разрешённых к публикации</h3>
                <p>
                  Отправленные отзывы остаются закрытыми, пока владелец не
                  проверит их. Сейчас раздел оставлен пустым — реальные слова
                  важнее придуманных историй.
                </p>
              </div>
            </article>
          )}
        {reviews.length > 0 && (
          <div className="grid gap-4 md:grid-cols-2">
            {reviews.map((review) => (
              <article
                className="public-review-empty items-start"
                key={review.id}
              >
                <span className="public-review-icon" aria-hidden="true">
                  <Quote />
                </span>
                <div>
                  <p className="public-review-status">Отзыв клиента</p>
                  <p className="leading-relaxed whitespace-pre-wrap">
                    {review.reviewText}
                  </p>
                  <p className="mt-4 font-semibold">{review.displayName}</p>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  )
}

export const PublicArticlesSection = () => (
  <section
    className="public-section public-articles-section"
    id="articles"
    aria-labelledby="articles-title"
  >
    <div className="public-section-inner">
      <div className="public-section-intro public-editorial-intro">
        <p className="public-eyebrow">ПОЛЕЗНО ПЕРЕД СТАРТОМ</p>
        <h2 id="articles-title">Две короткие подсказки о сайте</h2>
        <p>
          Выберите формат и соберите исходные материалы без лишней подготовки.
        </p>
      </div>
      <div className="public-articles-grid">
        {articles.map((article, index) => (
          <details className="public-article" key={article.title}>
            <summary>
              <span className="public-article-icon" aria-hidden="true">
                <BookOpen />
              </span>
              <span className="public-article-heading">
                <span className="public-article-label">
                  0{index + 1} · {article.label}
                </span>
                <strong>{article.title}</strong>
                <span className="public-article-summary">
                  {article.summary}
                </span>
              </span>
              <span className="public-article-toggle" aria-hidden="true">
                <span className="public-article-open">Читать</span>
                <span className="public-article-close">Свернуть</span>
              </span>
            </summary>
            <div className="public-article-content">{article.content}</div>
          </details>
        ))}
      </div>
    </div>
  </section>
)
