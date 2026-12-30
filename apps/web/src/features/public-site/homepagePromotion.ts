import type { PublicServicePrice } from "./public-service-prices.api"
import { isServicePromotionActive } from "../../lib/servicePricing.ts"

export const HOMEPAGE_PROMOTION_ENDS_ON = "2027-01-31"
export const HOMEPAGE_PROMOTION_PERCENT = 20

export const homepagePromotionOffers = [
  {
    serviceTitle: "Сайт компании на шаблоне · до 5 страниц",
    displayTitle: "Сайт компании на шаблоне",
  },
  {
    serviceTitle: "Сайт компании без шаблона · до 5 страниц",
    displayTitle: "Сайт компании без шаблона",
  },
  {
    serviceTitle: "Лендинг без шаблона · до 8 блоков",
    displayTitle: "Лендинг без шаблона",
  },
] as const

const promotionWindow = {
  priceKopecks: "0",
  promotionPriceKopecks: "0",
  promotionEndsOn: HOMEPAGE_PROMOTION_ENDS_ON,
}

export const isHomepagePromotionActive = (now = new Date()) =>
  isServicePromotionActive(promotionWindow, now)

const getDiscountedPriceKopecks = (priceKopecks: string) =>
  (
    (BigInt(priceKopecks) * BigInt(100 - HOMEPAGE_PROMOTION_PERCENT)) /
    100n
  ).toString()

export const applyHomepagePromotion = (
  items: PublicServicePrice[],
  now = new Date()
) => {
  const active = isHomepagePromotionActive(now)

  return items.map((item) => {
    if (
      !homepagePromotionOffers.some(
        (offer) => offer.serviceTitle === item.title
      )
    ) {
      return item
    }

    if (!active) {
      return { ...item, promotionPriceKopecks: null, promotionEndsOn: null }
    }

    return {
      ...item,
      promotionPriceKopecks: getDiscountedPriceKopecks(item.priceKopecks),
      promotionEndsOn: HOMEPAGE_PROMOTION_ENDS_ON,
    }
  })
}
