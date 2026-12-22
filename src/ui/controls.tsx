import { useId, useRef, useState, type ReactNode } from 'react'
import { formatLength, parseLength } from '../geometry/units.ts'
import { useEditor } from '../store/editor.ts'

const cx = (...names: (string | false | undefined)[]): string => names.filter(Boolean).join(' ')

interface IconButtonProps {
  label: string
  shortcut?: string
  isActive?: boolean
  disabled?: boolean
  onClick: () => void
  children: ReactNode
}

export function IconButton({ label, shortcut, isActive, disabled, onClick, children }: IconButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={isActive}
      title={shortcut ? `${label} (${shortcut})` : label}
      disabled={disabled}
      onClick={onClick}
      className={cx(
        'grid size-8 shrink-0 place-items-center rounded-md transition-colors duration-100 [&_svg]:size-4 [&_svg]:stroke-[1.75]',
        isActive ? 'bg-accent text-accent-ink' : 'text-soft hover:bg-hover hover:text-ink active:bg-line',
        disabled && 'pointer-events-none opacity-35',
      )}
    >
      {children}
    </button>
  )
}

export function Button({ onClick, children, tone = 'plain', type = 'button', testId }: { onClick?: () => void; children: ReactNode; tone?: 'plain' | 'primary' | 'danger'; type?: 'button' | 'submit'; testId?: string }) {
  return (
    <button
      type={type}
      onClick={onClick}
      data-testid={testId}
      className={cx(
        'inline-flex h-8 items-center justify-center gap-1.5 rounded-md px-3 font-medium whitespace-nowrap transition-colors duration-100 [&_svg]:size-4 [&_svg]:stroke-[1.75]',
        tone === 'primary' && 'bg-accent text-accent-ink hover:bg-accent-hover',
        tone === 'plain' && 'border border-line bg-surface hover:border-line-strong hover:bg-hover active:bg-line',
        tone === 'danger' && 'text-warn hover:bg-warn-wash',
      )}
    >
      {children}
    </button>
  )
}

export interface Choice<T extends string> {
  value: T
  label: string
  icon?: ReactNode
}

/** A row of mutually exclusive choices, built on radio buttons so arrow keys work. */
export function Segmented<T extends string>({ label, choices, value, onChange }: { label: string; choices: readonly Choice<T>[]; value: T; onChange: (value: T) => void }) {
  const name = useId()
  return (
    <fieldset className="flex rounded-lg bg-sunken p-0.5">
      <legend className="sr-only">{label}</legend>
      {choices.map((choice) => (
        <label
          key={choice.value}
          className={cx(
            'relative flex h-7 min-w-0 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-md px-2.5 whitespace-nowrap transition-colors duration-100 has-focus-visible:outline-2 has-focus-visible:outline-accent [&_svg]:size-4 [&_svg]:stroke-[1.75]',
            value === choice.value ? 'bg-surface font-medium text-ink shadow-[0_0_0_1px_var(--line)]' : 'text-soft hover:text-ink',
          )}
        >
          <input type="radio" name={name} className="absolute inset-0 cursor-pointer opacity-0" checked={value === choice.value} onChange={() => onChange(choice.value)} />
          {choice.icon}
          {choice.label}
        </label>
      ))}
    </fieldset>
  )
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[6.5rem_1fr] items-center gap-2">
      <span className="text-soft">{label}</span>
      {children}
    </div>
  )
}

interface LengthFieldProps {
  label: string
  value: number
  range: readonly [min: number, max: number]
  onChange: (mm: number) => void
}

/** A length in the current units. It accepts anything parseLength reads and keeps bad input visible. */
export function LengthField({ label, value, range: [min, max], onChange }: LengthFieldProps) {
  const units = useEditor((state) => state.units)
  const [draft, setDraft] = useState<string | null>(null)
  const id = useId()
  const parsed = draft === null ? value : draft.trim() === '0' ? 0 : parseLength(draft, units)
  const problem = parsed === null ? 'Enter a length' : parsed < min || parsed > max ? `Use ${formatLength(min, units)} to ${formatLength(max, units)}` : null

  const commit = () => {
    if (draft !== null && parsed !== null && !problem && Math.abs(parsed - value) > 0.005) onChange(parsed)
    if (!problem) setDraft(null)
  }
  return (
    <div className="grid grid-cols-[6.5rem_1fr] items-center gap-x-2">
      <label htmlFor={id} className="text-soft">
        {label}
      </label>
      <input
        id={id}
        inputMode="decimal"
        className={cx('figures h-8 w-full rounded-md border bg-surface px-2 transition-colors hover:border-line-strong', problem ? 'border-warn' : 'border-line')}
        value={draft ?? formatLength(value, units)}
        aria-invalid={problem !== null}
        aria-describedby={problem ? `${id}-problem` : undefined}
        onFocus={(event) => event.target.select()}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => (problem ? setDraft(null) : commit())}
        onKeyDown={(event) => {
          if (event.key === 'Enter') commit()
          if (event.key === 'Escape') {
            setDraft(null)
            event.currentTarget.blur()
          }
        }}
      />
      {problem && (
        <p id={`${id}-problem`} className="col-start-2 mt-0.5 text-xs text-warn">
          {problem}
        </p>
      )}
    </div>
  )
}

