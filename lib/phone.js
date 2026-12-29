// Turns a typed phone number into digits with the country code. '' means none was given, null means it needs fixing.
// Kenyan numbers may be typed the local way (0712 345 678). Any other number needs its country code, so a message never goes to a stranger.
export function phone(raw, zone) {
  const s = String(raw ?? '').replace(/[\u200b-\u200f\u202a-\u202e\u2060-\u2069]/g, '').replace(/[\u2010-\u2015\u2212]/g, '-').replace(/^\s*\(\+(\d{1,3})\)/, '+$1').trim(); if (!s) return ''; if (!/^\+?[\d\s().-]{7,30}$/.test(s)) return null
  const kenya = /^254[17]\d{8}$/; let d = (/^(\+|00)/.test(s) ? s.replace(/\(0\)/, '') : s).replace(/\D/g, '')
  if (!s.startsWith('+')) { if (d.startsWith('00')) d = d.slice(2); else if (zone === 'Africa/Nairobi' && /^0?[17]\d{8}$/.test(d)) d = `254${d.replace(/^0/, '')}`; else if (!kenya.test(d)) return null }
  d = d.replace(/^2540/, '254').replace(/^(52)1(\d{10})$|^(54)9(\d{10})$/, '$1$2$3$4') // Mexico and Argentina: WhatsApp drops the extra digit
  return /^[1-9]\d{7,14}$/.test(d) && (!d.startsWith('254') || kenya.test(d)) ? d : null
}
// Some Brazilian numbers work with and without an extra 9. For counting, both are the same person.
export const person = (d) => d.replace(/^(55\d\d)9(\d{8})$/, '$1$2')
