import { abilityName } from './abilityNames.ts'
import {
  HeartPulse,
  Shield,
  ShieldAlert,
  Skull,
  Sparkles,
  Swords,
  WandSparkles,
} from 'lucide-react'
import type { LogEvent } from './model.ts'
import { iconSource, spellIcon } from './art.ts'
import { language, t } from './locale.ts'

type Props = {
  id?: number
  name: string
  kind?: LogEvent['kind'] | 'unknown'
  size?: number
}

export function abilityHint({ id, name }: Props) {
  const en = language()
  const source = iconSource(id, name)
  const hint =
    source === 'item'
      ? en
        ? 'Item icon'
        : '物品图标'
      : source === 'related'
        ? en
          ? 'Related icon'
          : '同类图标'
        : source === 'generic'
          ? en
            ? 'Category icon'
            : '类别图标'
          : ''
  return [abilityName(name, id), id && '#' + id, hint].filter(Boolean).join(' · ')
}

export function AbilityIcon({ id, name, kind, size }: Props) {
  const url = spellIcon(id, name)
  const source = iconSource(id, name)
  const Tag =
    kind === 'death'
      ? Skull
      : kind === 'buff'
        ? Sparkles
        : kind === 'debuff'
          ? ShieldAlert
          : kind === 'damage'
            ? Swords
            : kind === 'heal'
              ? HeartPulse
              : kind === 'absorb'
                ? Shield
                : WandSparkles
  const props = {
    className: 'fl-ability' + (kind === 'buff' || kind === 'debuff' ? ' is-' + kind : ''),
    'data-icon-source': source,
    title: abilityHint({ id, name }),
    style: size ? { width: size, height: size } : undefined,
    'aria-hidden': true,
  }
  return url ? (
    <img {...props} src={url} alt="" draggable={false} />
  ) : (
    <span {...props}>
      <Tag />
    </span>
  )
}

export function EventAbility({ e, label }: { e: LogEvent; label?: string }) {
  return (
    <span className="fl-inline-spell">
      <AbilityIcon id={e.spellId} name={e.spell} kind={e.aura || e.kind} />
      <span>
        {label ?? abilityName(e.spell, e.spellId)}
        {e.extra ? (
          <>
            {' · '}
            {e.extraId ? <AbilityIcon size={16} id={e.extraId} name={e.extra} /> : null}
            {e.extraId ? abilityName(e.extra, e.extraId) : t(e.extra)}
          </>
        ) : null}
      </span>
    </span>
  )
}
