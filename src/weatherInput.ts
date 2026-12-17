const minus = /^[-−–－]/

export function belowZero(text: string) {
  return minus.test(text.trim())
}

// The decimal keypad on some phones has no sign key. Keep the local decimal
// separator and unfinished digits so switching the sign doesn't reset the field.
export function toggleSign(text: string) {
  return (belowZero(text) ? '' : '-') + text.trim().replace(minus, '').replace(/^\+/, '')
}

type Temperature =
  { value: number; error?: never; partial?: never } | { value?: never; error: string; partial?: boolean }

export function readTemperature(text: string): Temperature {
  const number = text
    .trim()
    .replace(minus, '-')
    .replace(',', '.')
    .replace(/\s*(°\s*c?|℃)$/i, '')
  if (/^[+-]?(?:\d*\.)?$/.test(number))
    return { error: 'Enter a temperature in °C, like −5 or 12.5.', partial: true }
  if (!/^[+-]?(?:\d*\.)?\d+$/.test(number)) return { error: 'Use a number like −5 or 12,5.' }
  const value = Number(number)
  if (value < -70 || value > 60) return { error: 'Enter a temperature between −70 and 60°C.' }
  if (/\.\d{3}/.test(number)) return { error: 'Use up to two decimal places.' }
  return { value: value || 0 }
}
