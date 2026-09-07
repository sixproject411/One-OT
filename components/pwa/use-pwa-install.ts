"use client"

import * as React from "react"

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>
}

type PwaInstallState = {
  installEvent: BeforeInstallPromptEvent | null
  isClient: boolean
  isInstalled: boolean
  isIos: boolean
  isStandalone: boolean
}

const serverSnapshot: PwaInstallState = {
  installEvent: null,
  isClient: false,
  isInstalled: false,
  isIos: false,
  isStandalone: false,
}

let snapshot = serverSnapshot
let initialized = false
const listeners = new Set<() => void>()

function isIosDevice() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.userAgent.includes("Macintosh") && navigator.maxTouchPoints > 1)
}

function isStandaloneMode() {
  const iosNavigator = navigator as Navigator & { standalone?: boolean }
  return window.matchMedia("(display-mode: standalone)").matches || iosNavigator.standalone === true
}

function updateSnapshot(nextSnapshot: Partial<PwaInstallState>) {
  snapshot = { ...snapshot, ...nextSnapshot }
  listeners.forEach((listener) => listener())
}

function initializePwaInstallStore() {
  if (initialized || typeof window === "undefined") return
  initialized = true

  const syncStandaloneMode = () => {
    const isStandalone = isStandaloneMode()
    updateSnapshot({ isStandalone, ...(isStandalone ? { isInstalled: true } : {}) })
  }

  const standaloneMediaQuery = window.matchMedia("(display-mode: standalone)")
  standaloneMediaQuery.addEventListener("change", syncStandaloneMode)
  window.addEventListener("focus", syncStandaloneMode)
  window.addEventListener("pageshow", syncStandaloneMode)
  document.addEventListener("visibilitychange", syncStandaloneMode)
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault()
    updateSnapshot({ installEvent: event as BeforeInstallPromptEvent, isInstalled: false })
  })
  window.addEventListener("appinstalled", () => updateSnapshot({ installEvent: null, isInstalled: true }))

  const isStandalone = isStandaloneMode()
  updateSnapshot({ isClient: true, isIos: isIosDevice(), isStandalone, isInstalled: isStandalone })
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  initializePwaInstallStore()
  return () => listeners.delete(listener)
}

async function promptInstall() {
  if (!snapshot.installEvent) return null
  const installEvent = snapshot.installEvent
  updateSnapshot({ installEvent: null })
  await installEvent.prompt()
  const choice = await installEvent.userChoice
  if (choice.outcome === "accepted") updateSnapshot({ isInstalled: true })
  return choice
}

export function usePwaInstall() {
  return {
    ...React.useSyncExternalStore(subscribe, () => snapshot, () => serverSnapshot),
    promptInstall,
  }
}
