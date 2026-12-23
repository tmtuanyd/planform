import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'

/** Fails the test on any uncaught error or console error. */
function watchErrors(page: Page): string[] {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()))
  return errors
}

const plan = (page: Page) => page.getByTestId('plan')
const rooms = (page: Page) => page.getByRole('complementary', { name: 'Properties' })

test('opens on a furnished home in 2D and 3D', async ({ page }) => {
  const errors = watchErrors(page)
  await page.goto('/')
  await expect(rooms(page)).toContainText('Living and kitchen')
  await expect(page.getByTestId('total-area')).toHaveText(/87\.\d m²|9\d\d ft²/)
  await expect(page.locator('[data-testid=model] canvas')).toBeVisible()
  expect(errors).toEqual([])
})

test('draws a room to exact lengths, adds a door, undoes and saves', async ({ page }) => {
  const errors = watchErrors(page)
  await page.goto('/?view=plan#sample=empty')
  await rooms(page).getByText('m', { exact: true }).click()

  // Four walls by typing lengths, with the pointer giving only the direction.
  const box = await plan(page).boundingBox()
  if (!box) throw new Error('no plan')
  const at = (x: number, y: number) => page.mouse.move(box.x + x, box.y + y)
  await page.keyboard.press('w')
  await at(400, 250)
  await page.mouse.down()
  await page.mouse.up()
  await at(600, 250)
  await page.keyboard.type('5')
  await page.keyboard.press('Enter')
  // The corner is wherever 5 m ended, so point straight down from it.
  const corner = await page.evaluate(() => {
    const rect = document.querySelector('.plan path.wall')?.getBoundingClientRect()
    return rect ? { x: rect.right, y: rect.top } : null
  })
  if (!corner) throw new Error('no wall')
  await page.mouse.move(corner.x - 3, corner.y + 160)
  await page.keyboard.type('4')
  await page.keyboard.press('Enter')
  await page.mouse.move(corner.x - 160, corner.y + 330)
  await page.keyboard.press('Escape')
  await expect(page.locator('.plan path.wall')).toHaveCount(2)

  // The room tool draws the rest: a rectangle from corner to corner.
  await page.keyboard.press('Escape')
  await page.keyboard.press('m')
  await page.mouse.move(box.x + 420, box.y + 480)
  await page.mouse.down()
  await page.mouse.move(box.x + 620, box.y + 640, { steps: 5 })
  await page.mouse.up()
  await expect(rooms(page)).toContainText('Room 1')

  await page.keyboard.press('d')
  await page.mouse.move(box.x + 520, box.y + 482, { steps: 3 })
  await page.mouse.down()
  await page.mouse.up()
  await expect(page.locator('.plan .opening')).toHaveCount(1)

  await page.getByRole('button', { name: 'Undo add door' }).click()
  await expect(page.locator('.plan .opening')).toHaveCount(0)
  await page.keyboard.press('ControlOrMeta+Shift+z')
  await expect(page.locator('.plan .opening')).toHaveCount(1)

  await expect(page.getByText('Saved in this browser')).toBeVisible()
  await page.reload()
  await expect(page.locator('.plan .opening')).toHaveCount(1)
  expect(errors).toEqual([])
})

test('warns when furniture overlaps, and moves it by keyboard', async ({ page }) => {
  await page.goto('/?view=plan#sample=studio')
  await plan(page).focus()
  // Rooms come first, then furniture: the first piece is the fridge next to the hob.
  for (let i = 0; i < 3; i++) await page.keyboard.press('n')
  await expect(rooms(page)).toContainText('Fridge freezer')
  await expect(page.getByTestId('conflict')).toHaveCount(0)
  await page.keyboard.press('Shift+ArrowRight')
  await expect(page.getByTestId('conflict')).toContainText('Overlaps the oven and hob')
  await page.keyboard.press('ControlOrMeta+z')
  await expect(page.getByTestId('conflict')).toHaveCount(0)
})

test('walks through the home', async ({ page }) => {
  const errors = watchErrors(page)
  await page.goto('/?view=walk#sample=harbour')
  const marker = page.locator('[data-testid=mini-map] g')
  await expect(marker).toHaveAttribute('transform', /translate/)
  const before = await marker.getAttribute('transform')
  // The map appears before the 3D scene listens for keys. A held key repeats, so send repeats too.
  await expect(async () => {
    await page.keyboard.down('KeyW')
    expect(await marker.getAttribute('transform')).not.toBe(before)
  }).toPass({ timeout: 15_000 })
  await page.keyboard.up('KeyW')
  expect(errors).toEqual([])
})

test('exports and reopens a project, and exports the sheet and the 3D model', async ({ page }) => {
  await page.goto('/?view=plan#sample=courtyard')
  const save = async (name: RegExp) => {
    await page.getByRole('button', { name: 'Export' }).click()
    const download = page.waitForEvent('download')
    await page.getByRole('menuitem', { name }).click()
    return (await download).path()
  }
  const project = await save(/Project file/)
  const sheet = await readFile(await save(/Drawing sheet/), 'utf8')
  expect(sheet).toContain('Courtyard house')
  const model = await readFile(await save(/3D model/))
  expect(model.subarray(0, 4).toString()).toBe('glTF')
  expect(model.readUInt32LE(8)).toBe(model.length)

  await page.goto('/?view=plan#sample=empty')
  await page.reload()
  await page.getByTestId('project-input').setInputFiles(project)
  await expect(page.getByTestId('toast')).toContainText('Opened “Courtyard house”')
  await expect(rooms(page)).toContainText('Living room')

  await page.getByTestId('project-input').setInputFiles({ name: 'broken.json', mimeType: 'application/json', buffer: Buffer.from('{"format":"planform","version":2,"plan":{}}') })
  await expect(page.getByTestId('toast')).toContainText('This project is damaged')
  await expect(rooms(page)).toContainText('Living room')
})
