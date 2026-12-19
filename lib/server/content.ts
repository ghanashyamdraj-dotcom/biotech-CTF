import 'server-only'
import { challenges } from '@/content/challenges'
import type { Challenge } from '@/lib/types'

/** Challenges in display order. Server-only: this module can never be imported by a browser bundle. */
const sorted: Challenge[] = [...challenges].sort((a, b) => a.order - b.order)
const byId = new Map(sorted.map((c) => [c.id, c]))

export function allChallenges(): Challenge[] {
  return sorted
}

export function getChallenge(id: string): Challenge | undefined {
  return byId.get(id)
}

export function totalPoints(): number {
  return sorted.reduce((sum, c) => sum + c.points, 0)
}
