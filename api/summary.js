import { handleSchedule } from '@vercel/schedules'
import { summary } from '../lib/summary.js'
// Runs each morning from the timetable in vercel.json. It has no web address, so nobody else can start it.
export const POST = handleSchedule(async () => { console.log(`morning summary: ${await summary()}`) })
