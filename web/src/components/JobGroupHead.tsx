import { useState, type CSSProperties } from 'react'

import { Dialog } from './Dialog'
import { FieldRow, Text } from './Field'
import { HueChoice } from './HueChoice'
import { IconAction } from './IconAction'
import { Menu } from './Menu'
import { SettingRow } from './SettingRow'
import { IconClose, IconExpand, IconSave } from './glyphs'
import { Button } from '../lib/glimstone/Button'
import { hueVars } from '../lib/appearance'
import { useT } from '../lib/i18n'
import { hueOf, type JobGroup, type groupState } from '../lib/jobGroups'

/**
 * A group's heading in the job list: the fold, its name, how its jobs stand,
 * Run group and a menu to change or delete it. The heading is one of the
 * list's items, so a job dragged below it joins the group.
 */
export function JobGroupHead({
  group,
  hueIndex,
  own,
  folded,
  state,
  look,
  onFold,
  onRun,
  onEdit,
  onDelete,
}: {
  group: JobGroup
  hueIndex: number
  /** The group has a colour of its own, which shows with the rainbow off too. */
  own: boolean
  folded: boolean
  state: ReturnType<typeof groupState>
  /** The drag class, since the heading moves aside for a job carried past it. */
  look: string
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

  return (
    <li
      data-job={`group:${group.id}`}
      data-testid="group-head"
      style={hueVars(hueIndex) as CSSProperties}
      className={`glim-hue glim-tint ${own ? 'glim-hue-own' : ''} glim-card relative mt-4 flex items-center gap-3 py-2 ps-2 pe-3 first:mt-0 ${look}`}
    >
      <button
        type="button"
        aria-expanded={!folded}
        aria-label={t(folded ? 'groups.unfold' : 'groups.fold', { group: group.name })}
        data-tip={t(folded ? 'groups.unfold' : 'groups.fold', { group: group.name })}
        onClick={onFold}
        className="glim-row-glyph flex h-10 w-10 shrink-0 items-center justify-center rounded-control [&_svg]:h-5 [&_svg]:w-5"
      >
        <IconExpand className={`transition-transform duration-200 ${folded ? '-rotate-90 rtl:rotate-90' : ''}`} />
      </button>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="min-w-0 truncate text-title font-semibold">{group.name}</span>
        <span
          data-testid="group-state"
          className={`text-subline ${state.state === 'failed' ? 'text-statusFail' : 'text-stone-textSub'}`}
        >
          {said}
        </span>
      </span>
      <span className="flex shrink-0 items-center gap-1.5">
        <IconAction title={t('groups.run')} labelKey="groups.run" hint={t('groups.runHint')} disabled={state.total === 0 || state.state === 'running'} onClick={onRun} />
        <Menu
          label={t('list.more')}
          labelKey="list.more"
          glyphOnly
          items={[
            { label: t('groups.edit'), labelKey: 'groups.edit', onSelect: onEdit },
            { label: t('groups.delete'), labelKey: 'groups.delete', tip: t('groups.deleteHint'), onSelect: onDelete },
          ]}
        />
      </span>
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
