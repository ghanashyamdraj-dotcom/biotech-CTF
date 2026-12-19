'use client'
import type { AdminOverview } from '@/lib/api-types'

const time = (iso: string) => new Date(iso).toLocaleTimeString()

export function FeedsTab({ data }: { data: AdminOverview }) {
  return (
    <div className="grid gap-5 xl:grid-cols-[1.5fr_1fr]">
      <section className="panel p-5">
        <h2 className="panel-title mb-3">Live submissions (latest {data.submissions.length})</h2>
        <div className="max-h-[68vh] overflow-auto">
          <table className="tbl">
            <thead>
              <tr>
                <th>Time</th>
                <th>Team</th>
                <th className="text-center">Flag</th>
                <th>Submitted</th>
                <th className="text-center">Result</th>
              </tr>
            </thead>
            <tbody>
              {data.submissions.map((s) => (
                <tr key={s.id}>
                  <td className="whitespace-nowrap font-mono text-xs text-dim">{time(s.at)}</td>
                  <td className="font-bold">{s.team}</td>
                  <td className="text-center font-mono">{s.challengeOrder ?? '?'}</td>
                  <td className="max-w-[22rem] break-all font-mono text-sm">{s.raw}</td>
                  <td className={`text-center font-mono font-bold ${s.correct ? 'text-accent' : 'text-danger'}`}>{s.correct ? 'CORRECT' : 'wrong'}</td>
                </tr>
              ))}
              {data.submissions.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-dim">
                    Nothing submitted yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <div className="space-y-5">
        <section className="panel p-5">
          <h2 className="panel-title mb-3">Tab switches (soft signal)</h2>
          <div className="max-h-[30vh] overflow-auto">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Team</th>
                  <th>Type</th>
                </tr>
              </thead>
              <tbody>
                {data.focusFeed.map((f) => (
                  <tr key={f.id}>
                    <td className="whitespace-nowrap font-mono text-xs text-dim">{time(f.at)}</td>
                    <td className="font-bold">{f.team}</td>
                    <td className="font-mono text-sm text-amber">{f.type === 'hidden' ? 'tab hidden' : 'window blur'}</td>
                  </tr>
                ))}
                {data.focusFeed.length === 0 && (
                  <tr>
                    <td colSpan={3} className="py-6 text-center text-dim">
                      No tab switches logged.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="panel p-5">
          <h2 className="panel-title mb-3">Manual adjustments (audit log)</h2>
          <div className="max-h-[28vh] overflow-auto">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Team</th>
                  <th className="text-right">Pts</th>
                  <th>Reason</th>
                </tr>
              </thead>
              <tbody>
                {data.adjustments.map((a) => (
                  <tr key={a.id}>
                    <td className="whitespace-nowrap font-mono text-xs text-dim">{time(a.at)}</td>
                    <td className="font-bold">{a.team}</td>
                    <td className={`text-right font-mono font-bold ${a.delta > 0 ? 'text-accent' : 'text-danger'}`}>{a.delta > 0 ? `+${a.delta}` : a.delta}</td>
                    <td className="text-sm">{a.reason}</td>
                  </tr>
                ))}
                {data.adjustments.length === 0 && (
                  <tr>
                    <td colSpan={4} className="py-6 text-center text-dim">
                      None.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  )
}
