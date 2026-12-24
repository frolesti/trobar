export default function BrandLockup({
  width = 64,
  variant = 'grana',
  decorative = false,
}: {
  width?: number
  variant?: 'grana' | 'cream'
  decorative?: boolean
}) {
  return (
    <img
      src={`/assets/logos/brand-lockup-${variant}.svg`}
      width={width}
      height={width * 320 / 280}
      alt={decorative ? '' : 'troBar'}
      aria-hidden={decorative || undefined}
      style={{ display: 'block', flexShrink: 0 }}
    />
  )
}
