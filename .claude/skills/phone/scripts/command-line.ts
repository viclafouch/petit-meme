import { execFileSync } from 'node:child_process'

type Command = (args: string[]) => void | Promise<void>

export const requireArgument = (value: string | undefined, name: string) => {
  if (value === undefined) {
    throw new Error(`Missing argument: <${name}>`)
  }

  return value
}

export const saveContactSheet = ([
  videoArgument,
  outArgument,
  fps = '4'
]: string[]) => {
  const video = requireArgument(videoArgument, 'video')
  const out = requireArgument(outArgument, 'png')

  execFileSync('ffmpeg', [
    '-loglevel',
    'error',
    '-y',
    '-i',
    video,
    '-vf',
    `fps=${fps},scale=180:-1,tile=10x2`,
    '-frames:v',
    '1',
    out
  ])
  console.log(`saved ${out}`)
}

export const runCommand = async (
  commands: Partial<Record<string, Command>>,
  usage: string
) => {
  const [name = '', ...args] = process.argv.slice(2)
  const command = commands[name]

  if (!command) {
    console.log(usage)
    process.exit(1)
  }

  await command(args)
}
