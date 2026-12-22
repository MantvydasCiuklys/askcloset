import React, { useState, useSyncExternalStore } from 'react'
import { MonitorSmartphone, Share, SquarePlus } from 'lucide-react-native'
import { View } from 'react-native'
import { Sheet, T, Tap, accent, center, lilac, row } from './ui'

type InstallEvent = Event & { prompt: () => Promise<unknown> }

// Browsers that can install the app say so once, often before the profile opens.
let ready: InstallEvent | undefined
const listeners = new Set<() => void>()
function update(event?: InstallEvent) {
  ready = event
  listeners.forEach((listener) => listener())
}
window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault()
  update(event as InstallEvent)
})
window.addEventListener('appinstalled', () => update())

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

const installed = () =>
  matchMedia('(display-mode: standalone)').matches ||
  (navigator as { standalone?: boolean }).standalone === true

// An iPad asks for desktop pages and calls itself a Mac, but only it has touch.
const apple = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)

export function InstallApp({ member }: { member: boolean }) {
  const event = useSyncExternalStore(subscribe, () => ready)
  const [steps, show] = useState(false)
  // On an iPhone the home screen app starts with empty storage. A guest would
  // open it to find their wardrobe gone, so offer it to accounts only.
  const manual = !event && member && apple()
  if (installed() || (!event && !manual)) return null
  const label = event ? 'Install the app' : 'Add to home screen'
  return (
    <>
      <Tap
        label={label}
        hint="Opens AskCloset like an app, without the browser bar"
        on={() => {
          if (!event) return show(true)
          // One event can ask only once. The browser sends another if it was declined.
          update()
          void event.prompt().catch(() => {})
        }}
        style={[row, { minHeight: 44, gap: 8, alignSelf: 'flex-start', paddingHorizontal: 2 }]}
      >
        <MonitorSmartphone size={17} color={accent} />
        <T f="m" size={14} color={accent}>
          {label}
        </T>
      </Tap>
      {steps && (
        <Sheet title="Add to home screen" close={() => show(false)} width={425}>
          {[
            { icon: Share, text: 'Tap Share in your browser’s toolbar.' },
            { icon: SquarePlus, text: 'Choose “Add to Home Screen”, then tap Add.' },
          ].map(({ icon: Icon, text }) => (
            <View key={text} style={[row, { gap: 14 }]}>
              <View
                style={[center, { width: 44, height: 44, borderRadius: 14, backgroundColor: lilac }]}
              >
                <Icon size={21} color={accent} />
              </View>
              <T style={{ flex: 1, lineHeight: 22 }}>{text}</T>
            </View>
          ))}
        </Sheet>
      )}
    </>
  )
}
