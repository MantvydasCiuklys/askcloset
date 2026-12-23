import React, { useState } from 'react'
import { View } from 'react-native'
import { Camera, Check } from 'lucide-react-native'
import { detectedLabels } from './basicPhotos'
import { basicCatalog } from './basics'
import { togglePhoto } from './batchDuplicates'
import { canCrop, type Capture } from './capture'
import { describeFind } from './describeFind.ts'
import { CategoryChoice, LabelChoices, PhotoDetails, References } from './PhotoDetails'
import { euroCents } from './journal'
import type { photoEdits } from './photoEdits'
import { PhotoQualityHint } from './PhotoQualityHint'
import { PhotoIssue, PhotoTools } from './PhotoTools'
import { PiecePhoto, TurnPhoto } from './PiecePhoto'
import type { Piece } from './stylist'
import { Action, Field, SheetFooter, T, Tap, accent, lilac, muted, row } from './ui'
import type { PhotoBatch } from './usePhotoBatch'
import type { PieceDraft } from './usePieceDraft'

type Update = PieceDraft['updateDetails']

type NameProps = {
  name: string
  otherType?: Piece['tagSuggestion']
  update: Update
  compact?: boolean
}

function NameFields({ name, otherType, update, compact }: NameProps) {
  return (
    <View style={{ gap: 8, marginTop: compact ? -9 : undefined }}>
      <Field label="Name" value={name} on={(name) => update({ name })} text="Item name" />
      {otherType && (
        <Tap
          label={'Use ' + otherType.name}
          on={() => update({ ...otherType, tagSuggestion: undefined, buttonFront: undefined })}
          style={[
            row,
            {
              gap: 8,
              backgroundColor: lilac,
              borderRadius: 13,
              paddingHorizontal: 12,
              minHeight: 44,
            },
          ]}
        >
          <T f="m" size={14} color={accent} style={{ flex: 1 }}>
            Use {otherType.name.toLowerCase()} instead
          </T>
        </Tap>
      )}
    </View>
  )
}

function DetectedDetails({ name, renames, use }: { name: string; renames: boolean; use: () => void }) {
  return (
    <Tap
      label={'Use photo details for ' + name}
      style={[row, { padding: 12, gap: 10, backgroundColor: lilac, borderRadius: 14 }]}
      on={use}
    >
      <View style={{ flex: 1, gap: 3 }}>
        <T f="s" size={14}>
          {name}
        </T>
        <T size={13} color={muted}>
          {renames ? 'Update the label to match the photo?' : 'Update the details and keep your name?'}
        </T>
      </View>
      <T f="s" size={14} color={accent}>
        Use details
      </T>
    </Tap>
  )
}

type FooterProps = {
  label: string
  narrow: boolean
  disabled?: boolean
  cropped: boolean
  save: () => void
  skip?: () => void
  another?: () => void
}

function PieceFooter({ label, narrow, disabled, cropped, save, skip, another }: FooterProps) {
  return (
    <SheetFooter>
      <View style={[row, { gap: 9 }]}>
        {skip && (
          <Action
            secondary
            label={cropped ? 'Skip piece' : 'Skip photo'}
            on={skip}
            style={{ flex: 1, paddingHorizontal: 3 }}
          />
        )}
        {another && (
          <Action
            icon={Camera}
            secondary
            label="Take another"
            caption={narrow ? 'Another' : undefined}
            on={another}
            style={{ flex: 1, paddingHorizontal: 3 }}
          />
        )}
        <Action
          icon={Check}
          style={{ flex: 1.33, paddingHorizontal: 4 }}
          caption={another && narrow ? 'Add item' : undefined}
          label={label}
          on={save}
          disabled={disabled}
        />
      </View>
    </SheetFooter>
  )
}

type PriceProps = { cents?: number; update: Update; warn: (unclear: boolean) => void; unclear: boolean }

function PriceField({ cents, update, warn, unclear }: PriceProps) {
  const [price, set] = useState(cents === undefined ? '' : (cents / 100).toFixed(2))
  return (
    <View style={{ gap: 6 }}>
      <Field
        label="Price paid (€), optional"
        value={price}
        numeric
        text="79.00"
        maxLength={12}
        on={(next) => {
          set(next)
          const paidCents = euroCents(next)
          update({ paidCents })
          warn(!!next.trim() && paidCents === undefined)
        }}
      />
      {unclear && (
        <View accessibilityLiveRegion="polite">
          <T size={14} color="#904530">
            Enter a price like 79 or 79.95, or leave it blank.
          </T>
        </View>
      )}
    </View>
  )
}

type Props = {
  draft: Piece
  form: PieceDraft
  photos: PhotoBatch
  edits: ReturnType<typeof photoEdits>
  item?: Piece
  check?: Capture
  replace?: Piece
  // Several pieces can be added, so offer another photo or a description.
  multiple: boolean
  width: number
  height: number
  retry: (photo: Capture) => void
  recheck?: () => void
  describe: () => void
  another: () => void
  save: () => void
}

