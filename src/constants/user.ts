import type { User } from '~/db/types'

export const USER_EMAIL_RECIPIENT_FIELDS = [
  'email',
  'name',
  'locale'
] as const satisfies (keyof User)[]

export const USER_PREVIEW_FIELDS = [
  'id',
  'name',
  'image'
] as const satisfies (keyof User)[]

export const USER_CONTACT_FIELDS = [
  ...USER_PREVIEW_FIELDS,
  'email'
] as const satisfies (keyof User)[]
