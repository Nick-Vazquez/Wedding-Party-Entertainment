"use client"

import * as React from "react"
import { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import { cn } from "@/lib/utils"

function Drawer(props: DrawerPrimitive.Root.Props) {
  return <DrawerPrimitive.Root data-slot="drawer" {...props} />
}

function DrawerTrigger(props: DrawerPrimitive.Trigger.Props) {
  return <DrawerPrimitive.Trigger data-slot="drawer-trigger" {...props} />
}

function DrawerPortal(props: DrawerPrimitive.Portal.Props) {
  return <DrawerPrimitive.Portal data-slot="drawer-portal" {...props} />
}

function DrawerClose(props: DrawerPrimitive.Close.Props) {
  return <DrawerPrimitive.Close data-slot="drawer-close" {...props} />
}

function DrawerBackdrop({ className, ...props }: DrawerPrimitive.Backdrop.Props) {
  return (
    <DrawerPrimitive.Backdrop
      data-slot="drawer-backdrop"
      className={cn(
        "fixed inset-0 z-50 min-h-dvh bg-black/40 opacity-[calc(1-var(--drawer-swipe-progress,0))] transition-opacity duration-300 data-swiping:duration-0 data-starting-style:opacity-0 data-ending-style:opacity-0",
        className
      )}
      {...props}
    />
  )
}

// Which edge the drawer is attached to. Pair `left` with `swipeDirection="left"` on the root.
type DrawerSide = "bottom" | "left"

// Positions the sheet and hosts Base UI's swipe handling and touch scroll lock.
function DrawerViewport({
  className,
  side = "bottom",
  ...props
}: DrawerPrimitive.Viewport.Props & { side?: DrawerSide }) {
  return (
    <DrawerPrimitive.Viewport
      data-slot="drawer-viewport"
      className={cn(
        "fixed inset-0 z-50 flex",
        side === "bottom" ? "items-end justify-center" : "items-stretch justify-start",
        className
      )}
      {...props}
    />
  )
}

const popupBySide: Record<DrawerSide, string> = {
  bottom:
    "max-h-[85dvh] w-full rounded-t-2xl pb-[env(safe-area-inset-bottom,0px)] [transform:translateY(var(--drawer-swipe-movement-y,0px))] data-starting-style:[transform:translateY(100%)] data-ending-style:[transform:translateY(100%)]",
  left:
    "h-full w-72 max-w-[calc(100vw-3rem)] rounded-r-2xl pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)] pl-[env(safe-area-inset-left,0px)] [transform:translateX(var(--drawer-swipe-movement-x,0px))] data-starting-style:[transform:translateX(-100%)] data-ending-style:[transform:translateX(-100%)]",
}

function DrawerPopup({ className, side = "bottom", ...props }: DrawerPrimitive.Popup.Props & { side?: DrawerSide }) {
  return (
    <DrawerPrimitive.Popup
      data-slot="drawer-popup"
      className={cn(
        "flex flex-col bg-popover text-sm text-popover-foreground shadow-lg ring-1 ring-foreground/10 outline-none",
        "transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] data-swiping:select-none",
        popupBySide[side],
        className
      )}
      {...props}
    />
  )
}

function DrawerHandle({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      aria-hidden
      data-slot="drawer-handle"
      className={cn("mx-auto mt-2 mb-1 h-1.5 w-10 shrink-0 rounded-full bg-muted-foreground/30", className)}
      {...props}
    />
  )
}

// Bottom sheet (or left drawer): portal, backdrop, viewport, popup and drag handle
// in one. `children` sit inside Base UI's Drawer.Content, which keeps text
// selectable without starting a swipe.
function DrawerContent({
  className,
  children,
  side = "bottom",
  showHandle = side === "bottom",
  ...props
}: DrawerPrimitive.Popup.Props & { side?: DrawerSide; showHandle?: boolean }) {
  return (
    <DrawerPortal>
      <DrawerBackdrop />
      <DrawerViewport side={side}>
        <DrawerPopup side={side} className={className} {...props}>
          {showHandle && <DrawerHandle />}
          <DrawerPrimitive.Content data-slot="drawer-content" className="flex min-h-0 flex-1 flex-col">
            {children}
          </DrawerPrimitive.Content>
        </DrawerPopup>
      </DrawerViewport>
    </DrawerPortal>
  )
}

function DrawerTitle({ className, ...props }: DrawerPrimitive.Title.Props) {
  return (
    <DrawerPrimitive.Title
      data-slot="drawer-title"
      className={cn("text-base leading-none font-medium", className)}
      {...props}
    />
  )
}

function DrawerDescription({ className, ...props }: DrawerPrimitive.Description.Props) {
  return (
    <DrawerPrimitive.Description
      data-slot="drawer-description"
      className={cn("text-sm text-muted-foreground", className)}
      {...props}
    />
  )
}

export {
  Drawer,
  DrawerBackdrop,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerHandle,
  DrawerPopup,
  DrawerPortal,
  DrawerTitle,
  DrawerTrigger,
  DrawerViewport,
}
