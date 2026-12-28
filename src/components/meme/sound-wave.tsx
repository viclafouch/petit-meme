const BAR_HEIGHTS = [
  '18%',
  '34%',
  '26%',
  '52%',
  '40%',
  '72%',
  '48%',
  '88%',
  '62%',
  '100%',
  '70%',
  '92%',
  '54%',
  '78%',
  '44%',
  '64%',
  '30%',
  '50%',
  '24%',
  '36%',
  '16%'
] as const

const BAR_DELAYS = ['0ms', '-620ms', '-240ms', '-860ms', '-430ms'] as const

type SoundWaveProps = {
  isShown: boolean
}

export const SoundWave = ({ isShown }: SoundWaveProps) => {
  return (
    <div
      data-shown={isShown}
      className="group/wave absolute inset-0 grid place-items-center bg-black/50 bg-linear-to-t from-emerald-500/35 to-transparent to-70% transition-opacity duration-(--duration-base) ease-out-strong data-[shown=false]:opacity-0 motion-reduce:transition-none"
    >
      <div className="flex h-3/5 w-3/4 items-center justify-between">
        {BAR_HEIGHTS.map((height, index) => {
          return (
            <span
              key={height}
              className="w-1.5 rounded-full bg-linear-to-t from-emerald-400 to-white shadow-(--shadow-sound-wave) group-data-[shown=true]/wave:motion-safe:animate-[equalizer_var(--duration-sound-wave)_ease-in-out_infinite_alternate]"
              style={{
                height,
                animationDelay: BAR_DELAYS[index % BAR_DELAYS.length]
              }}
            />
          )
        })}
      </div>
    </div>
  )
}
