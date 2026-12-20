import 'server-only'
import type { EventRow, EventStatus } from '@/lib/types'
import { ApiError } from './http'
import { getEvent, patchEvent } from './store'

/**
 * Organizer controls: start / pause / resume / end / reopen / change duration.
 *
 * Pausing and ending both stop the clock by recording `paused_at`; resuming (or reopening after an
 * accidental End) adds the stopped time to `total_paused_sec`, so no time is lost or invented.
 * Every change is guarded by the status it expects, so a double click or two organizers cannot corrupt the clock.
 */
export async function applyEventAction(input: Record<string, unknown>, nowMs: number = Date.now()): Promise<EventRow> {
  const ev = await getEvent()
  const iso = new Date(nowMs).toISOString()
  const stoppedFor = ev.paused_at ? Math.max(0, Math.round((nowMs - Date.parse(ev.paused_at)) / 1000)) : 0

  const change = async (action: string, from: EventStatus[], patch: Partial<EventRow>): Promise<EventRow> => {
    const updated = await patchEvent(patch, from)
    if (!updated) {
      throw new ApiError(409, 'bad_state', `Cannot ${action} right now - the event is "${ev.status.replace('_', ' ')}". Refresh the page.`)
    }
    return updated
  }

  switch (input.action) {
    case 'start':
      return change('start', ['not_started'], { status: 'running', started_at: iso, paused_at: null, total_paused_sec: 0, ended_at: null })
    case 'pause':
      return change('pause', ['running'], { status: 'paused', paused_at: iso })
    case 'resume':
      return change('resume', ['paused'], { status: 'running', paused_at: null, total_paused_sec: ev.total_paused_sec + stoppedFor })
    case 'end':
      return change('end', ['running', 'paused'], { status: 'ended', ended_at: iso, paused_at: ev.paused_at ?? iso })
    case 'reopen':
      return change('reopen', ['ended'], { status: 'running', ended_at: null, paused_at: null, total_paused_sec: ev.total_paused_sec + stoppedFor })
    case 'reset-timer':
      return change('reset-timer', ['not_started', 'running', 'paused', 'ended'], { status: 'not_started', started_at: null, paused_at: null, total_paused_sec: 0, ended_at: null })
    case 'settings': {
      const patch: Partial<EventRow> = {}
      const durationMin = input.durationMin
      const freezeMin = input.freezeMin
      if (durationMin !== undefined) {
        if (typeof durationMin !== 'number' || !Number.isInteger(durationMin) || durationMin < 1 || durationMin > 240) {
          throw new ApiError(400, 'bad_request', 'Duration must be a whole number of minutes between 1 and 240.')
        }
        patch.duration_sec = durationMin * 60
      }
      if (freezeMin !== undefined) {
        if (typeof freezeMin !== 'number' || !Number.isInteger(freezeMin) || freezeMin < 0 || freezeMin > 120) {
          throw new ApiError(400, 'bad_request', 'Freeze must be a whole number of minutes (0 turns the freeze off).')
        }
        patch.freeze_minutes = freezeMin
      }
      if (Object.keys(patch).length === 0) throw new ApiError(400, 'bad_request', 'Nothing to change.')
      const duration = patch.duration_sec ?? ev.duration_sec
      const freeze = patch.freeze_minutes ?? ev.freeze_minutes
      if (freeze * 60 > duration) throw new ApiError(400, 'bad_request', 'The freeze window cannot be longer than the whole event.')
      const updated = await patchEvent(patch)
      if (!updated) throw new ApiError(500, 'server_error', 'Could not save the settings.')
      return updated
    }
    default:
      throw new ApiError(400, 'bad_request', 'Unknown action.')
  }
}
