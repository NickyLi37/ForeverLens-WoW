import { ArrowUpRight } from 'lucide-react'
export function Reference({ site, children }: { site: string; children: React.ReactNode }) {
  return window.lens ? (
    <button className="more" onClick={() => window.lens?.reference(site)}>
      {children}
      <ArrowUpRight size={12} />
    </button>
  ) : (
    <span>{children}</span>
  )
}
