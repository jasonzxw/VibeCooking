import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import type { Recipe } from '../data/recipeSchema'
import styles from './ProposalView.module.css'

interface ProposalViewProps {
  recipe: Recipe
  allRecipes: readonly Recipe[]
  nextRecipe: Recipe
  onStartPrep: (recipe: Recipe) => void
  onSelectRecipe: (recipe: Recipe) => void
  resumableRecipeTitle?: string | null
  onResumeSession?: () => void
  onDiscardSession?: () => void
}

function prefersReducedMotion() {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}

function getGreeting(): string {
  const hour = new Date().getHours()
  if (hour >= 5 && hour < 11) return '早上好，慢慢做顿热的。'
  if (hour >= 11 && hour < 17) return '午后好，今晚吃点热的。'
  return '晚上好，今晚吃点热的。'
}

export function ProposalView({
  recipe,
  allRecipes,
  nextRecipe,
  onStartPrep,
  onSelectRecipe,
  resumableRecipeTitle,
  onResumeSession,
  onDiscardSession,
}: ProposalViewProps) {
  const [showAll, setShowAll] = useState(false)
  const [turnFrom, setTurnFrom] = useState<Recipe | null>(null)
  const toggleButton = useRef<HTMLButtonElement>(null)
  const nextCover = useRef<HTMLImageElement | null>(null)

  // Warm just the next photo. Leaving the proposal invalidates any pending decode.
  useEffect(() => {
    if (showAll) return
    const image = new Image()
    image.fetchPriority = 'low'
    image.src = nextRecipe.coverImage
    nextCover.current = image
    return () => {
      nextCover.current = null
    }
  }, [nextRecipe, showAll])

  async function turnPage() {
    const image = nextCover.current
    if (!image) return
    let animate = !prefersReducedMotion()
    if (image.decode) {
      try {
        await image.decode()
      } catch {
        // Fall back to the browser's normal image loading if decoding is unavailable.
        animate = false
      }
    }
    // A second click or the catalog may have already consumed this request.
    if (nextCover.current !== image) return
    nextCover.current = null
    setTurnFrom(animate ? recipe : null)
    onSelectRecipe(nextRecipe)
  }

  function switchCatalog(open: boolean, selected?: Recipe) {
    nextCover.current = null
    setTurnFrom(null)

    // Mark a newly chosen thumbnail before the browser captures the outgoing list.
    if (selected) flushSync(() => onSelectRecipe(selected))

    const update = () => {
      flushSync(() => setShowAll(open))
      toggleButton.current?.focus({ preventScroll: true })
    }

    if (!document.startViewTransition || prefersReducedMotion()) {
      update()
      return
    }

    document.startViewTransition(update)
  }

  if (showAll) {
    return (
      <main className={styles.main}>
        <section className={styles.catalog} aria-label="全部料理">
          <div className={styles.catalogHeader}>
            <h1>全部料理</h1>
            <button
              ref={toggleButton}
              type="button"
              className={styles.textBtn}
              onClick={() => switchCatalog(false)}
            >
              收起料理
            </button>
          </div>
          {allRecipes.map((item) => {
            const active = item.id === recipe.id
            return (
              <button
                key={item.id}
                type="button"
                className={`${styles.catalogCard} ${active ? styles.catalogCardActive : ''}`}
                onClick={() => switchCatalog(false, item)}
              >
                <img
                  src={item.coverImage}
                  alt={item.coverAlt}
                  className={styles.catalogThumb}
                  width={136}
                  height={102}
                />
                <span className={styles.catalogBody}>
                  <span className={styles.catalogTop}>
                    <span className={styles.catalogTitle}>{item.title}</span>
                    <span className={styles.catalogTag}>
                      {item.durationMin} 分钟 · {item.cookware}
                    </span>
                  </span>
                  <span className={styles.catalogSub}>
                    {item.isFullMeal ? '独立正餐 · ' : '快手暖菜 · '}
                    {item.mainIngredients.join(' / ')}
                  </span>
                </span>
              </button>
            )
          })}
        </section>
      </main>
    )
  }

  return (
    <main className={styles.main}>
      {resumableRecipeTitle && onResumeSession ? (
        <div className={styles.resumeBanner} role="region" aria-label="未完成的烹饪">
          <div className={styles.resumeText}>
            上次做到一半：<strong>{resumableRecipeTitle}</strong>
          </div>
          <div className={styles.resumeActions}>
            <button type="button" className={styles.resumeBtn} onClick={onResumeSession}>
              继续做完
            </button>
            {onDiscardSession && (
              <button type="button" className={styles.discardBtn} onClick={onDiscardSession}>
                忽略
              </button>
            )}
          </div>
        </div>
      ) : (
        <p className={styles.greeting}>{getGreeting()}</p>
      )}

      <article className={styles.proposal} data-turning={turnFrom ? true : undefined}>
        <div className={styles.mediaFrame}>
          <div className={styles.photoStack}>
            <img
              className={styles.coverImg}
              src={recipe.coverImage}
              alt={recipe.coverAlt}
              width={1120}
              height={840}
            />
            {turnFrom && (
              <div
                key={turnFrom.id}
                aria-hidden="true"
                className={styles.page}
                onAnimationEnd={(event) => {
                  if (event.target === event.currentTarget) setTurnFrom(null)
                }}
              >
                <img src={turnFrom.coverImage} alt="" />
              </div>
            )}
          </div>
        </div>

        <div className={styles.metaBlock} aria-live="polite" aria-atomic="true">
          {turnFrom && <RecipeDetails key={turnFrom.id} recipe={turnFrom} leaving />}
          <RecipeDetails key={recipe.id} recipe={recipe} />
        </div>

        <div className={styles.actions}>
          <button
            type="button"
            className={styles.primaryCta}
            onClick={() => onStartPrep(recipe)}
          >
            开始做饭
          </button>

          <div className={styles.secondaryRow}>
            <button type="button" className={styles.textBtn} onClick={turnPage}>
              换一道 ↻
            </button>
            <span className={styles.divider} aria-hidden="true">·</span>
            <button
              ref={toggleButton}
              type="button"
              className={styles.textBtn}
              onClick={() => switchCatalog(true)}
            >
              全部料理（{allRecipes.length}）
            </button>
          </div>
        </div>
      </article>
    </main>
  )
}

function RecipeDetails({ recipe, leaving }: { recipe: Recipe; leaving?: boolean }) {
  return (
    <div aria-hidden={leaving} className={leaving ? styles.previous : styles.current}>
      <div className={styles.eyebrow}>
        {recipe.isFullMeal ? '独立正餐' : '快手暖菜'}
      </div>
      <h1 className={styles.title}>{recipe.title}</h1>

      <p className={styles.facts}>
        <span>{recipe.durationMin} 分钟</span>
        <span className={styles.sep} aria-hidden="true">·</span>
        <span>{recipe.cookware}</span>
        <span className={styles.sep} aria-hidden="true">·</span>
        <span>{recipe.servings}</span>
      </p>

      <p className={styles.ingredientsLine}>
        {recipe.mainIngredients.join(' / ')}
      </p>

      <p className={styles.subtitle}>{recipe.subtitle}</p>
    </div>
  )
}
