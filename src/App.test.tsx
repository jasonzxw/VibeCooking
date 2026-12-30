import { act, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from './App'

describe('Vibe Cooking end-to-end Milestone 1 flow', () => {
  beforeEach(() => {
    sessionStorage.clear()
    window.history.replaceState({}, '', '/')
  })

  it('lets a user switch between the two prototype dishes and complete a full cook flow', async () => {
    render(<App />)

    // Proposal screen shows default dish and quiet greeting
    expect(screen.getByText(/今晚吃点热的/)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '番茄鸡蛋乌冬' })).toBeInTheDocument()

    // Switch dish to 黄油香煎口蘑
    fireEvent.click(screen.getByRole('button', { name: /换一道/ }))
    expect(screen.getByRole('heading', { name: '黄油香煎口蘑' })).toBeInTheDocument()

    // Enter Prep screen
    fireEvent.click(screen.getByRole('button', { name: /开始做饭/ }))
    expect(screen.getByText(/开火前准备/)).toBeInTheDocument()
    expect(screen.getByText('新鲜口蘑')).toBeInTheDocument()

    // Enter Cook mode without forcing ingredient checkboxes
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /备好了，开火/ }))
    })
    expect(screen.getByText('01 / 04')).toBeInTheDocument()
    expect(screen.getByText('热锅薄油，切面朝下铺平口蘑')).toBeInTheDocument()

    // Advance to step 2 (timed sear step)
    fireEvent.click(screen.getByRole('button', { name: /已铺平入锅/ }))
    expect(screen.getByText('02 / 04')).toBeInTheDocument()
    expect(screen.getByText('中小火静静煎，先别翻动')).toBeInTheDocument()

    // Start countdown timer explicitly
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /开始计时/ }))
    })
    expect(screen.getByText('03:00')).toBeInTheDocument()
    expect(screen.getByText(/趁这个时候/)).toBeInTheDocument()
    expect(screen.getByText(/仅视觉提醒/)).toBeInTheDocument()

    // Recovery disclosure works
    fireEvent.click(screen.getByRole('button', { name: /如果遇到状况/ }))
    expect(screen.getByText(/大量出水/)).toBeInTheDocument()

    // Advance early cancels timer and progresses cleanly to step 3 -> step 4 -> done
    fireEvent.click(screen.getByRole('button', { name: /底面已金黄，翻面/ }))
    expect(screen.getByText('03 / 04')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /香气已出/ }))
    expect(screen.getByText('04 / 04')).toBeInTheDocument()

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /装盘上桌/ }))
    })
    expect(screen.getByText('做好了。趁热吃吧。')).toBeInTheDocument()

    // Can return to proposal cleanly
    fireEvent.click(screen.getByRole('button', { name: /再做一道/ }))
    expect(screen.getByText(/今晚吃点热的/)).toBeInTheDocument()
  })

  it('opens a specific recipe directly via ?recipe= query param', () => {
    window.history.replaceState({}, '', '/?recipe=butter-mushrooms')
    render(<App />)
    expect(screen.getByRole('heading', { name: '黄油香煎口蘑' })).toBeInTheDocument()
  })

  it('wraps to the first dish with a single accessible heading and the matching cover', () => {
    window.history.replaceState({}, '', '/?recipe=banana-french-toast')
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: /换一道/ }))

    expect(screen.getByRole('heading')).toHaveTextContent('番茄鸡蛋乌冬')
    expect(screen.getByRole('img')).toHaveAttribute('src', '/media/tomato-egg-udon-v2.webp')
    expect(window.location.search).toBe('?recipe=tomato-egg-udon')
  })

  it('ignores a pending page turn when the user chooses a dish from the catalog', async () => {
    let finishDecode!: () => void
    const pending = new Promise<void>((resolve) => {
      finishDecode = resolve
    })
    const decode = vi.fn(() => pending)
    vi.stubGlobal('Image', class extends Image {
      decode = decode
    })
    try {
      render(<App />)
      fireEvent.click(screen.getByRole('button', { name: /换一道/ }))
      expect(decode).toHaveBeenCalled()
      expect(screen.getByRole('heading')).toHaveTextContent('番茄鸡蛋乌冬')
      fireEvent.click(screen.getByRole('button', { name: /全部料理/ }))
      fireEvent.click(screen.getByRole('button', { name: /日式暖锅咖喱饭/ }))
      await act(async () => finishDecode())
      expect(screen.getByRole('heading')).toHaveTextContent('日式暖锅咖喱饭')
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('shows the catalog in place of the proposal and restores the selected dish on close', () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: /换一道/ }))
    fireEvent.click(screen.getByRole('button', { name: /全部料理/ }))

    const catalog = screen.getByRole('region', { name: '全部料理' })
    expect(catalog).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '收起料理' })).toHaveFocus()
    expect(screen.queryByRole('article')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: '收起料理' }))
    expect(catalog).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /全部料理/ })).toHaveFocus()
    expect(screen.getByRole('heading', { name: '黄油香煎口蘑' })).toBeInTheDocument()
  })

  it('browses all 6 curated recipes and selects a full meal from the catalog', () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: /全部料理（6）/ }))
    expect(screen.getByText('奶油蘑菇意面')).toBeInTheDocument()
    expect(screen.getByText('洋葱滑蛋盖饭')).toBeInTheDocument()
    expect(screen.getByText('日式暖锅咖喱饭')).toBeInTheDocument()
    expect(screen.getByText('香蕉肉桂法式吐司')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /日式暖锅咖喱饭/ }))
    expect(screen.getByRole('heading', { name: '日式暖锅咖喱饭' })).toBeInTheDocument()
  })
})
