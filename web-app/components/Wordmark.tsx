export default function Wordmark({
  width = 140,
  variant = 'grana',
  circular = false,
  decorative = false,
}: {
  width?: number
  variant?: 'grana' | 'cream'
  circular?: boolean
  decorative?: boolean
}) {
  return (
    <img
      src={`/assets/logos/wordmark-${circular ? 'circle-' : ''}${variant}.svg`}
      width={width}
      height={width * (circular ? 150 : 100) / 280}
      alt={decorative ? '' : 'troBar'}
      aria-hidden={decorative || undefined}
      style={{ display: 'block', flexShrink: 0 }}
    />
  )
}
