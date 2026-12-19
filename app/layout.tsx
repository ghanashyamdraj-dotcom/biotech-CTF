import type { Metadata, Viewport } from 'next'
import type { ReactNode } from 'react'
import CustomCursor from '@/components/CustomCursor.jsx'
import './globals.css'

export const metadata: Metadata = {
  title: 'Breach at Lab 7 - Biotech CTF',
  description: 'A live, timed biotechnology capture-the-flag.',
  robots: { index: false, follow: false },
}

export const viewport: Viewport = {
  themeColor: '#04090b',
  width: 'device-width',
  initialScale: 1,
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <CustomCursor />
        {children}
      </body>
    </html>
  )
}
