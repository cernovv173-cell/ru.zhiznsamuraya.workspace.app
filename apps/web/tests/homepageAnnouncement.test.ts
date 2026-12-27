import assert from "node:assert/strict"
import test from "node:test"

import {
  formatMoscowDateTimeInput,
  formatMoscowDateTimeLabel,
  getCountdownParts,
} from "../src/features/homepage-announcement/homepage-announcement.utils.ts"

test("homepage announcement datetime inputs and labels use Moscow time", () => {
  const targetAt = "2026-12-28T09:30:00.000Z"
  assert.equal(formatMoscowDateTimeInput(targetAt), "2026-12-28T12:30")
  assert.match(
    formatMoscowDateTimeLabel(targetAt),
    /28 декабря 2026 г\. в 12:30 МСК/u
  )
  assert.equal(formatMoscowDateTimeInput(null), "")
})

test("countdown breaks remaining time into days, hours, minutes and seconds", () => {
  const now = Date.parse("2026-12-28T09:30:00.000Z")
  assert.deepEqual(getCountdownParts("2026-12-29T11:32:04.000Z", now), {
    days: 1,
    hours: 2,
    minutes: 2,
    seconds: 4,
  })
  assert.deepEqual(getCountdownParts("2026-12-28T09:30:00.000Z", now), {
    days: 0,
    hours: 0,
    minutes: 0,
    seconds: 0,
  })
  assert.deepEqual(getCountdownParts("2026-12-28T09:30:00.001Z", now), {
    days: 0,
    hours: 0,
    minutes: 0,
    seconds: 1,
  })
})
