export type RussianPluralForms = readonly [
  one: string,
  few: string,
  many: string,
]

export const pluralizeRu = (
  count: number,
  [one, few, many]: RussianPluralForms
): string => {
  if (!Number.isInteger(count)) return many

  const absoluteCount = Math.abs(count)
  const lastTwoDigits = absoluteCount % 100
  const lastDigit = absoluteCount % 10

  if (lastTwoDigits >= 11 && lastTwoDigits <= 14) return many
  if (lastDigit === 1) return one
  if (lastDigit >= 2 && lastDigit <= 4) return few
  return many
}
