import { describe, expect, it } from 'vitest'
import { validateRecipe, type Recipe } from './recipeSchema'
import { RECIPES } from './recipes'

describe('recipeSchema', () => {
  it('validates all 6 curated V1 recipes including at least 4 standalone meals', () => {
    expect(RECIPES.length).toBe(6)
    const ids = RECIPES.map((r) => r.id)
    expect(ids).toEqual([
      'tomato-egg-udon',
      'butter-mushrooms',
      'creamy-mushroom-pasta',
      'onion-egg-donburi',
      'japanese-curry-rice',
      'banana-french-toast',
    ])

    const fullMeals = RECIPES.filter((r) => r.isFullMeal)
    expect(fullMeals.length).toBeGreaterThanOrEqual(4)

    for (const recipe of RECIPES) {
      expect(() => validateRecipe(recipe)).not.toThrow()
      expect(recipe.ingredients.length).toBeGreaterThanOrEqual(4)
      expect(recipe.prepNotes.length).toBeGreaterThanOrEqual(2)
      expect(recipe.steps.length).toBeGreaterThanOrEqual(4)
    }
  })

  it('rejects a step missing readyWhen visual cue', () => {
    const broken: Recipe = {
      id: 'broken',
      version: '1.0.0',
      title: '测试料理',
      subtitle: '副标题',
      moodLine: '慢一点也没关系。',
      durationMin: 10,
      cookware: '平底锅',
      servings: '1 人份',
      isFullMeal: false,
      coverImage: '/media/butter-mushrooms.jpg',
      coverAlt: '测试',
      mainIngredients: ['口蘑'],
      ingredients: [{ name: '口蘑', amount: '200g' }],
      prepNotes: ['擦干表面'],
      steps: [
        {
          id: 'step-1',
          action: '中小火煎',
          readyWhen: '   ',
          confirmLabel: '下一步',
        },
      ],
    }

    expect(() => validateRecipe(broken)).toThrow(/readyWhen/i)
  })

  it('rejects duplicate step ids or non-positive durationSec', () => {
    const duplicate: Recipe = {
      ...RECIPES[0],
      steps: [
        { ...RECIPES[0].steps[0], id: 'dup', durationSec: 0 },
        { ...RECIPES[0].steps[0], id: 'dup' },
      ],
    }

    expect(() => validateRecipe(duplicate)).toThrow()
  })
})
