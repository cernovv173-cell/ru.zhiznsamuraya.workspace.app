import { useEffect, useRef, useState } from "react"

import { formatMoney } from "@/features/workspace/workspace.api"

type NumberFormatter = (value: number) => string

type AnimatedNumberProps = {
  value: number
  formatter?: NumberFormatter
  prefix?: string
  suffix?: string
  ariaLabel?: string
  finalDisplay?: string
  className?: string
  duration?: number
}

const integerFormatter = new Intl.NumberFormat("ru-RU", {
  maximumFractionDigits: 0,
})

const formatCount: NumberFormatter = (value) =>
  integerFormatter.format(Math.round(value))

const formatKopecks: NumberFormatter = (value) =>
  formatMoney(BigInt(Math.round(value)))

const formatDuration: NumberFormatter = (value) => {
  const minutes = Math.max(0, Math.round(value))
  const hours = Math.floor(minutes / 60)
  const remainder = minutes % 60
  if (hours === 0) return `${remainder} мин`
  if (remainder === 0) return `${hours} ч`
  return `${hours} ч ${remainder} мин`
}

const formatBytes: NumberFormatter = (value) => {
  const bytes = Math.max(0, Math.round(value))
  if (bytes < 1024) return `${bytes} Б`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} КБ`
  return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`
}

const useAnimatedValue = (value: number, duration: number) => {
  const target = Number.isFinite(value) ? value : 0
  const [animatedValue, setAnimatedValue] = useState(0)
  const currentValue = useRef(0)

  useEffect(() => {
    const startValue = currentValue.current
    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches

    if (reduceMotion || duration <= 0 || startValue === target) {
      currentValue.current = target
      setAnimatedValue(target)
      return
    }

    let frame = 0
    let startTime: number | null = null
    let lastPaintTime = 0

    const tick = (now: number) => {
      startTime ??= now
      const progress = Math.min((now - startTime) / duration, 1)
      const easedProgress = 1 - Math.pow(1 - progress, 3)
      const nextValue = startValue + (target - startValue) * easedProgress
      currentValue.current = nextValue

      if (now - lastPaintTime >= 32 || progress === 1) {
        setAnimatedValue(progress === 1 ? target : nextValue)
        lastPaintTime = now
      }

      if (progress < 1) frame = window.requestAnimationFrame(tick)
    }

    frame = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(frame)
  }, [duration, target])

  return animatedValue
}

export const AnimatedNumber = ({
  value,
  formatter = formatCount,
  prefix = "",
  suffix = "",
  ariaLabel,
  finalDisplay,
  className,
  duration = 1000,
}: AnimatedNumberProps) => {
  const animatedValue = useAnimatedValue(value, duration)
  const finalValue = `${prefix}${finalDisplay ?? formatter(value)}${suffix}`
  const displayValue =
    animatedValue === value && finalDisplay !== undefined
      ? finalDisplay
      : formatter(animatedValue)

  return (
    <span className={className} aria-live="off">
      <span aria-hidden="true">
        {prefix}
        {displayValue}
        {suffix}
      </span>
      <span className="sr-only">{ariaLabel ?? finalValue}</span>
    </span>
  )
}

export const AnimatedMoney = ({
  amount,
  prefix = "",
  className,
}: {
  amount: string | bigint
  prefix?: string
  className?: string
}) => (
  <AnimatedNumber
    value={Number(amount)}
    formatter={formatKopecks}
    prefix={prefix}
    finalDisplay={formatMoney(amount)}
    ariaLabel={`${prefix}${formatMoney(amount)}`}
    className={className}
  />
)

export const AnimatedDuration = ({
  minutes,
  className,
}: {
  minutes: number
  className?: string
}) => (
  <AnimatedNumber
    value={minutes}
    formatter={formatDuration}
    className={className}
  />
)

export const AnimatedFileSize = ({ bytes }: { bytes: string | number }) => (
  <AnimatedNumber value={Number(bytes)} formatter={formatBytes} />
)

export const AnimatedProgress = ({
  value,
  label,
  className,
  indicatorClassName,
}: {
  value: number
  label: string
  className: string
  indicatorClassName: string
}) => {
  const animatedValue = useAnimatedValue(value, 1000)
  const finalValue = Number.isFinite(value)
    ? Math.min(100, Math.max(0, Math.round(value)))
    : 0

  return (
    <div
      className={className}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={finalValue}
      aria-valuetext={`${finalValue}%`}
    >
      <span
        className={indicatorClassName}
        style={{ width: `${Math.min(100, Math.max(0, animatedValue))}%` }}
      />
    </div>
  )
}
