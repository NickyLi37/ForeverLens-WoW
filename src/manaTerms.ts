const terms = {
  gained: ['有效回蓝', 'Effective mana'],
  waste: ['溢出', 'Overflow'],
  total: ['法力回升总计', 'Total rises'],
  rest: ['自然回蓝及其他', 'Passive regen & other'],
  restShort: ['自然及其他', 'Passive & other'],
  during: ['期间回升', 'Rises'],
  lowest: ['最低蓝量', 'Lowest mana'],
  last: ['最后采样', 'Last sample'],
  sampled: ['采样覆盖', 'Sampled'],
  source: ['回蓝来源', 'Mana source'],
  count: ['次数', 'Count'],
  uptime: ['持续', 'Uptime'],
  potential: ['理论回蓝', 'Potential'],
  apart: ['法力回升总计与有效回蓝不能相加', 'Total rises already include effective mana'],
} as const
export type ManaTerm = keyof typeof terms
/**
 * The names of the mana figures. The page, its CSV and the quick-review window take them from here,
 * so one figure has one name wherever it is read.
 */
export const manaTerms: Record<ManaTerm, readonly [cn: string, us: string]> = terms
