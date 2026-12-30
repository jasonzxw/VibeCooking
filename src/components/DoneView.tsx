import { useState } from 'react'
import type { Recipe } from '../data/recipeSchema'
import styles from './DoneView.module.css'

interface DoneViewProps {
  recipe: Recipe
  elapsedMinutes: number
  onCookAnother: () => void
}

export function DoneView({ recipe, elapsedMinutes, onCookAnother }: DoneViewProps) {
  const [copied, setCopied] = useState(false)

  const handleCopyLink = async () => {
    try {
      const url = new URL(window.location.href)
      url.searchParams.set('recipe', recipe.id)
      await navigator.clipboard.writeText(url.toString())
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2200)
    } catch {
      setCopied(false)
    }
  }

  return (
    <main className={`${styles.main} fadeIn`}>
      <div className={styles.center}>
        <div className={styles.mark} aria-hidden="true" />
        <h1 className={styles.headline}>做好了。趁热吃吧。</h1>
        <p className={styles.meta}>
          {recipe.title}
          {elapsedMinutes > 0 ? ` · 约 ${elapsedMinutes} 分钟` : ''}
        </p>

        <div className={styles.links}>
          <button type="button" className={styles.textLink} onClick={onCookAnother}>
            再做一道
          </button>
          <span className={styles.dot} aria-hidden="true">·</span>
          <button type="button" className={styles.textLink} onClick={handleCopyLink}>
            {copied ? '链接已复制' : '复制这道菜链接'}
          </button>
        </div>
      </div>
    </main>
  )
}
