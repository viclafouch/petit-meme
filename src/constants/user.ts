import type { Prisma } from '~/db/generated/prisma/client'

export const USER_EMAIL_RECIPIENT_SELECT = {
  email: true,
  name: true,
  locale: true
} as const satisfies Prisma.UserSelect

export const USER_PREVIEW_SELECT = {
  id: true,
  name: true,
  image: true
} as const satisfies Prisma.UserSelect

export const USER_CONTACT_SELECT = {
  ...USER_PREVIEW_SELECT,
  email: true
} as const satisfies Prisma.UserSelect
