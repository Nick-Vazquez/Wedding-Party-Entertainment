import { Instrument_Serif } from 'next/font/google'

const display = Instrument_Serif({
  variable: '--font-site-display',
  subsets: ['latin'],
  weight: '400',
  style: ['normal', 'italic'],
})

export default function SiteLayout({ children }: LayoutProps<'/site'>) {
  return <div className={`site-theme ${display.variable} min-h-screen flex-1`}>{children}</div>
}
