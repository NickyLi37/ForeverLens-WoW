import { ArrowUpRight } from 'lucide-react'
import links from './links.json' with { type: 'json' }
import { currentLocale } from './locale.ts'

const sites: Record<string, string> = links.sites
/** Leads to a page of src/links.json, or in the desktop program to a source of a guide. */
export function Reference({
  site,
  url = sites[site],
  children,
}: {
  site: string
  /** Where it leads in a browser. The desktop program looks the address up by the name. */
  url?: string
  children: React.ReactNode
}) {
  if (window.lens)
    return (
      <button className="more" onClick={() => window.lens?.reference(site)}>
        {children}
        <ArrowUpRight size={12} />
      </button>
    )
  return url ? (
    <a
      className="more"
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      referrerPolicy="no-referrer"
    >
      {children}
      <ArrowUpRight size={12} />
    </a>
  ) : (
    <span>{children}</span>
  )
}
/** Where a new version is. The thread has a mirror for those who cannot reach GitHub. */
export function Downloads({ en }: { en: boolean }) {
  return (
    <>
      {!en && <Reference site="nga">NGA 主帖</Reference>}
      <Reference site="releases">{en ? 'Release page' : 'GitHub 发布页'}</Reference>
    </>
  )
}
/** After an update that failed. Only the Chinese thread has the installer besides GitHub, with the
 * signed list that a picked one is checked against. */
export function OtherSource() {
  return (
    <p>
      连不上 GitHub 时，到 <Reference site="nga">NGA 主帖</Reference> 的「获取渠道」下载安装包和
      ForeverLens-windows-x64.json，放在同一个文件夹里，再点「选择已下载的安装包」。
    </p>
  )
}
/** Opens an empty problem report in the reader's language. */
export function ReportProblem({ en }: { en: boolean }) {
  const locale = currentLocale()
  const { page, browser, body } = links.report[locale]
  const program = page + ' ' + __APP_VERSION__ + ' · ' + browser
  const form = { title: '[Bug] ', body: body.replace('{program}', program) }
  return (
    <Reference site={'issues:' + locale} url={sites.issues + '?' + new URLSearchParams(form)}>
      {en ? 'Report a problem' : '反馈问题'}
    </Reference>
  )
}
export function ProjectLinks({ en }: { en: boolean }) {
  return (
    <div className="project-links">
      <Downloads en={en} />
      <ReportProblem en={en} />
    </div>
  )
}
