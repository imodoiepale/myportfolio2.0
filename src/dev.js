// Dev only: draws every station or a set of poses into one image for review.
export async function sheet(G, jobs, cols = 4, w = 400, h = 300) {
  const c = document.createElement('canvas'); c.width = cols * w; c.height = Math.ceil(jobs.length / cols) * h; const g = c.getContext('2d'), src = document.querySelector('#scene'); g.font = '700 16px sans-serif'
  jobs.forEach(([name, set], i) => { set(G); const a = src.width / src.height, b = w / h; const sw = a > b ? src.height * b : src.width, sh = a > b ? src.height : src.width / b; g.drawImage(src, (src.width - sw) / 2, (src.height - sh) / 2, sw, sh, (i % cols) * w, Math.floor(i / cols) * h, w, h); g.fillStyle = '#000a'; g.fillRect((i % cols) * w, Math.floor(i / cols) * h, 150, 22); g.fillStyle = '#fff'; g.fillText(name, (i % cols) * w + 6, Math.floor(i / cols) * h + 16) })
  document.querySelector('#sheet')?.remove(); const im = new Image(); im.id = 'sheet'; im.style.cssText = 'position:fixed;inset:0;z-index:99;width:100%;height:100%;object-fit:contain;background:#222'; im.src = c.toDataURL('image/jpeg', 0.9); document.body.append(im); await im.decode()
}
