import { execFileSync } from 'node:child_process'
import { readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { z } from 'zod'

const MAX_OUTPUT_BYTES = 67_108_864

const DEVICES_SCHEMA = z.object({
  result: z.object({ devices: z.array(z.unknown()) })
})

const PAIRED_IPHONE_SCHEMA = z.object({
  identifier: z.string(),
  hardwareProperties: z.object({
    platform: z.literal('iOS'),
    udid: z.string()
  }),
  connectionProperties: z.object({ pairingState: z.literal('paired') })
})

export const run = (command: string, args: string[]) => {
  return execFileSync(command, args, {
    encoding: 'utf8',
    maxBuffer: MAX_OUTPUT_BYTES
  })
}

export const findDevice = () => {
  const output = join(tmpdir(), `devicectl-${process.pid}.json`)
  run('xcrun', ['devicectl', 'list', 'devices', '--json-output', output])
  const { result } = DEVICES_SCHEMA.parse(
    JSON.parse(readFileSync(output, 'utf8'))
  )
  rmSync(output)
  const iphones = result.devices.flatMap((device) => {
    const iphone = PAIRED_IPHONE_SCHEMA.safeParse(device)

    return iphone.success ? [iphone.data] : []
  })
  const [iphone] = iphones

  if (!iphone || iphones.length > 1) {
    throw new Error(
      `Expected one paired iPhone, found ${iphones.length}: plug it in with the cable and unlock it`
    )
  }

  return { identifier: iphone.identifier, udid: iphone.hardwareProperties.udid }
}

export const findTunnelAddress = () => {
  const details = run('xcrun', [
    'devicectl',
    'device',
    'info',
    'details',
    '--device',
    findDevice().identifier
  ])
  const address = /tunnelIPAddress: (?<address>\S+)/u.exec(details)?.groups
    ?.address

  if (address === undefined) {
    throw new Error(
      'No CoreDevice tunnel: plug the iPhone in with the cable and unlock it'
    )
  }

  return address
}
