/** Strip AWS Quick's private UI tags (<decision>, <artifact>) that leak into text. */
const BLOCK = /<(decision|decisions|artifact|artifact_ref)\b[^>]*>[\s\S]*?<\/\1>/gi
const SELF = /<\/?(decision|decisions|artifact|artifact_ref)\b[^>]*>/gi
const FENCE = /```[\s\S]*?```/g

export function sanitizeUiTags(text) {
  if (!text || typeof text !== 'string') return text || ''
  if (!/<(decision|decisions|artifact|artifact_ref)\b/i.test(text)) return text
  // Keep fenced code blocks untouched.
  const parts = []
  let last = 0
  for (const m of text.matchAll(FENCE)) {
    parts.push({ code: false, s: text.slice(last, m.index) })
    parts.push({ code: true, s: m[0] })
    last = m.index + m[0].length
  }
  parts.push({ code: false, s: text.slice(last) })
  return parts
    .map((p) => (p.code ? p.s : p.s.replace(BLOCK, '').replace(SELF, '')))
    .join('')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}
