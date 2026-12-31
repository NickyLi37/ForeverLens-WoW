import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, Copy, Download, ImageDown } from 'lucide-react'
import { Modal } from './Details.tsx'
import { KeepNames, useKeepNames } from './KeepNames.tsx'
import { currentLocale, theme } from './locale.ts'
import { wordsIn } from './night.ts'
import type { Picture, Setting } from './pictureKit.ts'
import { brandOf, canvasRuler, paint } from './picturePaint.ts'
import { saveFile } from './storage.ts'

type Props = {
  /** Lays the picture out. `keep` says whether it may name members. */
  draw: (setting: Setting, keep: boolean) => Picture
  /** Whether names are hidden on the pages. Left out for a picture that shows no member at all. */
  hidden?: boolean
  demo: boolean
}

/** The button of a page that also goes out as a picture. What leaves the app is shown first. */
export function PictureButton({ className, ...props }: Props & { className?: string }) {
  const [open, show] = useState(false)
  const name = currentLocale() === 'en' ? 'Export picture' : '导出图片'
  return (
    <>
      {/* Where there is no room for the name it is only the icon. */}
      <button type="button" className={className} title={name} onClick={() => show(true)}>
        <ImageDown />
        <span>{name}</span>
      </button>
      {/* Outside of the page, whose banner is dark in both themes. */}
      {open && createPortal(<PictureDialog {...props} close={() => show(false)} />, document.querySelector('.app') ?? document.body)}
    </>
  )
}

function PictureDialog({ draw, hidden, demo, close }: Props & { close: () => void }) {
  const locale = currentLocale()
  const en = locale === 'en'
  const light = theme()
  const members = hidden !== undefined
  const names = useKeepNames(!!hidden)
  const { keep } = names
  const picture = useMemo(() => {
    const brand = brandOf(light, wordsIn(locale)('无限战纪', 'ForeverLens'))
    return draw({ ruler: canvasRuler, brand, demo }, keep)
    // The dialog is over the page. Nothing below it changes what is drawn.
  }, [keep])
  const [drawn, set] = useState<{ picture: Picture; file: Blob; url: string }>()
  const [last, tell] = useState<{ picture: Picture; text: string; done?: boolean }>()
  // Another picture also ends what is said about the last one.
  const note = last?.picture === picture ? last : undefined
  const ready = drawn?.picture === picture ? drawn : undefined
  useEffect(() => {
    let url = ''
    let over = false
    paint(picture).then(
      (file) => {
        if (over) return
        url = URL.createObjectURL(file)
        set({ picture, file, url })
      },
      () => !over && tell({ picture, text: en ? 'The picture could not be drawn.' : '图片没有画出来。' }),
    )
    return () => {
      over = true
      URL.revokeObjectURL(url)
    }
  }, [picture])
  const save = async (before = '') => {
    if (!ready) return
    const end = await saveFile(ready.file, picture.file + '.png')
    const text =
      end === 'interrupted'
        ? en
          ? 'Not saved. Could not write the file. Check disk space or pick another folder.'
          : '没有保存。文件写不进去，请检查磁盘空间或换个位置。'
        : end === 'completed' && !before
          ? en ? 'Saved' : '已保存'
          : ''
    // A browser shows its downloads itself.
    if (before || text) tell({ picture, text: text || before, done: !before && end === 'completed' })
  }
  const copy = async () => {
    if (!ready) return
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': ready.file })])
      const text = !members
        ? en ? 'Copied' : '已复制'
        : keep
          ? en ? 'Copied with names' : '已复制，含姓名'
          : en ? 'Copied without names' : '已复制，不含姓名'
      tell({ picture, text, done: true })
    } catch {
      // An older browser, or one that keeps the clipboard from a local file.
      await save(en ? 'Pictures cannot be copied here. Save it instead.' : '这里不能复制图片，改为保存。')
    }
  }
  return (
    <Modal title={en ? 'Export picture' : '导出图片'} close={close}>
      <div className="picture-view" tabIndex={0} role="group" aria-label={picture.title}>
        <div style={{ aspectRatio: picture.width + ' / ' + picture.height }} aria-busy={!ready}>
          {ready && <img src={ready.url} alt={picture.title} data-raw />}
        </div>
      </div>
      <div className="picture-bar">
        <p role="status">
          {note?.done && <Check />}
          {note?.text}
        </p>
        {members && <KeepNames {...names} en={en} />}
        <button className="picture-save" disabled={!ready} onClick={() => save()}>
          <Download />
          {en ? 'Save as PNG' : '存为 PNG'}
        </button>
        <button className="gold" disabled={!ready} onClick={copy}>
          <Copy />
          {en ? 'Copy picture' : '复制图片'}
        </button>
      </div>
    </Modal>
  )
}
