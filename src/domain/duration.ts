import { z } from 'zod'
/** A duration that must be greater than zero (e.g. a phase's configured length). */
export const PositiveDurationSchema = z.instanceof(Temporal.Duration).refine(
  duration => duration.sign > 0,
  { message: 'duration must be positive' },
)

/**
 * A positive duration restricted to fixed units (no years, months, or weeks),
 * safe to total without a calendar reference date (e.g. phase countdowns).
 */
export const FixedPositiveDurationSchema = PositiveDurationSchema.refine(
  duration => duration.years === 0 && duration.months === 0 && duration.weeks === 0,
  {
    error: 'Phase duration cannot use years, months, or weeks; use fixed units instead (for example, "PT25M", "PT1H", or "P7D").',
  },
)

/** A duration that may be zero (e.g. time remaining right as a phase completes). */
export const NonNegativeDurationSchema = z.instanceof(Temporal.Duration).refine(
  duration => duration.sign >= 0,
  { message: 'duration must not be negative' },
)
