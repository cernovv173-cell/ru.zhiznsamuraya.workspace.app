import { useEffect, useState } from "react"
import type { ClipboardEvent } from "react"
import { ArrowUp } from "lucide-react"

import { Button } from "@/components/ui/button"
import { isBackToTopVisible } from "@/features/public-site/public-site.behavior"

export const preventPublicTextCopy = (event: ClipboardEvent<HTMLElement>) => {
  const target = event.target
  const isEditableTarget =
    target instanceof HTMLElement &&
    target.closest(
      'input, textarea, select, [contenteditable="true"], [data-allow-copy]'
    )

  if (!isEditableTarget) event.preventDefault()
}

export const PublicBackToTop = () => {
  const [isVisible, setIsVisible] = useState(false)

  useEffect(() => {
    const updateVisibility = () => {
      const scrollHeight = Math.max(
        document.documentElement.scrollHeight,
        document.body.scrollHeight
      )

      setIsVisible(
        isBackToTopVisible(window.scrollY, scrollHeight, window.innerHeight)
      )
    }

    updateVisibility()
    window.addEventListener("scroll", updateVisibility, { passive: true })
    window.addEventListener("resize", updateVisibility)

    const resizeObserver = new ResizeObserver(updateVisibility)
    resizeObserver.observe(document.body)

    return () => {
      window.removeEventListener("scroll", updateVisibility)
      window.removeEventListener("resize", updateVisibility)
      resizeObserver.disconnect()
    }
  }, [])

  const scrollToTop = () => {
    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches

    window.scrollTo({
      top: 0,
      behavior: prefersReducedMotion ? "auto" : "smooth",
    })
  }

  return (
    <Button
      aria-hidden={!isVisible}
      aria-label="Вернуться в начало сайта"
      className="public-back-to-top"
      data-visible={isVisible}
      onClick={scrollToTop}
      size="icon-lg"
      tabIndex={isVisible ? 0 : -1}
      title="Наверх"
      type="button"
      variant="outline"
    >
      <ArrowUp aria-hidden="true" />
    </Button>
  )
}
