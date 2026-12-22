import React, { useEffect, useState } from 'react'
import type { Capture } from './capture'
import type { Session } from './checks'
import { RotationHint } from './ShopPhoto'

export type Rotation = { before: Capture; after: Capture; refreshed: boolean }

export function useRotationUndo(check?: Capture) {
  const [rotation, setRotation] = useState<Rotation>()
  // Keep at most one reversible step. A switch, crop or save releases its
  // source image immediately and must not let Undo replace a different check.
  useEffect(() => {
    if (rotation && check !== rotation.after) setRotation(undefined)
  }, [rotation, check])
  return [rotation, setRotation] as const
}

type Props = {
  check: Capture
  rotation?: Rotation
  setRotation: (next?: Rotation) => void
  session: Session
  setSession: React.Dispatch<React.SetStateAction<Session>>
  turn: (source: Capture, done: (photo: Capture, refreshed: boolean) => void) => void
}

export function CheckRotation({ check, rotation, setRotation, session, setSession, turn }: Props) {
  return (
    <RotationHint
      direction={check.upright}
      rechecked={rotation?.refreshed ?? false}
      turn={() =>
        turn(check, (after, refreshed) => {
          setRotation({ before: check, after, refreshed })
          setSession((s) => (s.check === check ? { ...s, check: after, page: undefined } : s))
        })
      }
      undo={
        rotation?.after === check
          ? () => {
              setSession({
                ...session,
                check: { ...rotation.before, upright: undefined, orientationSet: true },
                page: undefined,
              })
              setRotation(undefined)
            }
          : undefined
      }
      dismiss={() => {
        if (rotation) setRotation(undefined)
        else
          setSession({
            ...session,
            check: { ...check, upright: undefined, orientationSet: true },
          })
      }}
    />
  )
}
