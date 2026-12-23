import { expect, type Page } from '@playwright/test'

export async function waitForHydration(page: Page) {
  await page.waitForFunction(() => {
    const w = window as unknown as {
      useNuxtApp?: () => { isHydrating?: boolean }
    }
    const app = w.useNuxtApp?.()
    if (app) return app.isHydrating === false
    const el = document.querySelector('#__nuxt') as unknown as { __vue_app__?: unknown } | null
    return !!el?.__vue_app__
  })
}

export async function gotoAndHydrate(page: Page, url: string) {
  await page.goto(url)
  await waitForHydration(page)
}

export async function reloadAndHydrate(page: Page) {
  await page.reload()
  await waitForHydration(page)
}

export function fieldByTestId(page: Page, testId: string) {
  return page.getByTestId(testId)
}

export async function fillByTestId(page: Page, testId: string, value: string) {
  const field = fieldByTestId(page, testId)
  await expect(field).toBeVisible()
  await field.fill(value)
}

/** Visible toast items inside the notifications region (excludes Reka's off-screen announcer span). */
export function visibleToasts(page: Page) {
  return page.getByRole('region').getByRole('listitem')
}
