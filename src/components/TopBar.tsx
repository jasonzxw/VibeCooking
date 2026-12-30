import { useEffect, useRef, useState } from 'react'
import type { SoundScene } from '../lib/soundscape'
import styles from './TopBar.module.css'

interface TopBarProps {
  leftLabel?: string
  onBack?: () => void
  backLabel?: string
  soundScene: SoundScene
  onSelectSoundScene: (scene: SoundScene) => void
  audioError?: string | null
}

const SCENE_OPTIONS: Array<{
  id: SoundScene
  label: string
  hint: string
}> = [
  { id: 'rain', label: '窗外有雨', hint: '柔和连续雨声' },
  { id: 'bistro', label: '安静小馆', hint: '极轻暖调室内底噪' },
  { id: 'silent', label: '安静', hint: '关闭背景音（保留计时提示）' },
]

function sceneDisplayLabel(scene: SoundScene): string {
  if (scene === 'rain') return '窗外有雨'
  if (scene === 'bistro') return '安静小馆'
  return '声音'
}

export function TopBar({
  leftLabel,
  onBack,
  backLabel = '返回',
  soundScene,
  onSelectSoundScene,
  audioError,
}: TopBarProps) {
  const [menuOpen, setMenuOpen] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!menuOpen) return
    const handleOutside = (event: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) {
        setMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', handleOutside)
    return () => document.removeEventListener('mousedown', handleOutside)
  }, [menuOpen])

  return (
    <header className={styles.header}>
      <div className={styles.inner}>
        <div className={styles.left}>
          {onBack ? (
            <button type="button" className={styles.backBtn} onClick={onBack}>
              <span aria-hidden="true">←</span>
              <span>{backLabel}</span>
            </button>
          ) : (
            <span className={styles.brand}>Vibe Cooking</span>
          )}
          {leftLabel && <span className={styles.stepPill}>{leftLabel}</span>}
        </div>

        <div className={styles.soundWrap} ref={wrapRef}>
          <button
            type="button"
            className={`${styles.soundTrigger} ${soundScene !== 'silent' ? styles.soundActive : ''}`}
            aria-expanded={menuOpen}
            aria-haspopup="menu"
            onClick={() => setMenuOpen((prev) => !prev)}
          >
            <span className={styles.soundDot} aria-hidden="true" />
            <span>{sceneDisplayLabel(soundScene)}</span>
          </button>

          {menuOpen && (
            <div className={styles.popover} role="menu" aria-label="厨房声景">
              <div className={styles.popoverHeader}>厨房声景</div>
              {SCENE_OPTIONS.map((option) => {
                const selected = soundScene === option.id
                return (
                  <button
                    key={option.id}
                    type="button"
                    role="menuitemradio"
                    aria-checked={selected}
                    className={`${styles.option} ${selected ? styles.optionSelected : ''}`}
                    onClick={() => {
                      onSelectSoundScene(option.id)
                      setMenuOpen(false)
                    }}
                  >
                    <span className={styles.optionRow}>
                      <span className={styles.optionLabel}>{option.label}</span>
                      {selected && <span className={styles.checkMark}>已开启</span>}
                    </span>
                    <span className={styles.optionHint}>{option.hint}</span>
                  </button>
                )
              })}
              {audioError && <p className={styles.audioError}>{audioError}</p>}
            </div>
          )}
        </div>
      </div>
    </header>
  )
}
