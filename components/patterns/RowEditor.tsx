'use client'

import { createContext, useContext, useEffect, useId, useRef, type ReactNode } from 'react'
import { Dialog as DialogPrimitive } from '@base-ui/react/dialog'
import { XIcon } from 'lucide-react'
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from '@/components/ui/drawer'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { useTier } from './useTier'
import { useCloseWatcher } from './useCloseWatcher'
import { useKeyboardInset } from './useKeyboardInset'

// True only inside RowEditorLayout's docked column at the wide tier.
const DockedContext = createContext(false)

// S5/S11: at wide the open editor docks beside the list; below that RowEditor
// portals itself (sheet or overlay panel), so the same call site works at every tier.
// The tree shape never changes with `editorOpen`, so the list keeps its state.
//
// `aside` is a wide-only right rail (S11, e.g. a pending-changes inbox) that shares the
// editor's column. S5: the open editor covers it; closing the editor brings it back.
// Below wide the caller provides the rail's smaller form (banner, sheet) itself.
export function RowEditorLayout({
  editor,
  editorOpen,
  aside,
  children,
  className,
}: {
  editor: ReactNode
  editorOpen: boolean
  aside?: ReactNode
  children: ReactNode
  className?: string
}) {
  const docked = useTier() === 'wide'
  const showAside = docked && !editorOpen && aside != null && aside !== false
  return (
    <div
      data-slot="row-editor-layout"
      className={cn(
        docked && (editorOpen || showAside) && 'grid grid-cols-[minmax(0,1fr)_380px] items-start gap-6',
        className
      )}
    >
      <div className="min-w-0">{children}</div>
      <DockedContext.Provider value={docked}>{editor}</DockedContext.Provider>
      {showAside && (
        <div data-slot="row-editor-aside" className="sticky top-4 flex max-h-[calc(100dvh-2rem)] min-h-0 flex-col">
          {aside}
        </div>
      )}
    </div>
  )
}

type RowEditorProps = {
  open: boolean
  /** Called on close, Escape, swipe-down, outside tap (sheet) and Android back. Make it idempotent. */
  onClose: () => void
  title: ReactNode
  description?: ReactNode
  children: ReactNode
  footer?: ReactNode
  /** S7: warn before the page unloads while there are unsaved edits. */
  dirty?: boolean
}

// S4/S5/S7/S8: one row's editor. Phone: bottom sheet. Desktop: right overlay panel.
// Wide: docked in RowEditorLayout (falls back to the overlay panel outside one).
export function RowEditor({ open, onClose, title, description, children, footer, dirty = false }: RowEditorProps) {
  const tier = useTier()
  const docked = useContext(DockedContext)
  const mode = tier === 'phone' ? 'sheet' : tier === 'wide' && docked ? 'inline' : 'panel'

  // Escape can reach both Base UI's dismiss handler and a CloseWatcher; close once.
  const closeRequested = useRef(false)
  useEffect(() => {
    if (open) closeRequested.current = false
  }, [open])
  const requestClose = () => {
    if (closeRequested.current) return
    closeRequested.current = true
    onClose()
  }

  // Base UI's Drawer already wires CloseWatcher on Android, so only the other modes add one.
  useCloseWatcher(open && mode !== 'sheet', requestClose)
  useBeforeUnload(open && dirty)

  const chrome = { title, description, children, footer, onClose: requestClose }

  if (mode === 'sheet') return <SheetEditor open={open} {...chrome} />
  if (mode === 'panel') return <PanelEditor open={open} {...chrome} />
  if (!open) return null
  return <InlineEditor {...chrome} />
}

type ChromeProps = Pick<RowEditorProps, 'title' | 'description' | 'children' | 'footer' | 'onClose'>

function CloseButton({ onClose, className }: { onClose: () => void; className?: string }) {
  return (
    <Button type="button" variant="ghost" size="icon" aria-label="Close" onClick={onClose} className={className}>
      <XIcon />
    </Button>
  )
}

