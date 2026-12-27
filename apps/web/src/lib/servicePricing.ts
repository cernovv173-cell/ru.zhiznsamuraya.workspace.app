export type ServicePriceWithPromotion = {
  priceKopecks: string
  promotionPriceKopecks: string | null
  promotionEndsOn: string | null
}

const moscowDateKey = (date: Date) => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Moscow",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date)
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value ?? ""
  return `${part("year")}-${part("month")}-${part("day")}`
}

export const isServicePromotionActive = (
  item: ServicePriceWithPromotion,
  now = new Date()
) =>
  item.promotionPriceKopecks !== null &&
  item.promotionEndsOn !== null &&
  item.promotionEndsOn >= moscowDateKey(now)

export const getEffectiveServicePriceKopecks = (
  item: ServicePriceWithPromotion,
  now = new Date()
) => {
  if (
    !isServicePromotionActive(item, now) ||
    item.promotionPriceKopecks === null
  ) {
    return item.priceKopecks
  }
  return item.promotionPriceKopecks
}

export const formatPromotionEndDate = (date: string) =>
  new Intl.DateTimeFormat("ru-RU", {
    dateStyle: "long",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00.000Z`))
