/**
 * Newer guide data take the place of the tables in this file before the app reads them. build.mjs
 * puts this function in front of the app, so it uses nothing from outside. A file opened in a
 * browser has no `lens` and keeps its own tables.
 */
export function newerTables(lens, page, listen) {
  if (!lens?.content) return
  const failed = () => void lens.contentFailed().catch(() => {})
  try {
    const tables = lens.content()
    if (!tables) return
    const places = Object.entries(tables).map(([name, text]) => [page.getElementById(name), text])
    // Only data blocks, and all of them or none.
    if (places.some(([place]) => place?.type !== 'application/json')) return failed()
    for (const [place, text] of places) place.textContent = text
    listen('error', failed)
  } catch {
    failed()
  }
}
