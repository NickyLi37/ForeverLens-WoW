import { ArrowUpRight } from 'lucide-react'
export function Reference({
  site,
  url,
  children,
}: {
  site: string
  /** Makes it a link in a browser too. */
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
const project = 'https://github.com/NickyLi37/ForeverLens-WoW/'
export function ProjectLinks({ en }: { en: boolean }) {
  return (
    <div className="project-links">
      <Reference site="releases" url={project + 'releases'}>
        {en ? 'Release page' : '打开发布页'}
      </Reference>
      <Reference site="issues" url={project + 'issues'}>
        {en ? 'Report a problem' : '反馈问题'}
      </Reference>
    </div>
  )
}
