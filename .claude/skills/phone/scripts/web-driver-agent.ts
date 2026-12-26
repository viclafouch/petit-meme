import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { z } from 'zod'
import { findDevice, findTunnelAddress, run } from './iphone-device.ts'

const { WDA_BUNDLE_ID = 'io.petitmeme.WebDriverAgentRunner' } = process.env

export const STATE_DIR = join(homedir(), '.cache/phone-skill')
const WDA_SOURCE = join(STATE_DIR, 'appium-ios')
const WDA_PROJECT = join(
  WDA_SOURCE,
  'packages/webdriveragent/WebDriverAgent.xcodeproj'
)
const WDA_BUILD = join(STATE_DIR, 'wda-build')
const WDA_PORT = 8100

const WDA_ANSWER_SCHEMA = z.object({ value: z.unknown() })
const WDA_STATUS_SCHEMA = z.object({ sessionId: z.string().nullish() })
const WDA_SESSION_SCHEMA = z.object({ sessionId: z.string() })

export const wdaUrl = (port = WDA_PORT) => {
  return `http://[${findTunnelAddress()}]:${port}`
}

export const wda = async (path: string, body?: Record<string, unknown>) => {
  const init =
    body === undefined
      ? {}
      : {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body)
        }
  const response = await fetch(`${wdaUrl()}${path}`, init)

  return WDA_ANSWER_SCHEMA.parse(await response.json()).value
}

export const findSession = async () => {
  const response = await fetch(`${wdaUrl()}/status`)
  const status = WDA_STATUS_SCHEMA.parse(await response.json())

  if (status.sessionId) {
    return status.sessionId
  }

  const created = await wda('/session', { capabilities: { alwaysMatch: {} } })

  return WDA_SESSION_SCHEMA.parse(created).sessionId
}

export const touch = async (actions: Record<string, string | number>[]) => {
  const session = await findSession()
  await wda(`/session/${session}/actions`, {
    actions: [
      {
        type: 'pointer',
        id: 'finger',
        parameters: { pointerType: 'touch' },
        actions
      }
    ]
  })
}

const findTeam = () => {
  const certificate = run('security', [
    'find-certificate',
    '-c',
    'Apple Development',
    '-p'
  ])
  const subject = execFileSync('openssl', ['x509', '-noout', '-subject'], {
    input: certificate,
    encoding: 'utf8'
  })
  const team = /OU\s*=\s*(?<team>[A-Z0-9]{10})/u.exec(subject)?.groups?.team

  if (team === undefined) {
    throw new Error(
      'No Apple Development certificate: sign in to Xcode › Settings › Accounts'
    )
  }

  return team
}

export const findXctestrun = () => {
  const products = join(WDA_BUILD, 'Build/Products')

  if (!existsSync(products)) {
    return null
  }

  const file = readdirSync(products).find((name) => {
    return name.endsWith('.xctestrun')
  })

  return file === undefined ? null : join(products, file)
}

export const buildWda = () => {
  if (!existsSync(WDA_PROJECT)) {
    mkdirSync(STATE_DIR, { recursive: true })
    run('git', [
      'clone',
      '--depth',
      '1',
      '--filter=blob:none',
      '--sparse',
      'https://github.com/appium/appium-ios.git',
      WDA_SOURCE
    ])
    run('git', [
      '-C',
      WDA_SOURCE,
      'sparse-checkout',
      'set',
      'packages/webdriveragent'
    ])
  }

  run('xcodebuild', [
    'build-for-testing',
    '-project',
    WDA_PROJECT,
    '-scheme',
    'WebDriverAgentRunner',
    '-destination',
    `id=${findDevice().udid}`,
    '-derivedDataPath',
    WDA_BUILD,
    '-allowProvisioningUpdates',
    `DEVELOPMENT_TEAM=${findTeam()}`,
    'CODE_SIGN_STYLE=Automatic',
    `PRODUCT_BUNDLE_IDENTIFIER=${WDA_BUNDLE_ID}`
  ])

  const xctestrun = findXctestrun()

  if (xctestrun === null) {
    throw new Error('The WebDriverAgent build left no .xctestrun file')
  }

  return xctestrun
}