export function PieceForm(props: Props) {
  const { draft, form, photos, edits, item, check, replace, multiple, width, height } = props
  const { editing, quickReview, source, undo, clean, uncut, needsCutout, updateDetails } = form
  const { batch, entry, pending } = photos
  const [unclear, warnPrice] = useState(false)
  const offerChoice = entry && (quickReview || entry.review || !entry.included)
  const upright = source?.upright
  const detected =
    replace && source?.cutout && !source.edits ? detectedLabels(replace, source.piece) : undefined
  const comparison = offerChoice && !undo ? entry.similar : undefined
  const otherType =
    entry && !source?.edits?.name && !source?.edits?.category ? draft.tagSuggestion : undefined
  const keepLabel = !offerChoice
    ? 'Done editing'
    : !undo && entry?.duplicate
      ? 'Keep copy'
      : comparison
        ? 'Keep both'
        : quickReview && pending > 1
          ? 'Keep & next'
          : 'Keep piece'
  // A quick decision needs the proposed name (or the blank field) beside
  // the photo, above the crop tools. The comparison already labels both.
  const nameFirst = offerChoice && !comparison && !needsCutout
  const compactReview = nameFirst && height < 680
  const nameFields = (
    <NameFields name={draft.name} otherType={otherType} update={updateDetails} compact={compactReview} />
  )
  function changeCategory(category: Piece['category']) {
    if (category === draft.category) return
    const template = draft.template
      ? (describeFind(draft.name, category).basic?.template ??
        basicCatalog.find((b) => b.category === category)?.template)
      : undefined
    updateDetails({ category, template })
  }
  return (
    <>
      <PiecePhoto
        draft={draft}
        clean={clean}
        undo={undo}
        undoPhoto={edits.undoPhoto}
        comparison={comparison}
        editing={editing}
        compact={compactReview}
        short={height < 500}
      />
      {nameFirst && nameFields}
      {offerChoice && entry?.duplicate && !undo && (
        <T size={14} color={muted}>
          Same photo as {entry.duplicate}. Keep a copy only if you own both.
        </T>
      )}
      {upright && clean ? (
        <TurnPhoto upright={upright} rotate={edits.rotatePhoto} />
      ) : source?.reviewCrop ? (
        <T size={14} color={muted}>
          Check the edges and label. Crop again if this shows part of another piece.
        </T>
      ) : (
        <PhotoQualityHint shot={source} />
      )}
      {!!source && !clean && canCrop(source) && (
        <PhotoIssue
          source={source}
          nameFirst={nameFirst}
          compact={compactReview}
          retry={
            check
              ? source === check && source.issue === 'service'
                ? props.recheck
                : undefined
              : editing === undefined
                ? () => props.retry(source)
                : undefined
          }
          describe={multiple ? props.describe : undefined}
        />
      )}
      {!item && source && (canCrop(source) || clean) && (
        <PhotoTools
          draft={draft}
          source={source}
          clean={clean}
          uncut={uncut}
          crop={() => form.setCropping(true)}
          refine={edits.refineEdges}
          show={(photo) => form.setDraft({ ...draft, photo })}
          change={!check && editing === undefined ? form.clearDraft : undefined}
        />
      )}
      {!!detected && source && (
        <DetectedDetails
          name={source.piece.name}
          renames={!!detected.name}
          use={() => updateDetails(detected)}
        />
      )}
      {!nameFirst && nameFields}
      {!!source?.suggestions && !replace && source.piece.category === draft.category && (
        <LabelChoices
          key={source.piece.id}
          choices={source.suggestions}
          draft={draft}
          update={updateDetails}
        />
      )}
      <CategoryChoice active={draft.category} on={changeCategory} />
      {draft.template && <References draft={draft} update={updateDetails} />}
      <PhotoDetails key={editing} draft={draft} update={updateDetails} />
      {/* Owned pieces keep their price on their own page, or on the purchase. */}
      {!check && !item && !replace && (
        <PriceField
          key={'price' + editing}
          cents={draft.paidCents}
          update={updateDetails}
          unclear={unclear}
          warn={warnPrice}
        />
      )}
      {!check && (
        <Field
          label="Size or note"
          value={draft.note ?? ''}
          text="Size M, brand, how it fits"
          on={(note) => updateDetails({ note })}
          maxLength={120}
        />
      )}
      <PieceFooter
        label={
          editing !== undefined
            ? keepLabel
            : check
              ? 'Check against wardrobe'
              : item
                ? 'Save changes'
                : replace
                  ? 'Save photo'
                  : 'Add to wardrobe'
        }
        narrow={width < 380}
        disabled={!draft.name.trim() || needsCutout || unclear}
        cropped={!!entry?.capture?.crop}
        save={props.save}
        skip={
          offerChoice && editing !== undefined
            ? () => photos.finishReview(togglePhoto(batch, editing, entry, false))
            : undefined
        }
        another={multiple && editing === undefined && !!source ? props.another : undefined}
      />
    </>
  )
}
