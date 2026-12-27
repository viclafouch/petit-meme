import type { Contract } from './generated/contract'

type ContractEnums =
  Contract['storage']['namespaces']['public']['entries']['valueSet']

type MembersOf<EnumName extends keyof ContractEnums> = {
  readonly [Member in ContractEnums[EnumName]['values'][number]]: Member
}

export const UserLocale = {
  fr: 'fr',
  en: 'en'
} as const satisfies MembersOf<'UserLocale'>

export type UserLocale = keyof typeof UserLocale

export const CategoryFamily = {
  MOOD: 'MOOD',
  REPLY: 'REPLY',
  THEME: 'THEME',
  SOURCE: 'SOURCE'
} as const satisfies MembersOf<'CategoryFamily'>

export type CategoryFamily = keyof typeof CategoryFamily

export const MemeStatus = {
  PENDING: 'PENDING',
  PUBLISHED: 'PUBLISHED',
  REJECTED: 'REJECTED',
  ARCHIVED: 'ARCHIVED'
} as const satisfies MembersOf<'MemeStatus'>

export type MemeStatus = keyof typeof MemeStatus

export const MemeFillStatus = {
  NONE: 'NONE',
  WAITING: 'WAITING',
  RUNNING: 'RUNNING',
  FILLED: 'FILLED',
  FAILED: 'FAILED'
} as const satisfies MembersOf<'MemeFillStatus'>

export type MemeFillStatus = keyof typeof MemeFillStatus

export const MemeContentLocale = {
  FR: 'FR',
  EN: 'EN',
  UNIVERSAL: 'UNIVERSAL'
} as const satisfies MembersOf<'MemeContentLocale'>

export type MemeContentLocale = keyof typeof MemeContentLocale

export const MemeProposalUrlType = {
  TWEET: 'TWEET',
  YOUTUBE: 'YOUTUBE'
} as const satisfies MembersOf<'MemeProposalUrlType'>

export type MemeProposalUrlType = keyof typeof MemeProposalUrlType

export const MemeProposalStatus = {
  PENDING: 'PENDING',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED'
} as const satisfies MembersOf<'MemeProposalStatus'>

export type MemeProposalStatus = keyof typeof MemeProposalStatus

export const ActivityEventType = {
  VIEW: 'VIEW',
  DOWNLOAD: 'DOWNLOAD',
  SHARE: 'SHARE',
  GENERATION: 'GENERATION',
  AI_SEARCH: 'AI_SEARCH',
  BOOKMARK_ADDED: 'BOOKMARK_ADDED',
  SIGNUP: 'SIGNUP',
  SUBSCRIPTION: 'SUBSCRIPTION',
  EXPORT_BLOCKED: 'EXPORT_BLOCKED'
} as const satisfies MembersOf<'ActivityEventType'>

export type ActivityEventType = keyof typeof ActivityEventType

export type MemeExportFormat = keyof MembersOf<'MemeExportFormat'>
