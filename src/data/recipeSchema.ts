export interface Ingredient {
  name: string
  amount: string
  note?: string
}

export interface CookingStep {
  id: string
  action: string
  heat?: string
  ingredients?: Ingredient[]
  readyWhen: string
  durationSec?: number
  waitNote?: string
  recovery?: string
  nextPreview?: string
  confirmLabel: string
}

export interface Recipe {
  id: string
  version: string
  title: string
  subtitle: string
  moodLine: string
  durationMin: number
  cookware: string
  servings: string
  isFullMeal: boolean
  coverImage: string
  coverAlt: string
  mainIngredients: string[]
  ingredients: Ingredient[]
  prepNotes: string[]
  steps: CookingStep[]
}

export function validateRecipe(recipe: Recipe): Recipe {
  if (!recipe.id.trim()) {
    throw new Error('Recipe id is required')
  }
  if (!recipe.version.trim()) {
    throw new Error(`Recipe "${recipe.id}" must declare a version`)
  }
  if (!recipe.title.trim()) {
    throw new Error(`Recipe "${recipe.id}" must declare a title`)
  }
  if (recipe.steps.length === 0) {
    throw new Error(`Recipe "${recipe.id}" must contain at least one step`)
  }

  const seenStepIds = new Set<string>()
  for (const step of recipe.steps) {
    if (!step.id.trim()) {
      throw new Error(`Recipe "${recipe.id}" has a step without id`)
    }
    if (seenStepIds.has(step.id)) {
      throw new Error(`Recipe "${recipe.id}" has duplicate step id "${step.id}"`)
    }
    seenStepIds.add(step.id)

    if (!step.action.trim()) {
      throw new Error(`Step "${step.id}" in "${recipe.id}" requires action`)
    }
    if (!step.readyWhen.trim()) {
      throw new Error(`Step "${step.id}" in "${recipe.id}" requires readyWhen visual cue`)
    }
    if (!step.confirmLabel.trim()) {
      throw new Error(`Step "${step.id}" in "${recipe.id}" requires confirmLabel`)
    }
    if (step.durationSec !== undefined && (!Number.isFinite(step.durationSec) || step.durationSec <= 0)) {
      throw new Error(`Step "${step.id}" in "${recipe.id}" must have positive durationSec`)
    }
  }

  return recipe
}
