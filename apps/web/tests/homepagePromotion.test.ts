import assert from "node:assert/strict"
import test from "node:test"

import { applyHomepagePromotion } from "../src/features/public-site/homepagePromotion.ts"

const prices = [
  {
    title: "Сайт компании на шаблоне · до 5 страниц",
    category: "Сайт компании",
    description: "До пяти страниц",
    priceKopecks: "4500000",
    promotionPriceKopecks: "4050000",
    promotionEndsOn: "2027-01-31",
    estimatedTime: "От 7 дней",
  },
  {
    title: "Сайт компании без шаблона · до 5 страниц",
    category: "Сайт компании",
    description: "Индивидуальная разработка",
    priceKopecks: "8500000",
    promotionPriceKopecks: "7650000",
    promotionEndsOn: "2027-01-31",
    estimatedTime: "От 14 дней",
  },
  {
    title: "Лендинг без шаблона · до 8 блоков",
    category: "Лендинг",
    description: "Индивидуальный лендинг",
    priceKopecks: "5500000",
    promotionPriceKopecks: "4950000",
    promotionEndsOn: "2027-01-31",
    estimatedTime: "От 7 дней",
  },
  {
    title: "Интернет-магазин",
    category: "Магазин",
    description: "Отдельная услуга",
    priceKopecks: "12000000",
    promotionPriceKopecks: null,
    promotionEndsOn: null,
    estimatedTime: "От 21 дня",
  },
]

test("applies the homepage's 20% prices without changing shared source records", () => {
  const displayPrices = applyHomepagePromotion(
    prices,
    new Date("2026-12-30T12:00:00.000Z")
  )

  assert.deepEqual(
    displayPrices.slice(0, 3).map((item) => item.promotionPriceKopecks),
    ["3600000", "6800000", "4400000"]
  )
  assert.deepEqual(
    displayPrices.slice(0, 3).map((item) => item.promotionEndsOn),
    ["2027-01-31", "2027-01-31", "2027-01-31"]
  )
  assert.equal(prices[0].promotionPriceKopecks, "4050000")
  assert.equal(displayPrices[3], prices[3])
})

test("removes the homepage's temporary discount after its end date", () => {
  const displayPrices = applyHomepagePromotion(
    prices,
    new Date("2027-01-31T21:00:00.000Z")
  )

  assert.equal(displayPrices[0].promotionPriceKopecks, null)
  assert.equal(displayPrices[0].promotionEndsOn, null)
  assert.equal(displayPrices[3], prices[3])
})
