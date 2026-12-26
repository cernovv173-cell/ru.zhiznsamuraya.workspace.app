import { useSyncExternalStore } from "react"

const mobileQuery = "(width < 768px)"

const subscribe = (notify: () => void) => {
  const media = window.matchMedia(mobileQuery)
  media.addEventListener("change", notify)
  return () => media.removeEventListener("change", notify)
}

export const useIsMobile = () =>
  useSyncExternalStore(
    subscribe,
    () => window.matchMedia(mobileQuery).matches,
    () => false
  )
