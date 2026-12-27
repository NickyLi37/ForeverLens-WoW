import { useMemo, useState } from 'react'
import { Download } from 'lucide-react'
import { exportSizes, slim, type Book, type Profile } from './storage.ts'

// Opening the dialog again always starts at the small report without names.
export function SaveReport({
  en,
  books,
  save,
}: {
  en: boolean
  books: Book[]
  save: (names: boolean, profile: Profile) => void
}) {
  const [names, keep] = useState(false)
  const [profile, choose] = useState<Profile>('slim')
  const sizes = useMemo(() => (slim ? undefined : exportSizes(books)), [books])
  const about = (bytes: number) =>
    (en ? 'About ' : '约 ') + Math.max(1, Math.round(bytes / 1048576)) + ' MB'
  return (
    <>
      <div className="export-choices">
        <div role="radiogroup" aria-labelledby="export-names">
          <b id="export-names">{en ? 'Names' : '姓名'}</b>
          <label className="option">
            <input type="radio" name="names" checked={!names} onChange={() => keep(false)} />
            <span>
              {en ? 'Without names' : '不含姓名'}
              <small>
                {en
                  ? 'Players become codes like Tank 01; dates and log filenames are stripped.'
                  : '队员改用「坦克 01」等代号，同时去掉日期和日志文件名'}
              </small>
            </span>
          </label>
          <label className="option">
            <input type="radio" name="names" checked={names} onChange={() => keep(true)} />
            <span>
              {en ? 'With names' : '保留姓名'}
              {names && (
                <small>
                  {en
                    ? 'Includes real names. Ask your group before saving or sharing.'
                    : '含真实角色名，保存或分享前请先取得许可'}
                </small>
              )}
            </span>
          </label>
        </div>
        {sizes && (
          <div role="radiogroup" aria-labelledby="export-pictures">
            <b id="export-pictures">{en ? 'Pictures' : '图片'}</b>
            <label className="option">
              <input
                type="radio"
                name="pictures"
                checked={profile === 'slim'}
                onChange={() => choose('slim')}
              />
              <span>
                {en ? 'Slim' : '精简'}
                <small>
                  {about(sizes.slim)}
                  {en ? ' · fight pictures and build icons, no 3D models' : '，保留战斗配图和配装、天赋图标，不含 3D 模型'}
                </small>
              </span>
            </label>
            <label className="option">
              <input
                type="radio"
                name="pictures"
                checked={profile === 'full'}
                onChange={() => choose('full')}
              />
              <span>
                {en ? 'Full' : '完整'}
                <small>
                  {about(sizes.full)}
                  {en ? ' · all journal pictures and 3D models' : '，包含全部图鉴图片和 3D 模型'}
                </small>
              </span>
            </label>
          </div>
        )}
      </div>
      <button className="gold" onClick={() => save(names, profile)}>
        <Download />
        {en ? 'Save HTML' : '保存 HTML'}
      </button>
    </>
  )
}
