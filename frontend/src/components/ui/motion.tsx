'use client'

import * as React from 'react'
import { motion, type HTMLMotionProps } from 'framer-motion'
import {
  fadeUpVariants,
  pageTransitionVariants,
  staggerContainerVariants,
  TRANSITION_MICRO,
} from '@/lib/motion'
import { cn } from '@/lib/utils/cn'

/**
 * Subtle page entrance wrapper (opacity + 6px vertical settle).
 * Automatically respects OS prefers-reduced-motion via <MotionConfig>.
 */
export function PageTransition({
  className,
  children,
  ...props
}: HTMLMotionProps<'div'>) {
  return (
    <motion.div
      initial="initial"
      animate="animate"
      exit="exit"
      variants={pageTransitionVariants}
      className={cn(className)}
      {...props}
    >
      {children}
    </motion.div>
  )
}

interface FadeInProps extends HTMLMotionProps<'div'> {
  delay?: number
}

export function FadeIn({
  delay = 0,
  className,
  children,
  ...props
}: FadeInProps) {
  return (
    <motion.div
      initial="hidden"
      animate="visible"
      variants={fadeUpVariants}
      transition={{ delay }}
      className={cn(className)}
      {...props}
    >
      {children}
    </motion.div>
  )
}

export function StaggerGroup({
  className,
  children,
  ...props
}: HTMLMotionProps<'div'>) {
  return (
    <motion.div
      initial="hidden"
      animate="visible"
      variants={staggerContainerVariants}
      className={cn(className)}
      {...props}
    >
      {children}
    </motion.div>
  )
}

export function StaggerItem({
  className,
  children,
  ...props
}: HTMLMotionProps<'div'>) {
  return (
    <motion.div
      variants={fadeUpVariants}
      className={cn(className)}
      {...props}
    >
      {children}
    </motion.div>
  )
}

/**
 * Purposeful hover elevation wrapper for interactive cards.
 */
export function HoverLift({
  className,
  children,
  ...props
}: HTMLMotionProps<'div'>) {
  return (
    <motion.div
      whileHover={{ y: -2 }}
      whileTap={{ scale: 0.992 }}
      transition={TRANSITION_MICRO}
      className={cn(className)}
      {...props}
    >
      {children}
    </motion.div>
  )
}
