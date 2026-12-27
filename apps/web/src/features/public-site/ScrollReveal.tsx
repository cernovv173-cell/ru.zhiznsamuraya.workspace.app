import type { ReactNode } from "react"
import type { Variants } from "motion/react"

import { BlurFade } from "@/components/ui/blur-fade"

export type ScrollRevealPreset =
  | "rise"
  | "drift-left"
  | "drift-right"
  | "bloom"
  | "tilt-left"
  | "tilt-right"
  | "step"

const revealVariants: Record<ScrollRevealPreset, Variants> = {
  rise: {
    hidden: { opacity: 0, y: 34, filter: "blur(7px)" },
    visible: { opacity: 1, y: 0, filter: "blur(0px)" },
  },
  "drift-left": {
    hidden: { opacity: 0, x: -42, rotate: -1.2, filter: "blur(6px)" },
    visible: { opacity: 1, x: 0, rotate: 0, filter: "blur(0px)" },
  },
  "drift-right": {
    hidden: { opacity: 0, x: 42, rotate: 1.2, filter: "blur(6px)" },
    visible: { opacity: 1, x: 0, rotate: 0, filter: "blur(0px)" },
  },
  bloom: {
    hidden: { opacity: 0, y: 20, scale: 0.92, filter: "blur(8px)" },
    visible: { opacity: 1, y: 0, scale: 1, filter: "blur(0px)" },
  },
  "tilt-left": {
    hidden: { opacity: 0, x: -24, y: 16, rotate: -2.4, scale: 0.97 },
    visible: { opacity: 1, x: 0, y: 0, rotate: 0, scale: 1 },
  },
  "tilt-right": {
    hidden: { opacity: 0, x: 24, y: 16, rotate: 2.4, scale: 0.97 },
    visible: { opacity: 1, x: 0, y: 0, rotate: 0, scale: 1 },
  },
  step: {
    hidden: { opacity: 0, y: 24, rotate: 1.5, scale: 0.96 },
    visible: { opacity: 1, y: 0, rotate: 0, scale: 1 },
  },
}

export const ScrollReveal = ({
  children,
  className,
  preset,
  delay = 0,
  duration = 0.72,
}: {
  children: ReactNode
  className?: string
  preset: ScrollRevealPreset
  delay?: number
  duration?: number
}) => (
  <BlurFade
    className={className}
    inView
    inViewMargin="-64px"
    duration={duration}
    delay={delay}
    variants={revealVariants[preset]}
  >
    {children}
  </BlurFade>
)
