// DM Sans widths in em, rounded up for the active weight. When equal cells
// would wrap a label, let Yoga share the spare width after measuring the text.
const labelsEm = 18.6

export function tabLayout(width: number, height: number, scale: number, header = false) {
  const short = height < 510 && (width >= 550 || (width > height && scale > 1))
  const horizontal = header || short
  const base = header ? 15 : horizontal ? 13 : width < 365 ? 11.5 : 12
  // In landscape a second row at accessibility sizes can leave less than
  // 100pt to scroll. Fit one text-only row when the icons no longer fit.
  const size = short ? Math.min(base, (width - 32) / (labelsEm * scale)) : base
  const em = size * scale
  const labels = labelsEm * em + 30
  // The last three destinations together are narrower than the first three.
  const rows = width >= labels ? 1 : width >= 11.6 * em + 20 ? 2 : 3
  const icons = rows === 1 && (!horizontal || width >= labels + 5 * (19 + 6))
  const equal = width >= 5 * (4.8 * em + 6 + (horizontal && icons ? 25 : 0))
  const minimum = horizontal ? 50 : rows > 1 ? 46 : width < 365 ? 60 : 65
  const rowHeight = Math.max(minimum, Math.ceil(em * 1.45) + (icons && !horizontal ? 37 : 12))
  return { size, horizontal, icons, equal, rows, height: rows * rowHeight }
}

export function tabGap(width: number) {
  return width < 980 ? 13 : width < 1100 ? 16 : width < 1190 ? 20 : 29
}

export function headerLayout(
  width: number,
  room: number,
  scale: number,
  mobile: boolean,
  guest: boolean,
) {
  const compact = width < 555
  const gap = width < 380 ? 7 : width < 1100 ? 11 : 18
  const padding = width < 380 ? 9 : mobile ? 14 : 19
  const logo = width < 600 ? Math.max(108, Math.min(156, width - 204)) : width < 1100 ? 160 : 184
  const profile = mobile ? 40 : 44
  // Zoomed in to twice the size, a phone has no room for this. The profile offers it too.
  const showSignIn = guest && width >= 260
  const signIn = showSignIn ? (compact ? 44 : 49) * scale + 6 + gap : 0
  const add = 19 + 6 + 2 * padding + 67 * scale
  const rest = room - signIn - profile - gap
  const iconOnly = (guest && (mobile ? compact : width < 1190)) || (mobile && rest < logo + add + 10)
  const space = rest - (iconOnly ? 40 : add)
  // Account for five icons, gaps and the scaled labels before placing the tabs
  // between the wordmark and actions. Otherwise give them a full row below.
  const tabs = 5 * (19 + 8 + 4) + 4 * tabGap(width) + labelsEm * 15 * scale
  const separate = !mobile && space < logo + tabs + 24
  const wordmarkWidth = Math.max(54, Math.min(logo, space - 10))
  return { compact, gap, padding, profile, iconOnly, separate, showSignIn, wordmarkWidth }
}
