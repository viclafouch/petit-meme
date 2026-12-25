import type { Scalars } from '@prisma/orm-postgres/components/runtime'
import type {
  Condition,
  CreateInput,
  ModelAccessor
} from '@prisma/orm-postgres/orm-client'
import type {
  PostgresClient,
  PostgresTransactionContext
} from '@prisma/orm-postgres/runtime'
import type { Contract, Models } from './generated/contract'

export type Transaction = PostgresTransactionContext<Contract>

export type DatabaseClient = PostgresClient<Contract>

type ModelName = keyof DatabaseClient['orm']['public']

export type FilterFields<Model extends ModelName> = ModelAccessor<
  Contract,
  Model,
  'public'
>

export type Filter<Model extends ModelName> = (
  fields: FilterFields<Model>
) => Condition<Contract>

export type NewRow<Model extends ModelName> = CreateInput<Contract, Model>

export type AiSearchLog = Scalars<Models.public_AiSearchLog>
export type Category = Scalars<Models.public_Category>
export type Meme = Scalars<Models.public_Meme>
export type MemeProposal = Scalars<Models.public_MemeProposal>
export type CategoryTranslation = Scalars<Models.public_CategoryTranslation>
export type MemeTranslation = Scalars<Models.public_MemeTranslation>
export type Subscription = Scalars<Models.public_Subscription>
export type User = Scalars<Models.public_User>
export type Video = Scalars<Models.public_Video>
