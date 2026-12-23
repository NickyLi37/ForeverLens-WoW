import { animate, inflate, type Rig } from './motion.ts'

// All inputs come from inert, checked nodes in the offline report. The
// center of the paper doll uses the same resolved slot IDs as the tooltips.
const visible = [0, 2, 3, 4, 5, 6, 7, 8, 9, 14, 15, 16]
export function outfitKey(ids: readonly number[]) {
  return visible.map((i) => ids[i] || 0).join('-')
}

export const models = [
  [1, '人类', 'Human'], [3, '兽人', 'Orc'], [5, '矮人', 'Dwarf'], [7, '暗夜精灵', 'Night Elf'],
  [9, '亡灵', 'Undead'], [11, '牛头人', 'Tauren'], [13, '侏儒', 'Gnome'], [15, '巨魔', 'Troll'],
  [218, '天裔', 'Skyborne'],
] as const
// A display model, independent of the player's identity or worn gear.
const featured: Record<string, [number, number]> = {
  mage: [219, 15], druid: [7, 11], hunter: [8, 3], paladin: [1, 9], priest: [2, 10],
  rogue: [218, 16], shaman: [5, 4], warlock: [1, 9], warrior: [5, 3],
}
export function defaultModel(profile: string, horde: boolean) {
  return featured[profile.split('/')[0]]?.[horde ? 1 : 0] ?? 1
}

type Region = [number, number, number, number, number]
type Piece = [number, number, number, number] // surface, material, attachment, blend flags
type Outfit = { skin: Region[]; body: Piece[]; hands: Piece[]; ranged: Piece[] }
type Library = {
  wardrobe: Record<string, Record<number, Outfit>>
  tiles: Record<number, Region>
  mounts: number[][]
}
export type Surface = {
  mount: number
  shape: number
  vertices: Float32Array
  triangles: Uint16Array
  texture: HTMLCanvasElement
  flags: number
}
export type Scene = { parts: Surface[]; move?: ReturnType<typeof animate> }
let library: Library | undefined
function asset(id: string) {
  const data = document.getElementById('fitting/' + id)?.textContent
  if (!data) throw Error('Missing fitting room data')
  return data
}
function index(): Library {
  return library ??= JSON.parse(asset('index')) as Library
}
export function hasRanged(key: string) {
  try { return !!index().wardrobe[key]?.[1].ranged.length }
  catch { return false } // The stage will show the unavailable message.
}

// Reuse a small set of decoded plates while switching specs. Each scene
// keeps only its own cropped materials once the page cache is released.
const pages = new Map<number, Promise<HTMLImageElement>>()
function plate(n: number) {
  let ready = pages.get(n)
  if (ready) pages.delete(n)
  else {
    const image = new Image()
    image.src = asset('p' + n)
    ready = image.decode().then(() => image).catch((error) => {
      if (pages.get(n) === ready) pages.delete(n)
      throw error
    })
  }
  pages.set(n, ready)
  if (pages.size > 12) pages.delete(pages.keys().next().value!)
  return ready
}
export function releasePlates() {
  pages.clear()
}

function surface([id, tile, mount, flags]: Piece, textures: Map<number, HTMLCanvasElement>): Surface {
  const bytes = Uint8Array.from(atob(asset('s' + id)), (s) => s.charCodeAt(0))
  return { shape: id, mount, ...pose(bytes.buffer, index().mounts[mount]), flags, texture: textures.get(tile)! }
}

export function pose(bytes: ArrayBuffer, m: readonly number[]) {
  const [count, length] = new Uint16Array(bytes, 0, 2)
  const source = new Int16Array(bytes, 4, count * 8)
  const triangles = new Uint16Array(bytes, 4 + source.byteLength, length)
  const vertices = new Float32Array(source.length)
  // Attachment transforms are rigid. The three translation components
  // affect positions, never the normals.
  for (let i = 0; i < source.length; i += 8) {
    for (let k = 0; k < 3; k++) {
      const j = k * 4
      vertices[i + k] = m[j + 3] + (m[j] * source[i] + m[j + 1] * source[i + 1] + m[j + 2] * source[i + 2]) / 4096
      vertices[i + k + 3] = (m[j] * source[i + 3] + m[j + 1] * source[i + 4] + m[j + 2] * source[i + 5]) / 4096
    }
    vertices[i + 6] = source[i + 6] / 4096
    vertices[i + 7] = source[i + 7] / 4096
  }
  return { vertices, triangles }
}

