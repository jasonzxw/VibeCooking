import { useState } from 'react'
import type { Recipe } from '../data/recipeSchema'
import styles from './PrepView.module.css'

interface PrepViewProps {
  recipe: Recipe
  onBeginCooking: () => void
  onBack: () => void
}

export function PrepView({ recipe, onBeginCooking, onBack }: PrepViewProps) {
  const [checkedNames, setCheckedNames] = useState<Set<string>>(() => new Set())

  const toggleItem = (name: string) => {
    setCheckedNames((prev) => {
      const next = new Set(prev)
      if (next.has(name)) {
        next.delete(name)
      } else {
        next.add(name)
      }
      return next
    })
  }

  return (
    <main className={`${styles.main} fadeIn`}>
      <section className={styles.hero}>
        <img
          src={recipe.coverImage}
          alt={recipe.coverAlt}
          className={styles.thumb}
          width={160}
          height={120}
        />
        <div className={styles.heroMeta}>
          <span className={styles.kicker}>开火前准备</span>
          <h1 className={styles.title}>{recipe.title}</h1>
          <p className={styles.mood}>{recipe.moodLine}</p>
        </div>
      </section>

      <div className={styles.grid}>
        <section className={styles.panel} aria-label="食材与用量">
          <div className={styles.panelHead}>
            <h2 className={styles.panelTitle}>摆上台面</h2>
            <span className={styles.panelHint}>点按可勾选，不强制</span>
          </div>
          <ul className={styles.ingredientList}>
            {recipe.ingredients.map((item) => {
              const checked = checkedNames.has(item.name)
              return (
                <li key={item.name}>
                  <button
                    type="button"
                    aria-pressed={checked}
                    className={`${styles.ingredientBtn} ${checked ? styles.ingredientChecked : ''}`}
                    onClick={() => toggleItem(item.name)}
                  >
                    <span className={styles.checkBox} aria-hidden="true">
                      {checked ? '✓' : ''}
                    </span>
                    <span className={styles.itemBody}>
                      <span className={styles.itemRow}>
                        <span className={styles.itemName}>{item.name}</span>
                        <span className={styles.itemAmount}>{item.amount}</span>
                      </span>
                      {item.note && <span className={styles.itemNote}>{item.note}</span>}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </section>

        <section className={styles.panel} aria-label="预处理提醒">
          <div className={styles.panelHead}>
            <h2 className={styles.panelTitle}>开火前顺手做好</h2>
            <span className={styles.panelHint}>
              {recipe.durationMin} 分钟 · {recipe.cookware}
            </span>
          </div>
          <ol className={styles.prepList}>
            {recipe.prepNotes.map((note, idx) => (
              <li key={note} className={styles.prepItem}>
                <span className={styles.prepNum}>0{idx + 1}</span>
                <span>{note}</span>
              </li>
            ))}
          </ol>
        </section>
      </div>

      <footer className={styles.footer}>
        <div className={styles.footerInner}>
          <button type="button" className={styles.secondaryBtn} onClick={onBack}>
            换一道
          </button>
          <button type="button" className={styles.primaryBtn} onClick={onBeginCooking}>
            备好了，开火 →
          </button>
        </div>
      </footer>
    </main>
  )
}
