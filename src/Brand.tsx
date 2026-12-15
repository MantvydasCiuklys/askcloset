import React from 'react'
import { Path, Svg } from 'react-native-svg'
import logo from '../assets/brand/logo.json'
import { accent, ink, orchid } from './ui'

// Outlined letters keep the same spacing across platforms and during font loading.
export function Brand({ width }: { width: number }) {
  return (
    <Svg
      width={width}
      height={(width * logo.height) / logo.width}
      viewBox={`0 0 ${logo.width} ${logo.height}`}
    >
      <Path
        d={logo.hanger}
        stroke={accent}
        strokeWidth={7.3}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
      <Path d={logo.shine} fill={orchid} />
      <Path d={logo.lettering} fill={ink} />
    </Svg>
  )
}
