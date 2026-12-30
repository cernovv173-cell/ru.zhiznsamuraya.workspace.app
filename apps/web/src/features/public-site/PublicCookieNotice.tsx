import { Cookie } from "lucide-react"
import { useState } from "react"

import { Button } from "@/components/ui/button"

const COOKIE_NOTICE_STORAGE_KEY = "public_cookie_notice_dismissed_v2"

const hasDismissedNotice = () => {
  try {
    return window.localStorage.getItem(COOKIE_NOTICE_STORAGE_KEY) === "true"
  } catch {
    return false
  }
}

export const PublicCookieNotice = () => {
  const [isVisible, setIsVisible] = useState(() =>
    typeof window === "undefined" ? false : !hasDismissedNotice()
  )

  const dismissNotice = () => {
    try {
      window.localStorage.setItem(COOKIE_NOTICE_STORAGE_KEY, "true")
    } catch {
      // Keep the notice usable even when browser storage is unavailable.
    }
    setIsVisible(false)
  }

  if (!isVisible) return null

  return (
    <section
      className="public-cookie-notice"
      aria-labelledby="public-cookie-title"
      role="region"
    >
      <div className="public-cookie-notice-card">
        <span className="public-cookie-icon" aria-hidden="true">
          <Cookie />
        </span>
        <div className="public-cookie-copy">
          <p className="public-cookie-eyebrow">ВАШИ ДАННЫЕ — ПОД КОНТРОЛЕМ</p>
          <h2 id="public-cookie-title">О cookie-файлах</h2>
          <p>
            Только технические cookie для входа администратора и работы меню.
            Настройки браузера хранятся отдельно, не в cookie. Аналитика и
            реклама не используются.
          </p>
        </div>
        <div className="public-cookie-actions">
          <a className="public-cookie-link" href="/privacy#cookies">
            Подробнее
          </a>
          <Button
            className="public-cookie-dismiss h-10 rounded-xl px-5"
            onClick={dismissNotice}
          >
            Понятно
          </Button>
        </div>
      </div>
    </section>
  )
}
