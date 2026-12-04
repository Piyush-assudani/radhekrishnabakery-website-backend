// Tiny, safe markdown subset for admin-editable policies:
//   "## Heading", "- bullet", blank-line separated paragraphs, **bold**, [text](https://url)
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

function inline(s) {
  return esc(s)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+|\/[^)\s]*|mailto:[^)\s]+|tel:[^)\s]+)\)/g, '<a href="$2">$1</a>')
}

export function renderMarkdown(src = '') {
  const lines = String(src).replace(/\r/g, '').split('\n')
  const out = []
  let list = []
  let para = []
  const flushList = () => { if (list.length) { out.push(`<ul>${list.map((i) => `<li>${inline(i)}</li>`).join('')}</ul>`); list = [] } }
  const flushPara = () => { if (para.length) { out.push(`<p>${inline(para.join(' '))}</p>`); para = [] } }
  for (const raw of lines) {
    const line = raw.trim()
    if (!line) { flushList(); flushPara(); continue }
    if (line.startsWith('## ')) { flushList(); flushPara(); out.push(`<h2>${inline(line.slice(3))}</h2>`) }
    else if (line.startsWith('- ')) { flushPara(); list.push(line.slice(2)) }
    else { flushList(); para.push(line) }
  }
  flushList(); flushPara()
  return out.join('\n')
}

export const stripMarkdown = (src = '') => String(src).replace(/[#*\[\]]/g, '').replace(/\(https?:[^)]*\)/g, '').replace(/\s+/g, ' ').trim()
export const escapeHtml = esc
