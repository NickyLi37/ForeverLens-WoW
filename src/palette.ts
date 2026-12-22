// Foreground colors are chosen against the row and the highlighted row.
// Keep the unmodified in-game colors available to the dark terrain renderer.
const classes: Record<number, [string, string]> = {
  1482: ['#065776', '#117f9f'],
  1484: ['#8f3c05', '#c45c10'],
  1485: ['#375e12', '#62833a'],
  1486: ['#893563', '#b45289'],
  1487: ['#42516b', '#78879c'],
  1488: ['#6d5304', '#a28006'],
  1489: ['#014f9e', '#096ac5'],
  1490: ['#493b99', '#6962c5'],
  1491: ['#70411f', '#9e6a3e'],
}
export const inkPair = (light: string, dark: string) => 'light-dark(' + light + ',' + dark + ')'
export function actorInk(spec: number, base: string, bar = false) {
  const light =
    classes[spec]?.[bar ? 1 : 0] ??
    (base === '#ff7267' ? '#9e2d33' : base === '#ff9865' ? '#8b3a13' : '#485779')
  const dark = bar ? base : spec === 1489 ? '#5bb6ff' : spec === 1490 ? '#b2aeff' : base
  return inkPair(light, dark)
}
const accents: Record<string, string> = {
  '#efbc73': '#844608',
  '#f5c477': '#844608',
  '#efc377': '#844608',
  '#64d8a6': '#006346',
  '#65d6ad': '#006346',
  '#85b7ff': '#22559b',
  '#fa9982': '#9f3728',
  '#ef997c': '#9f3728',
  '#ff9a7a': '#9f3728',
  '#75c9c5': '#005e63',
  '#8fd8db': '#005e63',
  '#81d7d7': '#005e63',
  '#9bb7ff': '#2c5099',
  '#aabaff': '#3f5097',
  '#c4a3ff': '#68408f',
  '#ff8b91': '#9a3043',
}
export const metricInk = (base: string) => inkPair(accents[base] || '#3a5375', base)
