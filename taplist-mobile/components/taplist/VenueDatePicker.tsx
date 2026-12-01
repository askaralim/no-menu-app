import DateTimePicker from '@react-native-community/datetimepicker'
import { useState } from 'react'
import { Button, Modal, Platform, View } from 'react-native'

import { palette, spacing } from '@/constants/design'

export type DatePickerProps = {
  date: string
  today: string
  language: 'zh' | 'en'
  onClose: () => void
  onSave: (date: string) => void
}

export function VenueDatePicker({ date, today, language, onClose, onSave }: DatePickerProps) {
  const [selected, setSelected] = useState(new Date((date || today) + 'T12:00:00'))
  function save(value: Date) {
    const parts = [value.getFullYear(), String(value.getMonth() + 1).padStart(2, '0'), String(value.getDate()).padStart(2, '0')]
    onSave(parts.join('-'))
  }
  const picker = (
    <DateTimePicker
      mode="date"
      themeVariant="dark"
      display={Platform.OS === 'ios' ? 'spinner' : 'default'}
      value={selected}
      minimumDate={new Date('1970-01-01T00:00:00')}
      maximumDate={new Date(today + 'T23:59:59')}
      onDismiss={onClose}
      onValueChange={(_, next) => {
        if (Platform.OS === 'android') save(next)
        else setSelected(next)
      }}
    />
  )
  if (Platform.OS === 'android') return picker
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.5)' }}>
        <View style={{ backgroundColor: palette.panel, padding: spacing.lg, paddingBottom: spacing.xxl }}>
          {picker}
          <Button title={language === 'zh' ? '保存日期' : 'Save date'} onPress={() => save(selected)} />
          <Button title={language === 'zh' ? '取消' : 'Cancel'} onPress={onClose} />
        </View>
      </View>
    </Modal>
  )
}
