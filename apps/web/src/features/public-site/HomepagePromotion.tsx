import { ArrowRight, Gift, Sparkles } from "lucide-react"

import { Button } from "@/components/ui/button"
import type { PublicServicePrice } from "@/features/public-site/public-service-prices.api"
import { formatPromotionEndDate, formatRubleAmount } from "@/lib/servicePricing"
import {
  HOMEPAGE_PROMOTION_ENDS_ON,
  homepagePromotionOffers,
  isHomepagePromotionActive,
} from "@/features/public-site/homepagePromotion"

export const HomepagePromotion = ({
  items,
  isLoading,
  isError,
}: {
  items: PublicServicePrice[]
  isLoading: boolean
  isError: boolean
}) => {
  if (!isHomepagePromotionActive()) return null

  const pricedOffers = homepagePromotionOffers.flatMap((offer) => {
    const item = items.find((price) => price.title === offer.serviceTitle)
    return item ? [{ ...offer, item }] : []
  })

  return (
    <section
      className="homepage-promo"
      aria-labelledby="homepage-promo-title"
      aria-describedby="homepage-promo-description"
    >
      <div className="homepage-promo-inner">
        <div className="homepage-promo-copy">
          <p className="homepage-promo-kicker">
            <Sparkles aria-hidden="true" />
            Специальное предложение · 20%
          </p>
          <h2 id="homepage-promo-title">
            Новый год — новый сайт для вашего дела
          </h2>
          <p
            className="homepage-promo-description"
            id="homepage-promo-description"
          >
            Закажите сайт со скидкой 20% до{" "}
            {formatPromotionEndDate(HOMEPAGE_PROMOTION_ENDS_ON)}.
          </p>
          <ul className="homepage-promo-offers" aria-label="Цены по акции">
            {isLoading ? (
              <li className="homepage-promo-state" role="status">
                Загружаю актуальные цены…
              </li>
            ) : isError ? (
              <li className="homepage-promo-state" role="status">
                Цены временно не загрузились — состав и стоимость уточним до
                начала работы.
              </li>
            ) : pricedOffers.length > 0 ? (
              pricedOffers.map(({ displayTitle, item }) => (
                <li className="homepage-promo-offer" key={item.title}>
                  <span>{displayTitle}</span>
                  <span className="homepage-promo-price">
                    <del
                      aria-label={`Обычная цена: ${formatRubleAmount(item.priceKopecks)}`}
                    >
                      {formatRubleAmount(item.priceKopecks)}
                    </del>
                    {item.promotionPriceKopecks ? (
                      <ins
                        aria-label={`Цена со скидкой 20 процентов: ${formatRubleAmount(item.promotionPriceKopecks)}`}
                      >
                        {formatRubleAmount(item.promotionPriceKopecks)}
                      </ins>
                    ) : null}
                  </span>
                </li>
              ))
            ) : (
              <li className="homepage-promo-state">
                Состав и стоимость согласуем до начала работы.
              </li>
            )}
          </ul>
        </div>

        <div className="homepage-promo-aside">
          <div className="homepage-promo-gift">
            <span className="homepage-promo-gift-icon" aria-hidden="true">
              <Gift />
            </span>
            <div>
              <p className="homepage-promo-gift-label">В подарок</p>
              <p className="homepage-promo-gift-copy">
                Короткий разбор вашей задачи и рекомендации по структуре
                будущего сайта.
              </p>
            </div>
          </div>
          <p className="homepage-promo-note">
            Обсудить проект можно уже сейчас, работу начну после 2 января.
            Состав, стоимость и сроки согласуем до начала.
          </p>
          <Button
            asChild
            className="homepage-promo-cta h-12 w-full rounded-full px-6 text-base"
          >
            <a href="#formats">
              Выбрать формат со скидкой
              <ArrowRight data-icon="inline-end" />
            </a>
          </Button>
        </div>
      </div>
    </section>
  )
}
