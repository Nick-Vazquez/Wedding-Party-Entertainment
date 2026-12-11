export function SectionHeading({
  eyebrow,
  heading,
  sub,
  align = 'center',
}: {
  eyebrow: string
  heading: string
  sub?: string
  align?: 'center' | 'left'
}) {
  return (
    <div className={align === 'center' ? 'mx-auto max-w-2xl text-center' : 'max-w-2xl'}>
      <p className="mb-4 text-xs font-medium uppercase tracking-widest text-primary">{eyebrow}</p>
      <h2 className="font-display text-3xl leading-[1.1] tracking-tight sm:text-5xl">{heading}</h2>
      {sub && <p className="mt-5 text-lg text-muted-foreground">{sub}</p>}
    </div>
  )
}
