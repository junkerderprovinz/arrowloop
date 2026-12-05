import { useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import { ListRow } from '@glimstone/react/ListRow'

import { Dialog } from './Dialog'
import { FieldRow, Text } from './Field'
import { HueChoice } from './HueChoice'
import type { MenuEntry } from './Menu'
import { SettingRow } from './SettingRow'
import { IconClose, IconExpand, IconSave } from './glyphs'
import { Button } from '../lib/glimstone/Button'
import { glyphFor } from '../lib/glyphFor'
import { useT } from '../lib/i18n'
import { hueOf, type JobGroup, type groupState } from '../lib/jobGroups'
import { rowMenu } from '../lib/jobRow'

/**
 * A group's heading in the job list, drawn as a list row: the fold in the
 * tile's place, its name over how its jobs stand, Run group and a menu to
 * change, move or delete it. The heading is one of the list's items, so a job
 * dragged below it or let go on it joins the group, and the heading held and
 * dragged takes the group's jobs along.
 */
export function JobGroupHead({
  group,
  hue,
  own,
  folded,
  state,
  look,
  moves,
  onGrab,
  onStep,
  onFold,
  onRun,
  onEdit,
  onDelete,
}: {
  group: JobGroup
  /** The hue variables of its colour or of its place in the list. */
  hue: CSSProperties
  /** The group has a colour of its own, which shows with the rainbow off too. */
  own: boolean
  folded: boolean
  state: ReturnType<typeof groupState>
  /** The drag class, since the heading moves aside for a job carried past it. */
  look: string
  /** Move up and Move down, for its menu. */
  moves: MenuEntry[]
  onGrab: (e: PointerEvent<HTMLElement>) => void
  onStep: (e: KeyboardEvent<HTMLElement>) => void
  onFold: () => void
  onRun: () => void
  onEdit: () => void
  onDelete: () => void
}) {
  const { t } = useT()
  const said =
    state.state === 'empty'
      ? t('groups.empty')
      : state.state === 'running'
        ? t('groups.running', { fine: state.fine, total: state.total })
        : state.state === 'failed'
          ? t('groups.failed', { fine: state.fine, total: state.total })
          : t('groups.fine', { fine: state.fine, total: state.total })
  const fold = t(folded ? 'groups.unfold' : 'groups.fold', { group: group.name })

  return (
    <li
      data-job={`group:${group.id}`}
      data-testid="group-head"
      onPointerDown={(e) => ownPress(e) && onGrab(e)}
      onKeyDown={onStep}
      className={`relative mt-4 cursor-grab select-none rounded-control [-webkit-touch-callout:none] first:mt-0 ${look}`}
    >
      <ListRow
        name={group.name}
        meta={said}
        status={state.state === 'failed' ? { tone: 'fail', label: t('status.failed') } : undefined}
        tile={
          <button
            type="button"
            aria-expanded={!folded}
            aria-label={fold}
            data-tip={fold}
            onClick={onFold}
            className="grid h-full w-full place-items-center rounded-control [&_svg]:h-4 [&_svg]:w-4"
          >
            <IconExpand className={`transition-transform duration-200 ${folded ? '-rotate-90 rtl:rotate-90' : ''}`} />
          </button>
        }
        action={{ label: t('groups.run'), labelKey: 'groups.run', disabled: state.total === 0 || state.state === 'running', onClick: onRun }}
        menu={{
          label: t('list.more'),
          items: rowMenu(
            [
              { label: t('groups.edit'), labelKey: 'groups.edit', onSelect: onEdit },
              { label: t('groups.delete'), labelKey: 'groups.delete', onSelect: onDelete },
              ...moves,
            ],
            glyphFor,
          ),
        }}
        style={hue}
        className={`al-group-head glim-hue glim-tint ${own ? 'glim-hue-own' : ''}`}
      />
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
