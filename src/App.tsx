import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { CookView } from './components/CookView'
import { DoneView } from './components/DoneView'
import { PrepView } from './components/PrepView'
import { ProposalView } from './components/ProposalView'
import { TopBar } from './components/TopBar'
import type { Recipe } from './data/recipeSchema'
import { getRecipeById, RECIPES } from './data/recipes'
import {
  acquireSessionLock,
  clearCookingSession,
  createSessionId,
  loadCookingSession,
  saveCookingSession,
  type CookingSession,
  type SessionLockHandle,
} from './lib/sessionStore'
import { createSoundscapeEngine, type SoundScene } from './lib/soundscape'
import {
  cancelTimer,
  createRunningTimer,
  extendTimer,
  getTimerSnapshot,
  markTimerNotified,
  type ActiveTimer,
} from './lib/timer'
import { createWakeLockController, type WakeLockStatus } from './lib/wakeLock'

type Screen = 'proposal' | 'prep' | 'cook' | 'done'

function getInitialRecipeIndex(): number {
  if (typeof window === 'undefined') return 0
  const params = new URLSearchParams(window.location.search)
  const id = params.get('recipe')
  if (!id) return 0
  const idx = RECIPES.findIndex((r) => r.id === id)
  return idx >= 0 ? idx : 0
}

function syncRecipeQueryParam(recipeId: string): void {
  if (typeof window === 'undefined') return
  const url = new URL(window.location.href)
  if (url.searchParams.get('recipe') !== recipeId) {
    url.searchParams.set('recipe', recipeId)
    window.history.replaceState({}, '', url.toString())
  }
}

