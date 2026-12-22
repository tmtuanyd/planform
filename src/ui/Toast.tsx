import { X } from 'lucide-react'
import { useEffect } from 'react'
import { useEditor } from '../store/editor.ts'

export function Toast() {
  const notice = useEditor((state) => state.notice)
  const dismiss = useEditor((state) => state.dismissNotice)
  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(dismiss, notice.tone === 'problem' ? 9000 : 5000)
    return () => clearTimeout(timer)
  }, [notice, dismiss])
  return (
    <div role={notice?.tone === 'problem' ? 'alert' : 'status'} className="pointer-events-none fixed inset-x-0 bottom-5 z-20 flex justify-center px-4 max-md:bottom-24">
      {notice && (
        <div
          key={notice.id}
          data-testid="toast"
          className={`animate-rise pointer-events-auto flex max-w-xl items-center gap-2 rounded-lg py-2 pr-1.5 pl-3.5 shadow-pop ${notice.tone === 'problem' ? 'bg-warn-wash text-warn' : 'bg-ink text-surface'}`}
        >
          {notice.text}
          <button type="button" aria-label="Dismiss" className="grid size-7 shrink-0 place-items-center rounded-md opacity-70 hover:opacity-100" onClick={dismiss}>
            <X className="size-4" />
          </button>
        </div>
      )}
    </div>
  )
}
