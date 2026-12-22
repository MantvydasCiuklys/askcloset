import React from 'react'
import { ActivityIndicator, View } from 'react-native'
import { Action, T, Tap, accent, center, row } from './ui'
import type { SaveIssue } from './useSaving'

type Props = {
  issue: SaveIssue
  small: boolean
  reviewTabs: () => void
  loadAccount: () => void
  retry: () => void
}

export function SaveIssueBanner({ issue, small, reviewTabs, loadAccount, retry }: Props) {
  return (
    <View
      accessibilityLiveRegion="polite"
      style={[
        !((issue === 'conflict' || issue === 'tab') && small) && row,
        { gap: 12, backgroundColor: '#fff5e4', borderRadius: 13, marginBottom: 15, padding: 14 },
      ]}
    >
      <T size={14} color="#714712" style={{ flexGrow: 1, flexShrink: 1, lineHeight: 20 }}>
        {issue === 'tab'
          ? 'Another tab changed this wardrobe. Review both versions to save your edits.'
          : issue === 'local'
            ? 'Couldn’t save changes on this device. Check available storage before closing the app.'
            : issue === 'conflict'
              ? 'Your account wardrobe changed elsewhere. These edits are saved only on this device.'
              : issue === 'cleanup'
                ? 'Changes saved. We’ll retry removing the old files when you reconnect.'
                : issue === 'retrying'
                  ? 'Syncing changes…'
                  : 'Changes saved on this device. Waiting to sync.'}
      </T>
      {issue === 'tab' ? (
        <Action label="Review changes" secondary on={reviewTabs} />
      ) : issue === 'conflict' ? (
        <Action label="Load account copy" secondary on={loadAccount} />
      ) : issue === 'retrying' ? (
        <ActivityIndicator color={accent} />
      ) : (
        <Tap label="Retry sync" style={[center, { minHeight: 44, padding: 7 }]} on={retry}>
          <T f="s" color={accent}>
            Retry
          </T>
        </Tap>
      )}
    </View>
  )
}
