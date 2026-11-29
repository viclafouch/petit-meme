export const FIELD_FOCUS_INVALID_CLASS =
  'focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40'

export const FIELD_GROUP_INVALID_CLASS =
  'has-aria-invalid:border-destructive has-aria-invalid:ring-3 has-aria-invalid:ring-destructive/20 dark:has-aria-invalid:border-destructive/50 dark:has-aria-invalid:ring-destructive/40'

export const STATUS_TONE_CLASS = {
  success: 'border-success-foreground/10 bg-success text-success-foreground',
  warning: 'border-warning-foreground/10 bg-warning text-warning-foreground',
  info: 'border-info-foreground/10 bg-info text-info-foreground'
} as const
