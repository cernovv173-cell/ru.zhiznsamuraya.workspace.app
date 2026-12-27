import assert from "node:assert/strict"
import test from "node:test"

import { isBackToTopVisible } from "../src/features/public-site/public-site.behavior.ts"

test("back-to-top control appears once the page reaches 30% scroll", () => {
  const scrollHeight = 3_000
  const viewportHeight = 1_000
  const scrollableDistance = scrollHeight - viewportHeight

  assert.equal(
    isBackToTopVisible(
      scrollableDistance * 0.299,
      scrollHeight,
      viewportHeight
    ),
    false
  )
  assert.equal(
    isBackToTopVisible(scrollableDistance * 0.3, scrollHeight, viewportHeight),
    true
  )
})

test("back-to-top stays hidden when the page does not scroll", () => {
  assert.equal(isBackToTopVisible(0, 800, 800), false)
})
