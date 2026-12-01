import { useState } from 'react'
import type { DatePickerProps } from './VenueDatePicker'

export function VenueDatePicker({ date, today, language, onClose, onSave }: DatePickerProps) {
  const [value, setValue] = useState(date)
  return (
    <div>
      <input type="date" aria-label={language === 'zh' ? '记录日期' : 'Record date'} min="1970-01-01" max={today} value={value} onChange={event => setValue(event.target.value)} />
      <button disabled={!value || value < '1970-01-01' || value > today} onClick={() => onSave(value)}>{language === 'zh' ? '保存' : 'Save'}</button>
      <button onClick={onClose}>{language === 'zh' ? '取消' : 'Cancel'}</button>
    </div>
  )
}
