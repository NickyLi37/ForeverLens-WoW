// Localize host text at render time. Never rewrite form values, IDs, component
// props, code blocks or markup. Locale changes do not remount the active report.
import { jsx as element, jsxs as elements, Fragment } from 'react/jsx-runtime'
import { currentLocale, t } from './locale.ts'
export { Fragment }
const label = (v, i, all) => (typeof v === 'string' ? t(v, all[i - 1]) : v)
function local(kind, props) {
  if (
    currentLocale() === 'zh-CN' ||
    (typeof kind !== 'string' && kind !== Fragment) ||
    !props ||
    (props['data-raw'] && !(props['data-raw'] === 'guide' && currentLocale() === 'zh-TW')) ||
    kind === 'pre' ||
    kind === 'code' ||
    kind === 'textarea'
  )
    return props
  const result = { ...props }
  for (const key of ['aria-label', 'aria-valuetext', 'title', 'placeholder', 'alt', 'label']) {
    if (typeof props[key] === 'string') result[key] = t(props[key])
  }
  const child = props.children
  if (typeof child === 'string') result.children = t(child)
  else if (Array.isArray(child)) result.children = child.map(label)
  return result
}
export const jsx = (kind, props, key) => element(kind, local(kind, props), key)
export const jsxs = (kind, props, key) => elements(kind, local(kind, props), key)
