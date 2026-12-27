const BACK_TO_TOP_SCROLL_THRESHOLD = 0.3

export const isBackToTopVisible = (
  scrollTop: number,
  scrollHeight: number,
  viewportHeight: number
) => {
  const scrollableDistance = scrollHeight - viewportHeight

  return (
    scrollableDistance > 0 &&
    scrollTop / scrollableDistance >= BACK_TO_TOP_SCROLL_THRESHOLD
  )
}
