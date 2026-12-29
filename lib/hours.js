// When James takes calls. Shared by the booking window and the server, so both always agree.
// Nairobi is UTC+3 all year, with no daylight saving.
export const HOURS = { zone: 'Africa/Nairobi', offset: 3, days: [1, 2, 3, 4, 5], from: 9, to: 17, notice: 4, ahead: 60, step: 30 }
export const KINDS = [
  { id: 'hello', name: 'Quick hello', mins: 15, line: 'See if we are a fit' },
  { id: 'project', name: 'Project call', mins: 30, line: 'Talk through what you need' },
  { id: 'deep', name: 'Deep dive', mins: 60, line: 'Architecture, security or AI' },
]
const MIN = 60000
export const overlaps = (start, mins, busy) => busy.some(([a, b]) => start < b && start + mins * MIN > a)
// Every start time that fits, as UTC milliseconds.
export function openSlots(mins, busy = [], now = Date.now(), h = HOURS) {
  const out = [], first = new Date(now + h.offset * 3600e3); first.setUTCHours(0, 0, 0, 0)
  for (let d = 0; d <= h.ahead; d++) {
    const day = first.getTime() + d * 864e5; if (!h.days.includes(new Date(day).getUTCDay())) continue
    for (let m = h.from * 60; m + mins <= h.to * 60; m += h.step) { const t = day + m * MIN - h.offset * 3600e3; if (t >= now + h.notice * 3600e3 && !overlaps(t, mins, busy)) out.push(t) }
  }
  return out
}
