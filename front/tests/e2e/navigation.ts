import { expect, type Locator, type Page } from '@playwright/test'

export async function openWorkspaceRecord(page: Page, surface: Locator, name?: string | RegExp) {
  const cards = surface.locator('.record-card-link').filter({ visible: true })
  const card = name ? cards.filter({ hasText: name }) : cards
  await expect(card).toHaveCount(1)
  await card.click()
}

export async function returnToRecordList(page: Page, surface: Locator) {
  const back = surface.getByRole('button', { name: 'Retour à la liste', exact: true }).filter({ visible: true }).last()
  if (await back.count()) await clickWorkspaceAction(page, back)
}

export async function clickWorkspaceAction(page: Page, target: Locator) {
  // The business fixtures generally contain one record. Follow its public link
  // before using its actions; multi-record scenarios select their card explicitly.
  const visited = new Set<string>()
  for (let attempt = 0; attempt < 8 && !await target.isVisible(); attempt++) {
    try { await target.waitFor({ state: 'visible', timeout: 700 }); break } catch (error) {
      if (!(error instanceof Error) || error.name !== 'TimeoutError') throw error
    }
    const dialogs = page.locator('dialog[data-workspace-dialog][open]')
    const surface = await dialogs.count() ? dialogs.last() : page.locator('main')
    const cards = surface.locator('.record-card-link:visible')
    if (await cards.count() === 1) {
      const key = await cards.first().getAttribute('href') ?? await cards.first().innerText()
      if (!visited.has(key)) { visited.add(key); await cards.first().click(); continue }
    }
    const back = surface.getByRole('button', { name: 'Retour à la liste', exact: true }).filter({ visible: true }).last()
    if (await back.count()) { await back.click(); continue }
    if (await dialogs.count()) {
      // Reads inside the open window may still be loading after the trigger click.
      try { await target.waitFor({ state: 'visible', timeout: 5000 }); break } catch (error) {
        if (!(error instanceof Error) || error.name !== 'TimeoutError') throw error
      }
      await page.keyboard.press('Escape'); continue
    }
    break
  }
  await target.waitFor({ state: 'visible' })
  await expect(target).toBeEnabled()
  const windows = page.locator('dialog[data-workspace-dialog][open]')
  while (await windows.count() > 0) {
    const count = await windows.count()
    if (await target.evaluate(element => {
      const dialogs = Array.from(document.querySelectorAll<HTMLDialogElement>('dialog[data-workspace-dialog][open]'))
      const leaves = dialogs.filter(dialog => !dialogs.some(other => other !== dialog && dialog.contains(other)))
      const focused = document.activeElement?.closest('dialog[data-workspace-dialog]')
      const active = leaves.find(dialog => dialog === focused) ?? leaves.at(-1)
      return !active || active.contains(element)
    })) break
    const wasCloseToggle = await target.count() > 0 && await target.getAttribute('aria-expanded') === 'true'
    await page.keyboard.press('Escape')
    await expect.poll(() => windows.count()).toBeLessThan(count)
    if (wasCloseToggle && !await target.isVisible()) return
  }
  await target.click()
}

export async function openMobileMenu(page: Page) {
  // On narrow screens a notification can cover the menu button.
  const dismiss = page.getByRole('button', { name: 'Fermer la notification', exact: true })
  for (const button of (await dismiss.all()).reverse()) {
    if (await button.isVisible()) await button.click()
  }
  await page.getByRole('button', { name: 'Menu', exact: true }).click()
  const menu = page.getByRole('dialog', { name: 'Menu', exact: true })
  await expect(menu).toBeVisible()
  return menu
}

export async function navigateTo(page: Page, name: string) {
  const windows = page.locator('dialog[data-workspace-dialog][open]')
  while (await windows.count() > 0) {
    const count = await windows.count()
    await page.keyboard.press('Escape')
    await expect.poll(() => windows.count()).toBeLessThan(count)
  }
  await expect(page.getByRole('button', { name: 'Se déconnecter', exact: true })).toBeVisible()
  const desktop = page.getByRole('navigation', { name: 'Navigation principale', exact: true })
  if (await desktop.isVisible()) {
    await desktop.getByRole('link', { name, exact: true }).click()
  } else {
    const menu = await openMobileMenu(page)
    await menu.getByRole('link', { name, exact: true }).click()
    await expect(menu).toHaveCount(0)
  }
}
