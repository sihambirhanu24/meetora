import type { Transition, Variants } from 'framer-motion'

/**
 * Calm Precision motion tokens.
 * Animates only GPU-composited `transform` and `opacity` properties.
 * Global reduced-motion compliance is enforced via <MotionConfig reducedMotion="user">.
 */
export const MOTION_EASE = [0.16, 1, 0.3, 1] as const
export const MOTION_EASE_OUT = [0.0, 0.0, 0.2, 1] as const

export const MOTION_DURATION = {
  micro: 0.15,
  fast: 0.18,
  normal: 0.22,
  slow: 0.28,
} as const

export const TRANSITION_MICRO: Transition = {
  duration: MOTION_DURATION.micro,
  ease: MOTION_EASE,
}

export const TRANSITION_PAGE: Transition = {
  duration: MOTION_DURATION.fast,
  ease: MOTION_EASE_OUT,
}

export const TRANSITION_MODAL: Transition = {
  duration: MOTION_DURATION.normal,
  ease: MOTION_EASE,
}

export const TRANSITION_SPRING: Transition = {
  type: 'spring',
  stiffness: 420,
  damping: 34,
  mass: 0.8,
}

export const pageTransitionVariants: Variants = {
  initial: { opacity: 0, y: 6 },
  animate: { opacity: 1, y: 0, transition: TRANSITION_PAGE },
  exit: { opacity: 0, y: -4, transition: { duration: MOTION_DURATION.micro, ease: MOTION_EASE_OUT } },
}

export const fadeUpVariants: Variants = {
  hidden: { opacity: 0, y: 8 },
  visible: { opacity: 1, y: 0, transition: TRANSITION_MODAL },
}

export const staggerContainerVariants: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.045,
      delayChildren: 0.02,
    },
  },
}

export const modalOverlayVariants: Variants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { duration: MOTION_DURATION.fast, ease: MOTION_EASE_OUT } },
  exit: { opacity: 0, transition: { duration: MOTION_DURATION.micro, ease: MOTION_EASE_OUT } },
}

export const modalContentVariants: Variants = {
  hidden: { opacity: 0, scale: 0.96, y: 8 },
  visible: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: TRANSITION_MODAL,
  },
  exit: {
    opacity: 0,
    scale: 0.97,
    y: 4,
    transition: { duration: MOTION_DURATION.micro, ease: MOTION_EASE_OUT },
  },
}

export const drawerSlideVariants: Variants = {
  hidden: { x: '-100%', opacity: 0.85 },
  visible: {
    x: 0,
    opacity: 1,
    transition: { duration: MOTION_DURATION.normal, ease: MOTION_EASE },
  },
  exit: {
    x: '-100%',
    opacity: 0.85,
    transition: { duration: MOTION_DURATION.fast, ease: MOTION_EASE_OUT },
  },
}

export const dropdownVariants: Variants = {
  hidden: { opacity: 0, scale: 0.97, y: -4 },
  visible: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: TRANSITION_MICRO,
  },
  exit: {
    opacity: 0,
    scale: 0.97,
    y: -2,
    transition: { duration: 0.12, ease: MOTION_EASE_OUT },
  },
}