export function App() {
  const recipeVersionMap = useMemo(
    () =>
      Object.fromEntries(RECIPES.map((recipe) => [recipe.id, recipe.version])) as Record<
        string,
        string
      >,
    [],
  )

  const [recipeIndex, setRecipeIndex] = useState<number>(getInitialRecipeIndex)
  const [screen, setScreen] = useState<Screen>('proposal')
  const [stepIndex, setStepIndex] = useState(0)
  const [sessionId, setSessionId] = useState<string>(() => createSessionId())
  const [startedAt, setStartedAt] = useState<number>(() => Date.now())
  const [elapsedMinutes, setElapsedMinutes] = useState(0)
  const [activeTimer, setActiveTimer] = useState<ActiveTimer | null>(null)
  const [now, setNow] = useState<number>(() => Date.now())
  const [timerMuted, setTimerMuted] = useState(false)

  const [soundScene, setSoundScene] = useState<SoundScene>('silent')
  const [audioError, setAudioError] = useState<string | null>(null)
  const [wakeLockStatus, setWakeLockStatus] = useState<WakeLockStatus>('idle')
  const [tabLockStatus, setTabLockStatus] = useState<
    'acquired' | 'held_by_other' | 'unsupported'
  >('unsupported')
  const [resumableSession, setResumableSession] = useState<CookingSession | null>(null)

  const soundscapeRef = useRef<ReturnType<typeof createSoundscapeEngine> | null>(null)
  if (!soundscapeRef.current) {
    soundscapeRef.current = createSoundscapeEngine()
  }

  const wakeLockRef = useRef<ReturnType<typeof createWakeLockController> | null>(null)
  if (!wakeLockRef.current) {
    wakeLockRef.current = createWakeLockController()
  }

  const lockHandleRef = useRef<SessionLockHandle | null>(null)
  const activeRecipe: Recipe = RECIPES[recipeIndex] ?? RECIPES[0]
  const currentStep = activeRecipe.steps[stepIndex] ?? activeRecipe.steps[0]

  // Check for restorable session on initial mount
  useEffect(() => {
    const saved = loadCookingSession(recipeVersionMap)
    if (saved) {
      setResumableSession(saved)
    }
  }, [recipeVersionMap])

  // Keep document.title and shareable ?recipe= URL in sync
  useEffect(() => {
    document.title = `${activeRecipe.title} · Vibe Cooking`
    syncRecipeQueryParam(activeRecipe.id)
  }, [activeRecipe.id, activeRecipe.title])

  // Subscribe to Wake Lock status changes
  useEffect(() => {
    const controller = wakeLockRef.current!
    const unsubscribe = controller.onStatusChange(setWakeLockStatus)
    return () => {
      unsubscribe()
      void controller.release()
    }
  }, [])

  // Manage Screen Wake Lock during active cooking & re-acquire on visibility return
  useEffect(() => {
    const controller = wakeLockRef.current!
    if (screen !== 'cook') {
      void controller.release()
      return
    }

    void controller.acquire()

    const handleVisibility = () => {
      setNow(Date.now())
      if (document.visibilityState === 'visible') {
        void controller.acquire()
      }
    }

    document.addEventListener('visibilitychange', handleVisibility)
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  }, [screen])

  // Acquire exclusive Web Lock for active cook session
  const claimSessionLock = useCallback(async (id: string) => {
    lockHandleRef.current?.release()
    const handle = await acquireSessionLock(id)
    lockHandleRef.current = handle
    setTabLockStatus(handle.status)
  }, [])

  useEffect(() => {
    if (screen !== 'cook') {
      lockHandleRef.current?.release()
      lockHandleRef.current = null
      return
    }
    void claimSessionLock(sessionId)
    return () => {
      lockHandleRef.current?.release()
      lockHandleRef.current = null
    }
  }, [claimSessionLock, screen, sessionId])

  // Persist active prep/cook session snapshot into sessionStorage
  useEffect(() => {
    if (screen !== 'prep' && screen !== 'cook') return
    saveCookingSession({
      sessionId,
      recipeId: activeRecipe.id,
      recipeVersion: activeRecipe.version,
      phase: screen,
      stepId: currentStep.id,
      startedAt,
      timer: activeTimer,
    })
  }, [activeRecipe.id, activeRecipe.version, activeTimer, currentStep.id, screen, sessionId, startedAt])

  // Tick display clock while a step timer is active (deadline-driven)
  useEffect(() => {
    if (!activeTimer || activeTimer.status === 'cancelled') return

    setNow(Date.now())
    const interval = window.setInterval(() => {
      setNow(Date.now())
    }, 250)

    return () => window.clearInterval(interval)
  }, [activeTimer])

  // Fire oscillator chime once when active timer expires
  useEffect(() => {
    if (!activeTimer || activeTimer.status !== 'running') return
    const snapshot = getTimerSnapshot(activeTimer, now)
    if (!snapshot.shouldNotify) return

    setActiveTimer((prev) => (prev && prev.id === activeTimer.id ? markTimerNotified(prev) : prev))

    if (tabLockStatus === 'held_by_other' || timerMuted) {
      return
    }

    void soundscapeRef.current!.playTimerChime().then((ok) => {
      if (!ok) {
        setAudioError('当前浏览器限制了提示音，已自动切换为仅视觉提醒。')
      }
    })
  }, [activeTimer, now, tabLockStatus, timerMuted])

  const handleSelectSoundScene = async (scene: SoundScene) => {
    setAudioError(null)
    const ok = await soundscapeRef.current!.setScene(scene)
    if (!ok && scene !== 'silent') {
      setAudioError('音频未能启动，已保持静音。不影响正常做饭。')
      setSoundScene('silent')
      return
    }
    setSoundScene(scene)
  }

  const handleStartPrep = (recipe: Recipe) => {
    const idx = RECIPES.findIndex((r) => r.id === recipe.id)
    if (idx >= 0) setRecipeIndex(idx)
    setStepIndex(0)
    setActiveTimer(null)
    setSessionId(createSessionId())
    setStartedAt(Date.now())
    setResumableSession(null)
    setScreen('prep')
  }

  const handleResumeSession = () => {
    if (!resumableSession) return
    const idx = RECIPES.findIndex((r) => r.id === resumableSession.recipeId)
    if (idx < 0) {
      clearCookingSession()
      setResumableSession(null)
      return
    }
    const targetRecipe = RECIPES[idx]
    const foundStepIdx = targetRecipe.steps.findIndex((s) => s.id === resumableSession.stepId)

    // P0-2: If restored timer already expired before refresh, show overtime without replaying chime
    let restoredTimer = resumableSession.timer
    if (restoredTimer && restoredTimer.status === 'running' && restoredTimer.deadline <= Date.now()) {
      restoredTimer = markTimerNotified(restoredTimer)
    }

    setRecipeIndex(idx)
    setSessionId(resumableSession.sessionId)
    setStartedAt(resumableSession.startedAt)
    setStepIndex(foundStepIdx >= 0 ? foundStepIdx : 0)
    setActiveTimer(restoredTimer)
    setNow(Date.now())
    setScreen(resumableSession.phase)
    setResumableSession(null)
  }

  const handleDiscardSession = () => {
    clearCookingSession()
    setResumableSession(null)
  }

  const handleBeginCooking = () => {
    setStepIndex(0)
    setActiveTimer(null)
    setStartedAt(Date.now())
    setScreen('cook')
  }

  const handleStartTimer = (durationSec: number) => {
    // P0-1: Unlock audio synchronously within user click gesture if sound chime is enabled
    if (!timerMuted) {
      void soundscapeRef.current!.unlockAudio().then((ok) => {
        if (!ok) {
          setAudioError('音频未能初始化，已切换为仅视觉提醒。')
        }
      })
    }
    const currentNow = Date.now()
    setNow(currentNow)
    setActiveTimer(createRunningTimer(currentStep.id, durationSec, currentNow))
  }

  const handleExtendTimer = (extraSec: number) => {
    if (!activeTimer) return
    if (!timerMuted) {
      void soundscapeRef.current!.unlockAudio()
    }
    const currentNow = Date.now()
    setNow(currentNow)
    setActiveTimer(extendTimer(activeTimer, extraSec, currentNow))
  }

  const handleConfirmStep = () => {
    // P0-2: Advancing early immediately cancels any active timer on the current step
    if (activeTimer && activeTimer.status === 'running') {
      setActiveTimer(cancelTimer(activeTimer))
    } else {
      setActiveTimer(null)
    }

    if (stepIndex < activeRecipe.steps.length - 1) {
      setStepIndex((prev) => prev + 1)
      return
    }

    // Complete dish: fade out ambient rain gently, release wake lock, clear session
    const mins = Math.max(1, Math.round((Date.now() - startedAt) / 60_000))
    setElapsedMinutes(mins)
    soundscapeRef.current!.fadeOutAndStop(1.6)
    setSoundScene('silent')
    clearCookingSession()
    setActiveTimer(null)
    setScreen('done')
  }

  const handlePrevStep = () => {
    if (stepIndex === 0) {
      setScreen('prep')
      return
    }
    // Reviewing previous step does not auto-restart any timer
    if (activeTimer && activeTimer.status === 'running') {
      setActiveTimer(cancelTimer(activeTimer))
    }
    setStepIndex((prev) => Math.max(0, prev - 1))
  }

  const handleReturnProposal = () => {
    if (activeTimer && activeTimer.status === 'running') {
      setActiveTimer(cancelTimer(activeTimer))
    }
    clearCookingSession()
    setActiveTimer(null)
    setStepIndex(0)
    setScreen('proposal')
  }

  const handleTakeOverTab = () => {
    const freshSessionId = createSessionId()
    setSessionId(freshSessionId)
    void claimSessionLock(freshSessionId)
  }

  const stepCounterLabel =
    screen === 'cook'
      ? `${String(stepIndex + 1).padStart(2, '0')} / ${String(activeRecipe.steps.length).padStart(2, '0')}`
      : undefined

  const resumableTitle = resumableSession
    ? getRecipeById(resumableSession.recipeId)?.title ?? null
    : null

  return (
    <>
      <TopBar
        leftLabel={stepCounterLabel}
        onBack={
          screen === 'prep'
            ? handleReturnProposal
            : screen === 'cook'
              ? () => setScreen('prep')
              : undefined
        }
        backLabel={screen === 'cook' ? '备料' : '提案'}
        soundScene={soundScene}
        onSelectSoundScene={handleSelectSoundScene}
        audioError={audioError}
      />

      {screen === 'proposal' && (
        <ProposalView
          recipe={activeRecipe}
          allRecipes={RECIPES}
          nextRecipe={RECIPES[(recipeIndex + 1) % RECIPES.length]}
          onStartPrep={handleStartPrep}
          onSelectRecipe={(target) => {
            const idx = RECIPES.findIndex((r) => r.id === target.id)
            if (idx >= 0) setRecipeIndex(idx)
          }}
          resumableRecipeTitle={resumableTitle}
          onResumeSession={handleResumeSession}
          onDiscardSession={handleDiscardSession}
        />
      )}

      {screen === 'prep' && (
        <PrepView
          recipe={activeRecipe}
          onBeginCooking={handleBeginCooking}
          onBack={handleReturnProposal}
        />
      )}

      {screen === 'cook' && (
        <CookView
          recipeTitle={activeRecipe.title}
          step={currentStep}
          stepIndex={stepIndex}
          totalSteps={activeRecipe.steps.length}
          activeTimer={activeTimer}
          now={now}
          timerMuted={timerMuted}
          onToggleTimerMuted={() => setTimerMuted((prev) => !prev)}
          onStartTimer={handleStartTimer}
          onExtendTimer={handleExtendTimer}
          onPrevStep={handlePrevStep}
          onConfirmStep={handleConfirmStep}
          wakeLockStatus={wakeLockStatus}
          tabLockStatus={tabLockStatus}
          onTakeOverTab={handleTakeOverTab}
          audioNotice={audioError}
        />
      )}

      {screen === 'done' && (
        <DoneView
          recipe={activeRecipe}
          elapsedMinutes={elapsedMinutes}
          onCookAnother={handleReturnProposal}
        />
      )}
    </>
  )
}
