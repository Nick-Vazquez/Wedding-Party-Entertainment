import Link from 'next/link'
import { PRODUCT_NAME } from '@/lib/brand'

export function HomeFooter() {
  return (
    <footer className="border-t border-border py-12">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-5 text-sm text-muted-foreground sm:flex-row sm:px-8">
        <p className="font-display text-foreground">{PRODUCT_NAME}</p>
        <p>
          Already have access?{' '}
          <Link href="/dj/login" className="text-primary underline-offset-4 hover:underline">
            DJ sign-in
          </Link>
        </p>
      </div>
    </footer>
  )
}
