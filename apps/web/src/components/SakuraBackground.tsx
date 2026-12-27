import { useEffect, useRef } from "react"

type SakuraBackgroundProps = {
  tone?: "paper" | "ink"
  className?: string
}

const poster = "/media/samurai-sakura-background-poster.jpg"

export const SakuraBackground = ({
  tone = "paper",
  className = "",
}: SakuraBackgroundProps) => {
  const videoRef = useRef<HTMLVideoElement>(null)

  useEffect(() => {
    const video = videoRef.current
    if (!video) return

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)")
    const syncPlayback = () => {
      if (reducedMotion.matches || document.hidden) {
        video.pause()
        return
      }
      void video.play().catch(() => undefined)
    }

    syncPlayback()
    reducedMotion.addEventListener("change", syncPlayback)
    document.addEventListener("visibilitychange", syncPlayback)

    return () => {
      reducedMotion.removeEventListener("change", syncPlayback)
      document.removeEventListener("visibilitychange", syncPlayback)
      video.pause()
    }
  }, [])

  return (
    <div
      className={`sakura-background sakura-background--${tone} ${className}`}
      aria-hidden="true"
    >
      <video
        ref={videoRef}
        className="sakura-background__video"
        muted
        loop
        playsInline
        preload="metadata"
        poster={poster}
        tabIndex={-1}
      >
        <source src="/media/samurai-sakura-background.mp4" type="video/mp4" />
      </video>
      <div className="sakura-background__veil" />
    </div>
  )
}
