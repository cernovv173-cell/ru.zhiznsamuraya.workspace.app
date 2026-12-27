import { Sparkles, Timer } from "lucide-react"
import { useEffect, useState } from "react"

import { ScrollReveal } from "@/features/public-site/ScrollReveal"
import type { PublicHomepageAnnouncement as Announcement } from "@/features/homepage-announcement/homepage-announcement.api"
import {
  formatMoscowDateTimeLabel,
  getCountdownParts,
} from "@/features/homepage-announcement/homepage-announcement.utils"
import { pluralizeRu } from "@/lib/russianPlural"

const countdownUnits = [
  { key: "days", forms: ["день", "дня", "дней"] },
  { key: "hours", forms: ["час", "часа", "часов"] },
  { key: "minutes", forms: ["минута", "минуты", "минут"] },
  { key: "seconds", forms: ["секунда", "секунды", "секунд"] },
] as const

export const PublicHomepageAnnouncement = ({
  announcement,
}: {
  announcement: Announcement | null
}) => {
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    if (!announcement || announcement.completed) return
    const intervalId = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(intervalId)
  }, [announcement])

  if (!announcement) return null

  const completed =
    announcement.completed || Date.parse(announcement.targetAt) <= now
  if (completed && announcement.hideAfterDeadline) return null

  const countdown = getCountdownParts(announcement.targetAt, now)
  const values = {
    days: countdown.days,
    hours: countdown.hours,
    minutes: countdown.minutes,
    seconds: countdown.seconds,
  }

  return (
    <ScrollReveal
      className="public-announcement-reveal"
      preset="bloom"
      delay={0.06}
    >
      <aside
        className="public-announcement"
        aria-label="Информационная вывеска"
      >
        <div className="public-announcement-copy">
          <p className="public-announcement-kicker">
            <Sparkles aria-hidden="true" />
            <span>ВАЖНОЕ ОБЪЯВЛЕНИЕ</span>
          </p>
          <p className="public-announcement-text">{announcement.text}</p>
          <p className="public-announcement-deadline">
            <Timer aria-hidden="true" />
            <span>
              Окончание: {formatMoscowDateTimeLabel(announcement.targetAt)}
            </span>
          </p>
        </div>
        <div className="public-announcement-countdown">
          {completed ? (
            <p className="public-announcement-complete" role="status">
              Срок завершён
            </p>
          ) : (
            <>
              <p className="public-announcement-countdown-label">
                До окончания осталось
              </p>
              <div
                className="public-announcement-units"
                role="timer"
                aria-live="off"
                aria-label={`Осталось ${pluralizeRu(countdown.days, ["день", "дня", "дней"])}, ${pluralizeRu(countdown.hours, ["час", "часа", "часов"])}, ${pluralizeRu(countdown.minutes, ["минута", "минуты", "минут"])}, ${pluralizeRu(countdown.seconds, ["секунда", "секунды", "секунд"])}`}
              >
                {countdownUnits.map(({ key, forms }) => {
                  const value = values[key]
                  return (
                    <span className="public-announcement-unit" key={key}>
                      <strong>{String(value).padStart(2, "0")}</strong>
                      <small>{pluralizeRu(value, forms)}</small>
                    </span>
                  )
                })}
              </div>
            </>
          )}
        </div>
      </aside>
    </ScrollReveal>
  )
}
