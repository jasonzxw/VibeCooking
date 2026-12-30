import { useEffect, useState } from 'react'
import type { CookingStep } from '../data/recipeSchema'
import {
  formatMMSS,
  getTimerSnapshot,
  type ActiveTimer,
} from '../lib/timer'
import type { WakeLockStatus } from '../lib/wakeLock'
import styles from './CookView.module.css'

interface CookViewProps {
  recipeTitle: string
  step: CookingStep
  stepIndex: number
  totalSteps: number
  activeTimer: ActiveTimer | null
  now: number
  timerMuted: boolean
  onToggleTimerMuted: () => void
  onStartTimer: (durationSec: number) => void
  onExtendTimer: (extraSec: number) => void
  onPrevStep: () => void
  onConfirmStep: () => void
  wakeLockStatus: WakeLockStatus
  tabLockStatus: 'acquired' | 'held_by_other' | 'unsupported'
  onTakeOverTab: () => void
  audioNotice?: string | null
}

function wakeLockLabel(status: WakeLockStatus): string {
  if (status === 'active') return '屏幕已常亮'
  if (status === 'failed') return '常亮未生效，留意系统息屏'
  if (status === 'unsupported') return '此浏览器不支持防息屏'
  return '常亮待命'
}

export function CookView({
  recipeTitle,
  step,
  stepIndex,
  totalSteps,
  activeTimer,
  now,
  timerMuted,
  onToggleTimerMuted,
  onStartTimer,
  onExtendTimer,
  onPrevStep,
  onConfirmStep,
  wakeLockStatus,
  tabLockStatus,
  onTakeOverTab,
  audioNotice,
}: CookViewProps) {
  const [recoveryOpen, setRecoveryOpen] = useState(false)

  useEffect(() => {
    setRecoveryOpen(false)
  }, [step.id])

  const stepTimer =
    activeTimer && activeTimer.stepId === step.id && activeTimer.status !== 'cancelled'
      ? activeTimer
      : null

  const snapshot = stepTimer ? getTimerSnapshot(stepTimer, now) : null
  const isWaitingPhase = Boolean(stepTimer && snapshot)
  const isLastStep = stepIndex === totalSteps - 1

  return (
    <main className={`${styles.main} fadeIn`}>
      <div className={styles.statusBar}>
        <div className={styles.statusLeft}>
          <span className={styles.dishName}>{recipeTitle}</span>
          {step.heat && <span className={styles.heatBadge}>{step.heat}</span>}
        </div>
        <span
          className={`${styles.wakeBadge} ${
            wakeLockStatus === 'active' ? styles.wakeActive : styles.wakeMuted
          }`}
        >
          <span className={styles.wakeDot} aria-hidden="true" />
          {wakeLockLabel(wakeLockStatus)}
        </span>
      </div>

      {tabLockStatus === 'held_by_other' && (
        <div className={styles.tabBanner} role="status">
          <span>另一个标签页正在负责本次计时提醒。</span>
          <button type="button" className={styles.takeOverBtn} onClick={onTakeOverTab}>
            由此页接管
          </button>
        </div>
      )}

      <section className={styles.stage} aria-live="polite">
        <h1 className={styles.action}>{step.action}</h1>

        {step.ingredients && step.ingredients.length > 0 && (
          <ul className={styles.stepIngredients} aria-label="本步用量">
            {step.ingredients.map((item) => (
              <li key={`${item.name}-${item.amount}`} className={styles.ingPill}>
                <span>{item.name}</span>
                <span className={styles.ingAmount}>{item.amount}</span>
              </li>
            ))}
          </ul>
        )}

        <p className={styles.readyWhen}>{step.readyWhen}</p>

        {step.durationSec && (
          <div
            className={`${styles.timerPanel} ${
              snapshot?.isExpired ? styles.timerExpired : ''
            }`}
          >
            {!isWaitingPhase ? (
              <div className={styles.timerIdle}>
                <button
                  type="button"
                  className={styles.startTimerBtn}
                  onClick={() => onStartTimer(step.durationSec!)}
                >
                  <span>
                    开始计时 · {formatMMSS(step.durationSec * 1000)}
                  </span>
                  <span className={styles.startTimerSub}>
                    {timerMuted ? '静音计时（仅视觉提示）' : '到点温和响铃'}
                  </span>
                </button>

                <button
                  type="button"
                  className={styles.muteToggle}
                  aria-pressed={timerMuted}
                  onClick={onToggleTimerMuted}
                >
                  {timerMuted ? '已设为静音计时 · 切换为响铃' : '改用静音计时'}
                </button>
              </div>
            ) : (
              <div className={styles.timerRunning}>
                <div className={styles.clockRow}>
                  <span className={styles.clock}>
                    {snapshot!.isExpired ? '00:00' : formatMMSS(snapshot!.remainingMs)}
                  </span>
                  {snapshot!.isExpired && (
                    <span className={styles.expiredPill}>
                      {snapshot!.overtimeSec > 0
                        ? `已到时间 · 超过 ${snapshot!.overtimeSec} 秒`
                        : '已到时间'}
                    </span>
                  )}
                </div>

                <div
                  className={styles.progressTrack}
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(snapshot!.progress * 100)}
                >
                  <div
                    className={`${styles.progressFill} ${
                      snapshot!.isExpired ? styles.progressDone : ''
                    }`}
                    style={{ width: `${Math.round(snapshot!.progress * 100)}%` }}
                  />
                </div>

                {step.waitNote && <p className={styles.waitNote}>{step.waitNote}</p>}

                <div className={styles.timerMetaRow}>
                  <button
                    type="button"
                    className={styles.extendBtn}
                    onClick={() => onExtendTimer(30)}
                  >
                    + 再等 30 秒
                  </button>
                  <button
                    type="button"
                    className={styles.muteInlineBtn}
                    aria-pressed={timerMuted}
                    onClick={onToggleTimerMuted}
                  >
                    {timerMuted ? '仅视觉提示' : '到点响铃'}
                  </button>
                </div>

                <p className={styles.boundaryNote}>
                  {audioNotice
                    ? audioNotice
                    : '保持本页在前台以确保到点响铃；长时间离开建议另设系统计时器。'}
                </p>
              </div>
            )}
          </div>
        )}

        {step.recovery && (
          <div className={styles.recoveryBox}>
            <button
              type="button"
              className={styles.recoveryTrigger}
              aria-expanded={recoveryOpen}
              onClick={() => setRecoveryOpen((prev) => !prev)}
            >
              <span>如果遇到状况？</span>
              <span aria-hidden="true">{recoveryOpen ? '−' : '+'}</span>
            </button>
            {recoveryOpen && <p className={styles.recoveryText}>{step.recovery}</p>}
          </div>
        )}

        {step.nextPreview && (
          <p className={styles.nextPreview}>下一步：{step.nextPreview}</p>
        )}
      </section>

      <footer className={styles.footer}>
        <div className={styles.footerInner}>
          <button
            type="button"
            className={styles.prevBtn}
            onClick={onPrevStep}
            aria-label={stepIndex === 0 ? '返回备料' : '上一步'}
          >
            {stepIndex === 0 ? '看备料' : '上一步'}
          </button>
          <button
            type="button"
            className={`${styles.confirmBtn} ${isLastStep ? styles.confirmFinal : ''}`}
            onClick={onConfirmStep}
          >
            {step.confirmLabel} →
          </button>
        </div>
      </footer>
    </main>
  )
}
