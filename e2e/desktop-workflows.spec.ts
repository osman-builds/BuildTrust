import { test, expect } from '@playwright/test';
import {
  isUnexpectedConsoleError,
  makeValidTestPngBuffer,
  navigateTab,
} from './helpers';

test.describe('BuildTrust Desktop Stateful Workflows', () => {
  test('3. Contractor (Abdi Farah): 1-Click Role Launch, Live Automated Cost Review VO + Offline Site Photo Sync', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error' && isUnexpectedConsoleError(msg.text())) {
        consoleErrors.push(msg.text());
      }
    });

    await page.goto('/?demo=contractor&hub=nairobi', { waitUntil: 'networkidle' });
    await expect(page.locator('main').getByText('BT-2026-01').first()).toBeVisible({
      timeout: 15_000,
    });

    // Submit a live Variation Order for Automated Cost Review
    await navigateTab(page, 'Scope & Changes', 'Scope');
    await page
      .locator('#vo-title')
      .fill('QA Live Review — Extra Kitchen Wall Hacking & Express Surcharge');
    await page.locator('#vo-amount').fill('2400');
    await page
      .locator('#vo-lines')
      .fill(
        '1. Additional kitchen wall hacking and debris cartage: EUR 1,600\n2. Weekend express urgency surcharge (40%): EUR 800'
      );

    await page.getByRole('button', { name: /Submit for Cost Review/i }).click();

    await expect(
      page
        .getByText('QA Live Review — Extra Kitchen Wall Hacking & Express Surcharge')
        .first()
    ).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText(/Awaiting Client/i).first()).toBeVisible();

    // Offline-First Site Photo Queue + Auto-Sync test
    await navigateTab(page, 'Site Photos', 'Photos');
    await page.getByRole('button', { name: 'Test Offline Mode', exact: true }).click();
    await expect(page.getByText(/Offline Site Mode: On/i)).toBeVisible();

    await page.locator('#site-proof-file-input').setInputFiles({
      name: 'offline-site-check.png',
      mimeType: 'image/png',
      buffer: makeValidTestPngBuffer(),
    });
    await page
      .locator('#evidence-gps-input')
      .fill('Site Ref: Unit 42 — Offline E2E proof');
    await page.getByRole('button', { name: /Save on Device/i }).click();

    await expect(page.getByText(/Ready to Upload \(1\)/i).first()).toBeVisible();

    // Return Online -> auto-syncs to backend & clears queue
    await page.getByRole('button', { name: /Offline Site Mode: On/i }).click();
    await expect(page.getByText(/Ready to Upload \(1\)/i)).toHaveCount(0, {
      timeout: 20_000,
    });
    await expect(page.getByText('offline-site-check.png').first()).toBeVisible({
      timeout: 15_000,
    });

    expect(consoleErrors).toEqual([]);
  });

  test('5. 1-Click Demo Workspace -> Multi-Currency (CHF) Create Project + Add BOQ + Escrow Funding', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error' && isUnexpectedConsoleError(msg.text())) {
        consoleErrors.push(msg.text());
      }
    });

    await page.goto('/?demo=client&hub=zurich', { waitUntil: 'networkidle' });
    await expect(page.locator('main').getByText('BT-2026-ZH01').first()).toBeVisible({
      timeout: 15_000,
    });

    // Open New Project modal directly from sidebar without registration
    await page.locator('aside').getByRole('button', { name: /New/i }).click();
    await expect(page.locator('#create-project-title')).toBeVisible();
    await page.locator('#new-proj-title').fill('Courtyard Residence Remodel');
    await page.locator('#new-proj-addr').fill('Site Ref: Residence 18B');
    await page.locator('#new-proj-currency').selectOption('CHF');
    await page.getByRole('button', { name: /Create Escrow Project/i }).click();

    await expect(
      page.locator('main').getByText('Courtyard Residence Remodel').first(),
    ).toBeVisible({
      timeout: 15_000,
    });

    // Verify BOQ baseline exists & add a new BOQ item
    await navigateTab(page, 'Scope & Changes', 'Scope');
    await expect(page.getByText('BOQ-01').first()).toBeVisible();
    await page.getByRole('button', { name: /Add Scope Item/i }).click();
    await page.locator('#boq-code-in').fill('BOQ-09');
    await page.locator('#boq-cat-in').fill('Architectural Lighting');
    await page.locator('#boq-desc-in').fill('Recessed courtyard path LEDs');
    await page.locator('#boq-qty-in').fill('1');
    await page.locator('#boq-price-in').fill('1200');
    await page.getByRole('button', { name: /Save Item/i }).click();
    await expect(page.getByText('BOQ-09').first()).toBeVisible({ timeout: 10_000 });

    // Fund Milestone 1 via Escrow Transfer
    await navigateTab(page, 'Milestones', 'Milestones');
    await page.getByRole('button', { name: /Fund Milestone/i }).first().click();
    await expect(page.locator('#mockpay-modal-title')).toBeVisible();
    await page.getByRole('button', { name: /Confirm Escrow Transfer/i }).click();
    await expect(page.locator('#mockpay-modal-title')).toBeHidden({ timeout: 15_000 });
    await expect(page.getByText(/funded/i).first()).toBeVisible();

    expect(consoleErrors).toEqual([]);
  });
});
