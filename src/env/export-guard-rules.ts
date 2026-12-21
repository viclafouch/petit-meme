import { z } from 'zod'

const EXPORT_GUARD_RULES_SCHEMA = z.object({
  windows: z
    .array(
      z.object({
        minutes: z.number().positive(),
        exports: z.number().int().positive()
      })
    )
    .nonempty(),
  spread: z.number().nonnegative(),
  blockMinutes: z.array(z.number().positive()).nonempty(),
  alertPerDay: z.number().int().positive()
})

export type ExportGuardRules = z.infer<typeof EXPORT_GUARD_RULES_SCHEMA>

export const exportGuardRulesEnvSchema = z.string().transform((rules) => {
  return EXPORT_GUARD_RULES_SCHEMA.parse(JSON.parse(rules))
})
