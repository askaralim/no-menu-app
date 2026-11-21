import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import FontAwesome from '@expo/vector-icons/FontAwesome'
import { useEffect, useState } from 'react'
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native'

import { palette, spacing, typography } from '@/constants/design'
import { trackEvent } from '@/lib/analytics'
import { getMyDrinkState, lightMyDrink, removeMyDrinkVenue } from '@/lib/api/drinkLog'
import { ensureDrinkLogSession } from '@/lib/drinkLogAuth'
import type { LightDrinkResult } from '@/lib/types'
import { tr, useLanguage } from '@/lib/i18n'

type Props = {
  drinkId: string
  tenantId: string
}

export function useDrinkLightController({ drinkId, tenantId }: Props) {
  const { language } = useLanguage()
  const queryClient = useQueryClient()
  const [message, setMessage] = useState<string | null>(null)
  const [showUndo, setShowUndo] = useState(false)
  const [lastResult, setLastResult] = useState<LightDrinkResult | null>(null)

  const stateQuery = useQuery({
    queryKey: ['drink-log', 'state', drinkId],
    queryFn: () => getMyDrinkState(drinkId),
    enabled: Boolean(drinkId),
  })
  const state = stateQuery.data

  useEffect(() => {
    if (!showUndo) return
    const timer = setTimeout(() => setShowUndo(false), 5000)
    return () => clearTimeout(timer)
  }, [showUndo])

  const lightMutation = useMutation({
    mutationFn: async () => {
      trackEvent('drink_light_started')
      const session = await ensureDrinkLogSession()
      queryClient.setQueryData(['drink-log', 'session'], session)
      return lightMyDrink(drinkId)
    },
    onMutate: () => setMessage(null),
    onSuccess: (result) => {
      queryClient.setQueryData(['drink-log', 'state', drinkId], result)
      void queryClient.invalidateQueries({ queryKey: ['drink-log', 'history'] })
      void queryClient.invalidateQueries({ queryKey: ['drink-log', 'summary'] })
      void queryClient.invalidateQueries({ queryKey: ['drink-log', 'insights'] })
      void queryClient.invalidateQueries({ queryKey: ['drink-log', 'states'] })
      setShowUndo(result.created_venue)
      setLastResult(result.created_venue ? result : null)
      setMessage(null)
      trackEvent('drink_light_succeeded', {
        tenant_id: tenantId,
        created_drink: result.created_light,
        created_venue: result.created_venue,
      })
      if (!result.created_light && result.created_venue) trackEvent('drink_venue_added')
    },
    onError: () => {
      setMessage(tr(language, '暂时无法保存记录，请检查网络后重试', 'Unable to save this record. Please try again.'))
      trackEvent('drink_light_failed')
    },
  })

  const undoMutation = useMutation({
    mutationFn: async () => {
      if (!state?.light_id) return null
      return removeMyDrinkVenue(state.light_id, tenantId)
    },
    onSuccess: () => {
      setShowUndo(false)
      setLastResult(null)
      setMessage(null)
      void queryClient.invalidateQueries({ queryKey: ['drink-log'] })
      void stateQuery.refetch()
    },
  })

  const buttonLabel = state?.is_current_venue_lit
    ? tr(language, '已记录', 'Tapped')
    : state?.is_lit
      ? tr(language, '记录此店', 'Tap here')
      : tr(language, '记一杯', 'Tap it')
  return {
    state,
    buttonLabel,
    message,
    showUndo,
    lightMutation,
    undoMutation,
    lastResult,
    clearLastResult: () => setLastResult(null),
  }
}

type Controller = ReturnType<typeof useDrinkLightController>

export function DrinkLightAction({
  controller,
  onOpenHistory,
}: {
  controller: Controller
  onOpenHistory?: () => void
}) {
  const { language } = useLanguage()
  const { state, buttonLabel, showUndo, lightMutation, undoMutation } = controller

  if (state?.is_current_venue_lit && state.light_id && onOpenHistory) {
    return (
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={tr(language, '查看 TAP 记录', 'View TAP history')}
        hitSlop={{ top: 7, bottom: 7, left: 4, right: 4 }}
        onPress={onOpenHistory}
        style={({ pressed }) => [styles.historyButton, pressed && styles.buttonPressed]}>
        <FontAwesome name="check-circle-o" size={11} color={palette.amber} />
        <Text style={styles.historyButtonText}>{tr(language, '已记录', 'Tapped')}</Text>
        <FontAwesome name="angle-right" size={11} color={palette.faint} />
      </Pressable>
    )
  }

  return (
    <View style={styles.action}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={buttonLabel}
        hitSlop={{ top: 7, bottom: 7, left: 4, right: 4 }}
        disabled={state?.is_current_venue_lit || lightMutation.isPending}
        onPress={() => lightMutation.mutate()}
        style={({ pressed }) => [styles.button, state?.is_current_venue_lit && styles.buttonComplete, pressed && styles.buttonPressed]}>
        {lightMutation.isPending ? (
          <ActivityIndicator size="small" color={palette.amber} />
        ) : (
          <FontAwesome
            name={state?.is_current_venue_lit ? 'check' : 'lightbulb-o'}
            size={12}
            color={state?.is_current_venue_lit ? palette.faint : palette.amber}
          />
        )}
        <Text style={[styles.buttonText, state?.is_current_venue_lit && styles.completeText]}>{buttonLabel}</Text>
      </Pressable>
      {showUndo && state?.light_id ? (
        <View style={styles.stateRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={tr(language, '撤销刚才的记录', 'Undo the latest record')}
            disabled={undoMutation.isPending}
            hitSlop={10}
            onPress={() => undoMutation.mutate()}
            style={styles.undoButton}>
            <Text style={styles.undo}>{undoMutation.isPending ? tr(language, '撤销中', 'Undoing') : tr(language, '撤销', 'Undo')}</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  )
}

export function DrinkLightFeedback({ controller }: { controller: Controller }) {
  const { message } = controller

  if (!message) return null

  return (
    <View style={styles.feedback}>
      <Text style={styles.message}>{message}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  action: {
    alignItems: 'center',
    gap: spacing.xxs,
    flexShrink: 0,
  },
  button: {
    minWidth: 68,
    height: 30,
    paddingHorizontal: 8,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: palette.goldMuted,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 4,
    backgroundColor: 'rgba(211,154,69,0.08)',
  },
  buttonComplete: {
    borderColor: palette.line,
  },
  buttonPressed: { opacity: 0.82 },
  historyButton: {
    minWidth: 68,
    height: 30,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: 'rgba(211,154,69,0.24)',
    backgroundColor: 'rgba(211,154,69,0.035)',
    paddingHorizontal: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  historyButtonText: {
    ...typography.caption,
    color: palette.tungsten,
    fontSize: 11,
  },
  buttonText: { ...typography.micro, color: palette.amber, fontSize: 11 },
  completeText: { color: palette.faint },
  stateRow: { minHeight: 28, flexDirection: 'row', alignItems: 'center', gap: spacing.xxs },
  undoButton: { minHeight: 28, minWidth: 28, alignItems: 'center', justifyContent: 'center' },
  feedback: { marginTop: spacing.md },
  message: { ...typography.caption, color: palette.muted },
  undo: { ...typography.caption, color: palette.amber },
})
