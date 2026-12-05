import { useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { EmptyState } from '@glimstone/react/EmptyState'

import { Dialog } from './Dialog'
import { FieldRow, Text } from './Field'
import { HueChoice } from './HueChoice'
import { IconAction } from './IconAction'
import { Menu, type MenuEntry } from './Menu'
import { SettingRow } from './SettingRow'
import { IconClose, IconExpand, IconSave, IconSync } from './glyphs'
import { Button } from '../lib/glimstone/Button'
import { Card } from '../lib/glimstone/Card'
import { useT } from '../lib/i18n'
import { hueOf, type JobGroup, type groupState } from '../lib/jobGroups'

/**
 * A group as a card of the jobs page, with its name in the notch, a head line
 * to fold it, see how its jobs stand, run or change it, and its jobs' cards
 * below. The card is one of the list's items, so it can be held and dragged
 * past the other groups, and a job carried into it joins the group.
 */
export function JobGroupCard({
  group,
  hueIndex,
  own,
  folded,
  state,
  holding,
  look,
  moves,
  onGrab,
  onStep,
  onFold,
  onRun,
  onEdit,
  onDelete,
  children,
}: {
  group: JobGroup
  /** The card's place among the page's cards, for its rainbow hue. */
  hueIndex: number
  /** The hue variables of a colour chosen for the group, which shows with the rainbow off too. */
  own?: CSSProperties
  folded: boolean
  state: ReturnType<typeof groupState>
  /** Whether the job being carried stands in this card, which then stays above the other cards. */
  holding: boolean
  /** The drag class, since the card moves aside for one carried past it. */
  look: string
  /** Move up and Move down, for its menu. */
  moves: MenuEntry[]
  onGrab: (e: PointerEvent<HTMLElement>) => void
  onStep: (e: KeyboardEvent<HTMLElement>) => void
  onFold: () => void
  onRun: () => void
  onEdit: () => void
  onDelete: () => void
  /** The cards of the jobs that stand in it. */
  children: ReactNode[]
}) {
  const { t } = useT()
  const fold = t(folded ? 'groups.unfold' : 'groups.fold', { group: group.name })
  const said =
    state.state === 'empty'
      ? undefined
      : state.state === 'running'
        ? t('groups.running', { fine: state.fine, total: state.total })
        : state.state === 'failed'
          ? t('groups.failed', { fine: state.fine, total: state.total })
          : t('groups.fine', { fine: state.fine, total: state.total })
  // A press or a key on one of its jobs belongs to that job.
  const mine = (e: { target: EventTarget; currentTarget: EventTarget }) => (e.target as HTMLElement).closest('[data-job]') === e.currentTarget
  const rows = children.length > 0

  return (
    <li
      data-job={`group:${group.id}`}
      data-testid="group-card"
      data-held={holding ? 'true' : undefined}
      onPointerDown={(e) => mine(e) && ownPress(e) && onGrab(e)}
      onKeyDown={(e) => mine(e) && onStep(e)}
      style={own}
      className={`relative cursor-grab select-none rounded-card [-webkit-touch-callout:none] ${own ? 'glim-hue-own' : ''} ${look}`}
    >
      <Card title={group.name} hueIndex={own ? undefined : hueIndex}>
        <div data-testid="group-head" className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <button
            type="button"
            aria-expanded={!folded}
            aria-label={fold}
            aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"
            data-tip={fold}
            onClick={onFold}
            className="glim-row-glyph flex h-10 w-10 shrink-0 items-center justify-center rounded-control [&_svg]:h-5 [&_svg]:w-5"
          >
            <IconExpand className={`transition-transform duration-200 ${folded ? '-rotate-90 rtl:rotate-90' : ''}`} />
          </button>
          {said && (
            <span data-testid="group-state" className={`text-subline ${state.state === 'failed' ? 'text-statusFail' : 'text-stone-textSub'}`}>
              {said}
            </span>
          )}
          <span className="ms-auto flex shrink-0 items-center gap-1.5">
            <Menu
              label={t('list.more')}
              labelKey="list.more"
              glyphOnly
              items={[
                { label: t('groups.edit'), labelKey: 'groups.edit', onSelect: onEdit },
                { label: t('groups.delete'), labelKey: 'groups.delete', tip: t('groups.deleteHint'), onSelect: onDelete },
                ...moves,
              ]}
            />
            <IconAction
              title={t('groups.run')}
              labelKey="groups.run"
              hint={t('groups.runHint')}
              disabled={state.total === 0 || state.state === 'running'}
              onClick={onRun}
            />
          </span>
        </div>
        {rows ? (
          <ul className="mt-6 flex flex-col gap-6">{children}</ul>
        ) : (
          !folded && <EmptyState nested glyph={<IconSync />} title={t('groups.emptyCard')} />
        )}
      </Card>
    </li>
  )
}

/** The window that names a new group or changes one: its name and its colour. */
export function JobGroupWindow({
  group,
  taken,
  onSave,
  onClose,
}: {
  /** The group to change, or a new one with an empty name. */
  group: JobGroup
  /** The other groups' names, since two of one name could not be told apart. */
  taken: string[]
  onSave: (group: JobGroup) => void
  onClose: () => void
}) {
  const { t } = useT()
  const [name, setName] = useState(group.name)
  const [color, setColor] = useState(group.color)
  const trimmed = name.trim()
  const clash = taken.includes(trimmed)

  return (
    <Dialog
      title={group.name ? t('groups.edit') : t('groups.add')}
      hueIndex={hueOf(color)}
      width="wide"
      onClose={onClose}
      footer={
        <>
          <Button label={t('confirm.cancel')} labelKey="confirm.cancel" glyph={<IconClose />} onClick={onClose} />
          <Button
            label={t('edit.save')}
            labelKey="edit.save"
            glyph={<IconSave />}
            tone="accent"
            disabled={!trimmed || clash}
            onClick={() => onSave({ ...group, name: trimmed, ...(color ? { color } : { color: undefined }) })}
          />
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <FieldRow label={t('groups.name')} hint={clash ? t('groups.nameTaken') : undefined}>
          <Text value={name} onChange={setName} placeholder={t('groups.namePlaceholder')} label={t('groups.name')} />
        </FieldRow>
        <SettingRow label={t('edit.color')} hint={t('groups.colorHint')}>
          <HueChoice value={color} onChange={setColor} label={t('edit.color')} />
        </SettingRow>
      </div>
    </Dialog>
  )
}

/** Whether a press on an item is the item's own rather than one of a control inside it, which a drag must leave alone. */
export function ownPress(e: PointerEvent<HTMLElement>): boolean {
  return !(e.target as HTMLElement).closest('button, a, input, select, textarea, [role="menuitem"]')
}

/** A fresh id for a group made here. */
export function newGroupId(): string {
  const bytes = new Uint8Array(8)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}
