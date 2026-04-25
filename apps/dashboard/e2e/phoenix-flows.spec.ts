import { test, expect } from '@playwright/test'

test.describe('Phoenix V3 — Critical Flows', () => {

  test.beforeEach(async ({ page }) => {
    // Login
    await page.goto('/login')
    await page.fill('input[name="username"], input[type="text"]', process.env.TEST_USER ?? 'admin')
    await page.fill('input[name="password"], input[type="password"]', process.env.TEST_PASS ?? 'admin')
    await page.click('button[type="submit"]')
    await page.waitForURL('**/*', { timeout: 10000 })
  })

  test('Inbox panel loads and shows channel tabs', async ({ page }) => {
    await page.goto('/phoenix-inbox')

    // Wait for the inbox to load
    await expect(page.locator('text=Barchasi')).toBeVisible({ timeout: 15000 })

    // Verify 4 channel tabs exist
    await expect(page.locator('text=DM')).toBeVisible()
    await expect(page.locator('text=Izohlar')).toBeVisible()
    await expect(page.locator('text=Story')).toBeVisible()

    // Verify status filter pills exist
    await expect(page.locator('text=Ehtiyoj')).toBeVisible()
    await expect(page.locator('text=AI boshqaruvida')).toBeVisible()

    // Click DM tab and verify it becomes active
    await page.click('button:has-text("DM")')
    await expect(page.locator('button:has-text("DM")')).toHaveClass(/text-foreground/)
  })

  test('Brands panel loads and shows brand list', async ({ page }) => {
    await page.goto('/phoenix-brands')

    // Wait for brands to load
    await expect(page.locator('text=Brands')).toBeVisible({ timeout: 15000 })

    // Verify "Yangi brend" button exists
    await expect(page.locator('text=Yangi brend')).toBeVisible()
  })

  test('Brand onboarding wizard opens and validates steps', async ({ page }) => {
    await page.goto('/phoenix-brands')
    await expect(page.locator('text=Brands')).toBeVisible({ timeout: 15000 })

    // Open onboarding wizard
    await page.click('text=Yangi brend')

    // Step 1: Identity
    await expect(page.locator('text=Yangi brend qo\'shish')).toBeVisible()

    // Next button should be disabled without required fields
    const nextBtn = page.locator('button:has-text("Keyingisi")')
    await expect(nextBtn).toBeDisabled()

    // Fill required fields
    await page.fill('input[placeholder*="Rent Market"]', 'Test Brand')
    await page.selectOption('select', { index: 1 }) // Select first category
    await page.fill('input[placeholder*="tavsif"]', 'Bu test brend uchun qisqa tavsif')

    // Next should be enabled now
    await expect(nextBtn).toBeEnabled()
    await nextBtn.click()

    // Step 2: Voice - should show preset was applied
    await expect(page.locator('text=preset qo\'llanildi')).toBeVisible()

    // Personality should be pre-filled from preset
    // Next should be enabled (preset fills 3 traits, minimum is 2)
    await expect(nextBtn).toBeEnabled()
    await nextBtn.click()

    // Step 3: Contact
    await expect(page.locator('text=Instagram Handle')).toBeVisible()

    // Fill Instagram (required)
    await page.fill('input[placeholder="@brandname"]', '@testbrand')
    await expect(nextBtn).toBeEnabled()
    await nextBtn.click()

    // Step 4: Review
    await expect(page.locator('text=Test Brand')).toBeVisible()
    await expect(page.locator('text=@testbrand')).toBeVisible()
    await expect(page.locator('button:has-text("Brendni yaratish")')).toBeVisible()

    // Don't actually create — just verify the flow works
  })

  test('Analytics panel loads with charts and time picker', async ({ page }) => {
    await page.goto('/phoenix-analytics')

    // Wait for analytics to load
    await expect(page.locator('text=Phoenix Analytics')).toBeVisible({ timeout: 15000 })

    // Verify time range pills exist
    await expect(page.locator('button:has-text("7d")')).toBeVisible()
    await expect(page.locator('button:has-text("30d")')).toBeVisible()

    // Verify chart sections exist
    await expect(page.locator('text=Daily Conversations')).toBeVisible()
    await expect(page.locator('text=Status Breakdown')).toBeVisible()
    await expect(page.locator('text=Channel Breakdown')).toBeVisible()

    // Click 30d range
    await page.click('button:has-text("30d")')
    await expect(page.locator('button:has-text("30d")')).toHaveClass(/bg-blue/)

    // Click a status bar for drill-down (if data exists)
    const statusBar = page.locator('.group.cursor-pointer').first()
    if (await statusBar.isVisible()) {
      await statusBar.click()
      // Drill-down panel should appear
      await expect(page.locator('text=Yopish')).toBeVisible()
    }
  })

  test('Monitor panel loads', async ({ page }) => {
    await page.goto('/phoenix-monitor')
    await expect(page.locator('h2, h3').first()).toBeVisible({ timeout: 15000 })
  })

  test('Queue panel loads', async ({ page }) => {
    await page.goto('/phoenix-queue')
    await expect(page.locator('h2, h3').first()).toBeVisible({ timeout: 15000 })
  })
})
