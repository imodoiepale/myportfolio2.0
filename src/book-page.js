import './style.css'
import { bookingPage } from './book.js'
import { track } from './track.js'
// The booking screen on its own, for sharing a direct link: /book, or /book?kind=hello, project or deep.
let dark = matchMedia('(prefers-color-scheme: dark)').matches; try { const s = localStorage.getItem('theme'); if (s) dark = s === 'dark' } catch {}
document.documentElement.classList.toggle('dark', dark)
// Counted apart from visits to the 3D world, and not at all when they came from there, since that visit is already counted.
let own = false; try { own = new URL(document.referrer).host === location.host } catch {}
if (!own) track('page', innerWidth < 760 ? 'phone' : 'desktop'); bookingPage(document.querySelector('main'))
