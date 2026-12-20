'use client'

import Link from 'next/link'
import { LoginForm } from './LoginForm'
import { LogoutButton } from './LogoutButton'
import DNAHelix from './DNAHelix.jsx'
import MolecularBackground from './MolecularBackground.jsx'

interface LandingPageProps {
  signedIn: boolean
}

export function LandingPage({ signedIn }: LandingPageProps) {
  return (
    <div id="top" className="stage-atmosphere single-viewport-shell relative min-h-screen w-full text-[#E5F4F0]">
      <MolecularBackground />
      <DNAHelix />

      <div className="relative z-10 flex min-h-screen flex-col">
        <header className="flex items-center justify-center px-5 py-6 sm:px-8 lg:px-12 lg:py-8">
          <div className="font-rostex text-center text-[clamp(1.15rem,2.1vw,1.7rem)] font-bold tracking-[0.22em] text-[#E5F4F0]">
            BIOTECHNOLOGY <span className="font-light text-[#36E6B5] px-1.5">//</span> CTF
          </div>
        </header>

        <main className="flex flex-1 items-center justify-center px-5 pb-8 pt-4 sm:px-8 lg:px-12 lg:pb-12 lg:pt-0">
          <div className="w-full max-w-[680px]">
            <section className="mb-7 text-center sm:mb-9">
              <p className="font-aqua mb-3 text-[11px] font-normal tracking-[0.32em] text-[#36E6B5]/90 sm:text-[12px]">SECURE ACCESS // LAB 07</p>
              <h1 className="font-aqua text-balance text-[clamp(2.2rem,4.6vw,4rem)] leading-[1.12] tracking-[0.18em]">
                <span className="block font-normal text-[#E5F4F0]">BREACH AT</span>
                <span className="block font-bold text-[#36E6B5] mt-1">LAB 7</span>
              </h1>
            </section>

            <section id="team-access" aria-labelledby="team-access-heading" className="registration-frame mx-auto w-full max-w-[470px]">
              <div className="registration-panel px-6 py-7 sm:px-10 sm:py-9">
                <div className="mb-6 flex items-center justify-between gap-3 border-b border-[rgba(54,230,181,0.16)] pb-4">
                  <h2 id="team-access-heading" className="font-rostex text-[12px] font-bold tracking-[0.2em] text-[#E5F4F0]">
                    TEAM ACCESS
                  </h2>
                  <span className="font-rostex text-[10px] tracking-[0.18em] text-[#36E6B5]">AUTHORIZED</span>
                </div>

                {signedIn ? (
                  <div className="space-y-4">
                    <div className="border border-[rgba(54,230,181,0.14)] bg-[#02100E]/68 px-4 py-5 text-center">
                      <p className="font-rostex text-[10px] tracking-[0.18em] text-[#36E6B5]">REGISTRATION ACTIVE</p>
                      <p className="mt-2 text-sm leading-relaxed text-[#91AAA3]">This device is already connected to a team mission.</p>
                    </div>
                    <Link href="/play" className="bio-submit-btn font-rostex flex min-h-[50px] w-full items-center justify-center px-6 py-3 text-xs font-bold tracking-[0.22em]">
                      CONTINUE TO MISSION →
                    </Link>
                    <LogoutButton label="Switch team" />
                  </div>
                ) : (
                  <>
                    <LoginForm variant="landing" />
                    <p className="mt-1 text-center text-xs leading-relaxed text-[#91AAA3]">Register two to four team members. Your team will wait here until the organizer starts the event.</p>
                  </>
                )}
              </div>
            </section>
          </div>
        </main>
      </div>
    </div>
  )
}
