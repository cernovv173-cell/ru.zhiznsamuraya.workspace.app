import assert from "node:assert/strict"
import test from "node:test"

import { pluralizeRu } from "../src/lib/russianPlural.ts"

const forms = ["клиент", "клиента", "клиентов"] as const

test("pluralizeRu selects the correct Russian noun form", () => {
  const cases: [number, string][] = [
    [0, "клиентов"],
    [1, "клиент"],
    [2, "клиента"],
    [4, "клиента"],
    [5, "клиентов"],
    [11, "клиентов"],
    [14, "клиентов"],
    [21, "клиент"],
    [22, "клиента"],
    [25, "клиентов"],
  ]

  for (const [count, expected] of cases) {
    assert.equal(pluralizeRu(count, forms), expected, `count=${count}`)
  }
})
