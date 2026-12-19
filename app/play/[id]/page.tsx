import { notFound } from 'next/navigation'
import { ChallengeView } from '@/components/ChallengeView'
import { getChallenge } from '@/lib/server/content'

export default async function ChallengePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!getChallenge(id)) notFound()
  return <ChallengeView id={id} />
}
