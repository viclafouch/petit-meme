import type {
  DiscordProfile,
  TwitterProfile
} from 'better-auth/social-providers'
import { http, HttpResponse } from 'msw/http'

const UNAUTHORIZED = 401

type DiscordAccount = Pick<DiscordProfile, 'id' | 'verified'> & {
  global_name: string
  email: string
}

const toDiscordProfile = (account: DiscordAccount) => {
  return {
    ...account,
    username: 'e2e_discord',
    discriminator: '0',
    avatar: 'e2e',
    mfa_enabled: false,
    banner: null,
    accent_color: null,
    locale: 'fr',
    flags: 0,
    premium_type: 0,
    public_flags: 0,
    avatar_decoration: null,
    banner_color: null
  } satisfies Omit<DiscordProfile, 'display_name' | 'image_url'>
}

export const DISCORD_ACCOUNTS = {
  verified: toDiscordProfile({
    id: '80351110224678912',
    global_name: 'E2E Discord',
    email: 'e2e-discord@e2e.petitmeme.invalid',
    verified: true
  }),
  unverified: toDiscordProfile({
    id: '80351110224678913',
    global_name: 'E2E Discord Unverified',
    email: 'e2e-discord-unverified@e2e.petitmeme.invalid',
    verified: false
  })
}

export const X_ACCOUNT = {
  id: '4242',
  name: 'E2E X',
  username: 'e2e_x',
  profile_image_url: 'https://pbs.twimg.com/profile_images/e2e/avatar.png',
  confirmed_email: 'e2e-x@e2e.petitmeme.invalid'
} satisfies TwitterProfile['data'] & { confirmed_email: string }

const DISCORD_ACCOUNT_BY_AUTHORIZATION = new Map<string, DiscordAccount>(
  Object.values(DISCORD_ACCOUNTS).map((account) => {
    return [`Bearer ${account.id}`, account]
  })
)

const answerUnauthorized = () => {
  return HttpResponse.json(
    { message: 'The access token names no e2e account' },
    { status: UNAUTHORIZED }
  )
}

type AnswerAccountIdAsTokenParams = {
  request: Request
}

const answerAccountIdAsToken = async ({
  request
}: AnswerAccountIdAsTokenParams) => {
  const form = new URLSearchParams(await request.text())

  return HttpResponse.json({
    access_token: form.get('code'),
    token_type: 'bearer',
    expires_in: 7200
  })
}

export const SOCIAL_PROVIDER_HANDLERS = [
  http.post('https://discord.com/api/oauth2/token', answerAccountIdAsToken),
  http.get('https://discord.com/api/users/@me', ({ request }) => {
    const account = DISCORD_ACCOUNT_BY_AUTHORIZATION.get(
      request.headers.get('Authorization') ?? ''
    )

    return account ? HttpResponse.json(account) : answerUnauthorized()
  }),
  http.post('https://api.x.com/2/oauth2/token', answerAccountIdAsToken),
  http.get('https://api.x.com/2/users/me', ({ request }) => {
    if (request.headers.get('Authorization') !== `Bearer ${X_ACCOUNT.id}`) {
      return answerUnauthorized()
    }

    const { id, name, username, ...fields } = X_ACCOUNT
    const askedFields = new URL(request.url).searchParams.get('user.fields')
    const askedEntries = Object.entries(fields).filter(([field]) => {
      return askedFields?.split(',').includes(field)
    })

    return HttpResponse.json({
      data: { id, name, username, ...Object.fromEntries(askedEntries) }
    })
  })
]