export function Swatches<T extends string>({ label, choices, value, onChange }: { label: string; choices: Record<T, { label: string; hex: string }>; value: T; onChange: (value: T) => void }) {
  const name = useId()
  return (
    <fieldset>
      <legend className="mb-1.5 flex w-full justify-between text-soft">
        {label}
        <span className="text-ink">{choices[value].label}</span>
      </legend>
      <div className="flex flex-wrap gap-1.5">
        {(Object.keys(choices) as T[]).map((id) => (
          <label
            key={id}
            title={choices[id].label}
            className={cx(
              'relative size-7 cursor-pointer rounded-md border border-black/10 transition-shadow max-md:size-9 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent',
              value === id ? 'shadow-[0_0_0_2px_var(--surface),0_0_0_4px_var(--accent)]' : 'hover:shadow-[0_0_0_2px_var(--surface),0_0_0_3px_var(--line-strong)]',
            )}
            style={{ background: choices[id].hex }}
          >
            <input type="radio" name={name} aria-label={choices[id].label} className="absolute inset-0 cursor-pointer opacity-0" checked={value === id} onChange={() => onChange(id)} />
          </label>
        ))}
      </div>
    </fieldset>
  )
}

/** A menu on the native popover API, which brings light dismiss, Escape and focus return. */
export function Menu({ label, trigger, tone = 'plain', align = 'start', children }: { label: string; trigger: ReactNode; tone?: 'plain' | 'primary' | 'quiet'; align?: 'start' | 'end'; children: ReactNode }) {
  const id = useId()
  const button = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)

  const place = (isOpen: boolean) => {
    const box = button.current?.getBoundingClientRect()
    const menu = panel.current
    if (!isOpen || !box || !menu) return
    const left = align === 'start' ? box.left : box.right - menu.offsetWidth
    menu.style.left = `${Math.max(8, Math.min(left, innerWidth - menu.offsetWidth - 8))}px`
    menu.style.top = `${box.bottom + 6}px`
    menu.querySelector<HTMLElement>('[role="menuitem"]')?.focus({ preventScroll: true })
  }
  const step = (event: React.KeyboardEvent) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    event.preventDefault()
    const items = [...(panel.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])]
    const index = items.findIndex((item) => item === document.activeElement)
    items[(index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus()
  }
  return (
    <>
      <button
        ref={button}
        type="button"
        popoverTarget={id}
        aria-haspopup="menu"
        aria-label={label}
        className={cx(
          'inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 font-medium whitespace-nowrap transition-colors duration-100 [&_svg]:size-4 [&_svg]:stroke-[1.75]',
          tone === 'primary' && 'bg-accent text-accent-ink hover:bg-accent-hover',
          tone === 'plain' && 'border border-line bg-surface hover:border-line-strong hover:bg-hover',
          tone === 'quiet' && 'text-soft hover:bg-hover hover:text-ink',
        )}
      >
        {trigger}
      </button>
      <div
        ref={panel}
        id={id}
        popover="auto"
        role="menu"
        tabIndex={-1}
        aria-label={label}
        onToggle={(event) => place(event.newState === 'open')}
        onKeyDown={step}
        className="animate-rise fixed inset-auto m-0 w-64 rounded-xl border border-line bg-surface p-1 text-ink shadow-pop"
      >
        {children}
      </div>
    </>
  )
}

export function MenuItem({ icon, label, detail, onSelect }: { icon?: ReactNode; label: string; detail?: string; onSelect: () => void }) {
  return (
    <button
      type="button"
      role="menuitem"
      tabIndex={-1}
      className="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left hover:bg-hover focus-visible:bg-hover focus-visible:outline-none [&_svg]:mt-px [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:stroke-[1.75] [&_svg]:text-soft"
      onClick={(event) => {
        event.currentTarget.closest<HTMLElement>('[popover]')?.hidePopover()
        onSelect()
      }}
    >
      {icon}
      <span>
        <span className="block font-medium">{label}</span>
        {detail && <span className="block text-soft">{detail}</span>}
      </span>
    </button>
  )
}

export const MenuDivider = () => <hr className="mx-2 my-1 border-line" />
