import assert from "node:assert/strict"
import test from "node:test"

import {
  formatRubleAmount,
  getEffectiveServicePriceKopecks,
  isServicePromotionActive,
} from "../src/lib/servicePricing.ts"

const promo = {
  priceKopecks: "5500000",
  promotionPriceKopecks: "4950000",
  promotionEndsOn: "2027-01-31",
}

test("promotion stays active through the final Moscow calendar day", () => {
  assert.equal(
    isServicePromotionActive(promo, new Date("2027-01-31T20:59:59.999Z")),
    true
  )
  assert.equal(
    isServicePromotionActive(promo, new Date("2027-01-31T21:00:00.000Z")),
    false
  )
})

test("effective service price falls back to the regular price after expiry", () => {
  assert.equal(
    getEffectiveServicePriceKopecks(
      promo,
      new Date("2027-01-31T21:00:00.000Z")
    ),
    "5500000"
  )
  assert.equal(
    getEffectiveServicePriceKopecks(promo, new Date("2027-01-31T20:00:00Z")),
    "4950000"
  )
})

test("formats whole-ruble and fractional kopeck amounts", () => {
  assert.equal(
    formatRubleAmount("3600000"),
    `${new Intl.NumberFormat("ru-RU").format(36000)} ₽`
  )
  assert.equal(formatRubleAmount("12345"), "123,45 ₽")
})
