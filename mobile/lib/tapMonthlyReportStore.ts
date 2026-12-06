import type { TapMonthlyReport } from './tapLifecycleApi'
import type { CompleteMonthlyCycle } from './tapMonthlyReport'

export type MonthlyCycleDetailContext = {
  tenantId: string
  tenantName: string
  month: string
  report: TapMonthlyReport
  cycle: CompleteMonthlyCycle
  imageUrl?: string
  onReportRefresh?: (fresh: TapMonthlyReport, notice: string | null) => void
}

let activeContext: MonthlyCycleDetailContext | null = null

export function setMonthlyCycleDetailContext(next: MonthlyCycleDetailContext | null) {
  activeContext = next
}

export function getMonthlyCycleDetailContext(): MonthlyCycleDetailContext | null {
  return activeContext
}
