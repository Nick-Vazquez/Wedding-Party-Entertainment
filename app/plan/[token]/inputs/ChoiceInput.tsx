'use client'

import * as React from 'react'
import { Input } from '@/components/ui/input'

type Common = { labelledBy: string; options: string[]; allowOther: boolean }
type Props =
  | (Common & { multiple: false; value: string | undefined; onChange: (v: string | undefined) => void })
  | (Common & { multiple: true; value: string[] | undefined; onChange: (v: string[] | undefined) => void })

const OTHER_MAX = 200

export function ChoiceInput(props: Props) {
  const { labelledBy, options, allowOther } = props
  const values = props.multiple ? (props.value ?? []) : props.value === undefined ? [] : [props.value]
  const initialOther = values.find((v) => !options.includes(v)) ?? ''
  const [otherOn, setOtherOn] = React.useState(initialOther !== '')
  const [otherText, setOtherText] = React.useState(initialOther)
  const picked = values.filter((v) => options.includes(v))

  // Blank "other" text is not an answer; text equal to an option would be a duplicate.
  const otherValue = (on: boolean, text: string) =>
    on && text.trim() !== '' && !options.includes(text.trim()) ? text.trim() : undefined

  function emitMulti(nextPicked: string[], on: boolean, text: string) {
    if (!props.multiple) return
    const other = otherValue(on, text)
    const ordered = options.filter((o) => nextPicked.includes(o))
    props.onChange(other === undefined ? ordered : [...ordered, other])
  }

  const type = props.multiple ? 'checkbox' : 'radio'
  const inputClass = 'size-5 accent-primary'

  return (
    <div role={props.multiple ? 'group' : 'radiogroup'} aria-labelledby={labelledBy} className="flex flex-col gap-1">
      {options.map((option) => (
        <label key={option} className="flex min-h-10 items-center gap-3 text-base">
          <input
            type={type}
            name={labelledBy}
            className={inputClass}
            checked={picked.includes(option)}
            onChange={(e) => {
              if (props.multiple) {
                emitMulti(e.target.checked ? [...picked, option] : picked.filter((p) => p !== option), otherOn, otherText)
              } else {
                setOtherOn(false)
                props.onChange(option)
              }
            }}
          />
          {option}
        </label>
      ))}
      {allowOther && (
        <div className="flex flex-col gap-2">
          <label className="flex min-h-10 items-center gap-3 text-base">
            <input
              type={type}
              name={labelledBy}
              className={inputClass}
              checked={otherOn}
              onChange={(e) => {
                const on = props.multiple ? e.target.checked : true
                setOtherOn(on)
                if (props.multiple) emitMulti(picked, on, otherText)
                else props.onChange(otherValue(on, otherText))
              }}
            />
            Other
          </label>
          {otherOn && (
            <Input
              aria-label="Your own answer"
              value={otherText}
              maxLength={OTHER_MAX}
              className="h-10"
              onChange={(e) => {
                const text = e.target.value
                setOtherText(text)
                if (props.multiple) emitMulti(picked, true, text)
                else props.onChange(otherValue(true, text))
              }}
            />
          )}
        </div>
      )}
    </div>
  )
}