export async function dressModel(key: string, model: number, ranged: boolean, signal: AbortSignal): Promise<Scene> {
  const { tiles, wardrobe } = index()
  const suit = wardrobe[key]?.[model]
  if (!suit) throw Error('Unknown BiS outfit')
  const equipped = suit.body.concat(ranged && suit.ranged.length ? suit.ranged : suit.hands)
  const materials = new Set(equipped.map((p) => p[1]))
  const required = new Set([...materials, ...suit.skin.map((piece) => piece[0])])
  const sources = new Map<number, Promise<HTMLImageElement>>()
  for (const id of required) {
    if (!id) continue
    const n = tiles[id][0]
    if (!sources.has(n)) sources.set(n, plate(n))
  }
  const images = new Map(await Promise.all([...sources].map(async ([n, ready]) => [n, await ready] as const)))
  signal.throwIfAborted()
  const textures = new Map<number, HTMLCanvasElement>()
  function canvas(id: number, width: number, height: number) {
    const el = document.createElement('canvas')
    el.width = width
    el.height = height
    textures.set(id, el)
    return el.getContext('2d')!
  }
  const skin = canvas(0, 1024, 512)
  for (const [id, x, y, w, h] of suit.skin) {
    const [n, u, v, width, height] = tiles[id]
    skin.drawImage(images.get(n)!, u, v, width, height, x, y / 2, w, h / 2)
  }
  for (const id of materials) {
    if (!id) continue
    const [n, x, y, w, h] = tiles[id]
    canvas(id, w, h).drawImage(images.get(n)!, x, y, w, h, 0, 0, w, h)
  }
  const parts = equipped.map((row) => surface(row, textures))
  parts.sort((a, b) => (a.flags & 7) - (b.flags & 7))
  // A viewer without DecompressionStream can still rotate the fitted model.
  let move: Scene['move']
  if (typeof DecompressionStream !== 'undefined') {
    const rig = JSON.parse(asset('rig' + model)) as Rig
    const data = await inflate(asset('motion' + model))
    signal.throwIfAborted()
    move = animate(parts, rig, data)
  }
  return { parts, move }
}

export const initialView = () => ({ yaw: -0.39, pitch: 0.065, zoom: 1, x: 0, y: 0 })
export type View = ReturnType<typeof initialView>
export const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(x, hi))

// Z is up, +X faces the viewer. Fit the projected silhouette, including
// weapons, rather than a fixed character height. At 1x a long staff can
// rotate side-on without leaving the frame. Manual zoom overrides the fit.
export function framing(scene: { parts: Pick<Surface, 'vertices'>[] }, view: View, width: number, height: number) {
  const c = Math.cos(view.yaw), s = Math.sin(view.yaw)
  const a = Math.cos(view.pitch), b = Math.sin(view.pitch)
  const axis = [s, -b * c, a * c, c, b * s, -s * a, 0, a, b]
  let left = Infinity, right = -Infinity, top = -Infinity, bottom = Infinity
  for (const { vertices: v } of scene.parts)
    for (let i = 0; i < v.length; i += 8) {
      const x = s * v[i] + c * v[i + 1]
      const y = a * v[i + 2] - b * (c * v[i] - s * v[i + 1])
      left = Math.min(left, x)
      right = Math.max(right, x)
      bottom = Math.min(bottom, y)
      top = Math.max(top, y)
    }
  const fit = Math.min(width * .915 / (right - left), height * .916 / (top - bottom))
  const room = width * .46 / fit
  const center = clamp((left + right) * .3, right - room, left + room)
  const scale = fit * view.zoom
  return {
    axis, scale,
    x: width * (.5 + view.x) - center * scale,
    y: height * (.5 + view.y) + (bottom + top) * .5 * scale,
  }
}
export type Framing = ReturnType<typeof framing>
