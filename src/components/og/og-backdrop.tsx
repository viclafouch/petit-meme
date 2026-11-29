import { STAR_SHADOWS } from './og-stars'

const SKY_AURORA = [
  'radial-gradient(ellipse 600px 340px at 12% 20%, rgba(16, 185, 129, 0.24), transparent 70%)',
  'radial-gradient(ellipse 560px 320px at 48% 30%, rgba(8, 145, 178, 0.24), transparent 70%)',
  'radial-gradient(ellipse 600px 360px at 88% 18%, rgba(124, 58, 237, 0.26), transparent 70%)'
].join(', ')

export const OgBrandBar = () => {
  return (
    <div
      tw="flex absolute bottom-0 left-0 right-0 h-[4px]"
      style={{
        background: 'linear-gradient(90deg, #6366f1, #a855f7, #ec4899)'
      }}
    />
  )
}

export const OgBackdrop = () => {
  return (
    <>
      <div
        tw="absolute top-0 left-0 right-0 bottom-0 flex"
        style={{ backgroundImage: SKY_AURORA }}
      />
      <div
        tw="absolute top-0 left-0"
        style={{
          width: '1px',
          height: '1px',
          backgroundColor: 'transparent',
          borderRadius: '50%',
          boxShadow: STAR_SHADOWS
        }}
      />
      <OgBrandBar />
    </>
  )
}
