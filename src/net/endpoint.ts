export const serverCommand = 'npm --prefix server install && npm --prefix server start'
export function serverUrl(raw: string, page = location.href) {
  const current = new URL(page)
  const value = raw.trim() || import.meta.env?.VITE_GAME_SERVER_URL || ''
  if (!value) return ''
  try {
    const url = new URL(value, current.origin)
    if (url.username || url.password || url.hash || url.search) return ''
    if (url.protocol === 'https:') url.protocol = 'wss:'
    if (url.protocol === 'http:') url.protocol = 'ws:'
    if (!['ws:', 'wss:'].includes(url.protocol) || current.protocol === 'https:' && url.protocol !== 'wss:') return ''
    return url.toString()
  } catch { return '' }
}
export function controllerLink(code: string, url: string, page = location.href) {
  const link = new URL(page)
  link.search = ''
  if (url && url !== serverUrl('/ws', page)) link.searchParams.set('relay', url)
  link.hash = 'controller=' + code
  return link.toString()
}
