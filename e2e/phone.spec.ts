import { expect, test } from '@playwright/test'

test('a phone shows the home, its rooms, and lets you furnish it', async ({ page }) => {
  await page.goto('/#sample=harbour')
  await expect(page.locator('[data-testid=model] canvas')).toBeVisible()
  await page.getByRole('button', { name: 'Rooms and areas' }).click()
  await page.getByRole('button', { name: /Main bedroom/ }).click()
  await page.getByLabel('Name', { exact: true }).fill('Quiet room')
  await page.getByLabel('Name', { exact: true }).blur()
  await page.getByRole('radio', { name: 'Slate tile' }).check({ force: true })
  await page.getByRole('button', { name: 'Close' }).click()

  await page.getByRole('radio', { name: 'Plan' }).check({ force: true })
  await expect(page.getByTestId('plan')).toContainText('Quiet room')
  const items = page.locator('.plan .item')
  const count = await items.count()
  await page.getByRole('button', { name: 'Add furniture' }).click()
  await page.getByRole('button', { name: 'Side table' }).click()
  await page.getByTestId('plan').tap({ position: { x: 190, y: 300 } })
  await expect(items).toHaveCount(count + 1)

  // Nothing may scroll sideways.
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
})
