// Focal height (% from the top of Blizzard's 1614 × 776 talent paintings).
// Keep the subject in the crop at both narrow and ultrawide window sizes.
const focus: Record<string, number> = {
  'mage/arcane': 21,
  'mage/fire': 20,
  'mage/frost': 19,
  'druid/balance': 22,
  'druid/feral': 31,
  'druid/feral-tank': 26,
  'druid/restoration': 23,
  'hunter/beast-mastery': 16,
  'hunter/marksmanship': 21,
  'hunter/survival': 19,
  'paladin/holy': 16,
  'paladin/protection': 22,
  'paladin/retribution': 21,
  'priest/discipline': 22,
  'priest/holy': 20,
  'priest/shadow': 21,
  'rogue/assassination': 26,
  'rogue/combat': 18,
  'rogue/subtlety': 19,
  'shaman/elemental': 24,
  'shaman/enhancement': 18,
  'shaman/restoration': 21,
  'warlock/affliction': 23,
  'warlock/demonology': 26,
  'warlock/destruction': 24,
  'warrior/arms': 29,
  'warrior/fury': 20,
  'warrior/protection': 19,
}
export function specArt(id: string) {
  const height = focus[id]
  if (!height) throw Error('Missing talent artwork for ' + id)
  // Forever splits Feral by role and retains the older name for Combat.
  const subject = id === 'druid/feral-tank' ? 'druid-guardian'
    : id === 'rogue/combat' ? 'rogue-outlaw' : id.replace('/', '-')
  return { key: 'specs/' + subject, height }
}
