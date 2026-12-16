import { useRef, useState } from 'react'

// A short attack and a soft decay keep timing cues quiet and click-free.
function ring(audio: AudioContext, frequency: number, delay = 0) {
  const source = audio.createOscillator()
  const gain = audio.createGain()
  const at = audio.currentTime + delay
  source.frequency.value = frequency
  gain.gain.setValueAtTime(0, at)
  gain.gain.linearRampToValueAtTime(0.07, at + 0.009)
  gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.18)
  source.connect(gain).connect(audio.destination)
  source.start(at)
  source.stop(at + 0.19)
}

export function useTurnChimes() {
  const [mode, set] = useState<'off' | 'on' | 'unavailable'>('off')
  const output = useRef<AudioContext | null>(null)
  function close() {
    const audio = output.current
    output.current = null
    if (audio) void audio.close().catch(() => {})
  }
  function unavailable() {
    close()
    set('unavailable')
  }
  function toggle(preview: boolean) {
    if (output.current) {
      close()
      set('off')
      return
    }
    // Open output only in a user gesture. No audio files, microphone or
    // network are involved. Avoid off-beat previews once the timer starts.
    try {
      const audio = new AudioContext()
      output.current = audio
      set('on')
      void audio.resume().catch(() => {
        if (output.current === audio) unavailable()
      })
      if (preview) ring(audio, 784)
    } catch {
      unavailable()
    }
  }
  function cue(finished: boolean) {
    const audio = output.current
    if (!audio) return
    try {
      if (audio.state !== 'running') return unavailable()
      ring(audio, 784)
      if (finished) {
        // Let the last two notes finish as the camera view is dismissed.
        ring(audio, 1047, 0.14)
        output.current = null
        setTimeout(() => void audio.close().catch(() => {}), 400)
      }
    } catch {
      unavailable()
    }
  }
  return { mode, toggle, cue, close }
}