function Body({ children, footer, footerClassName }: { children: ReactNode; footer?: ReactNode; footerClassName?: string }) {
  return (
    <>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">{children}</div>
      {footer && <div className={cn('flex shrink-0 flex-wrap justify-end gap-2 border-t px-4 py-3', footerClassName)}>{footer}</div>}
    </>
  )
}

function SheetEditor({ open, title, description, children, footer, onClose }: ChromeProps & { open: boolean }) {
  const popupRef = useRef<HTMLDivElement>(null)
  const inset = useKeyboardInset(open, popupRef)
  return (
    <Drawer open={open} onOpenChange={(next) => !next && onClose()}>
      <DrawerContent
        ref={popupRef}
        style={inset ? { marginBottom: inset, maxHeight: `calc(85dvh - ${inset}px)` } : undefined}
      >
        <div className="flex shrink-0 items-start gap-2 px-4 pt-1 pb-3">
          <div className="flex min-w-0 flex-1 flex-col gap-1.5 pt-3">
            <DrawerTitle>{title}</DrawerTitle>
            {description && <DrawerDescription>{description}</DrawerDescription>}
          </div>
          {/* S/D6: 44px touch target on phone. */}
          <CloseButton onClose={onClose} className="-mr-2 size-11" />
        </div>
        <Body footer={footer}>{children}</Body>
      </DrawerContent>
    </Drawer>
  )
}

function PanelEditor({ open, title, description, children, footer, onClose }: ChromeProps & { open: boolean }) {
  return (
    // Non-modal and not dismissed by outside presses: the list stays usable, and
    // picking another row switches the panel instead of closing it.
    <DialogPrimitive.Root
      open={open}
      onOpenChange={(next) => !next && onClose()}
      modal={false}
      disablePointerDismissal
    >
      <DialogPrimitive.Portal>
        <DialogPrimitive.Popup
          data-slot="row-editor-panel"
          className="fixed inset-y-0 right-0 z-50 flex h-dvh w-[380px] max-w-full flex-col border-l bg-popover text-sm text-popover-foreground shadow-xl outline-none transition-transform duration-200 data-starting-style:translate-x-full data-ending-style:translate-x-full"
        >
          <div className="flex shrink-0 items-start gap-2 p-4">
            <div className="flex min-w-0 flex-1 flex-col gap-1.5 pt-1.5">
              <DialogPrimitive.Title className="text-base leading-none font-medium">{title}</DialogPrimitive.Title>
              {description && (
                <DialogPrimitive.Description className="text-sm text-muted-foreground">{description}</DialogPrimitive.Description>
              )}
            </div>
            <CloseButton onClose={onClose} className="-mt-1 -mr-2" />
          </div>
          <Body footer={footer}>{children}</Body>
        </DialogPrimitive.Popup>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}

function InlineEditor({ title, description, children, footer, onClose }: ChromeProps) {
  const titleId = useId()
  const descriptionId = useId()
  return (
    <aside
      data-slot="row-editor-docked"
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onKeyDown={(e) => {
        // CloseWatcher already turns Escape into a close where it exists.
        if (e.key === 'Escape' && !e.defaultPrevented && !('CloseWatcher' in window)) onClose()
      }}
      className="sticky top-4 flex max-h-[calc(100dvh-2rem)] flex-col rounded-xl bg-card text-sm text-card-foreground ring-1 ring-foreground/10"
    >
      <div className="flex shrink-0 items-start gap-2 p-4">
        <div className="flex min-w-0 flex-1 flex-col gap-1.5 pt-1.5">
          <h2 id={titleId} className="text-base leading-none font-medium">
            {title}
          </h2>
          {description && (
            <p id={descriptionId} className="text-sm text-muted-foreground">
              {description}
            </p>
          )}
        </div>
        <CloseButton onClose={onClose} className="-mt-1 -mr-2" />
      </div>
      <Body footer={footer}>{children}</Body>
    </aside>
  )
}

function useBeforeUnload(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return
    // S7: only covers reloads and leaving the site. Next.js client navigation
    // doesn't fire beforeunload; in-app links out of a dirty editor need their own guard.
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [enabled])
}
