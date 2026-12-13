import { test, expect, type Page } from '@playwright/test';
import * as fs from 'node:fs';
import * as path from 'node:path';

const SCREENSHOT_DIR = process.env.PLAYWRIGHT_SCREENSHOT_DIR || '';

// Valid 1x1 emerald PNG that decodes with naturalWidth === 1 in Chromium
function makeValidTestPngBuffer(): Buffer {
  return Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    'base64'
  );
}

async function maybeCapture(page: Page, filename: string) {
  if (!SCREENSHOT_DIR) return;
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  await page.screenshot({
    path: path.join(SCREENSHOT_DIR, filename),
    fullPage: false,
  });
}

async function assertNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => {
    return document.documentElement.scrollWidth - document.documentElement.clientWidth;
  });
  expect(overflow, 'Page must not overflow horizontally').toBeLessThanOrEqual(2);
}

async function assertAllVisibleImagesLoaded(page: Page) {
  await expect
    .poll(
      async () => {
        return page.evaluate(() => {
          const imgs = Array.from(document.querySelectorAll('img'));
          for (const img of imgs) {
            if (img.loading === 'lazy' && (!img.complete || img.naturalWidth === 0)) {
              img.loading = 'eager';
            }
          }
          return imgs
            .filter((img) => {
              const style = window.getComputedStyle(img);
              const rect = img.getBoundingClientRect();
              return (
                style.display !== 'none' &&
                style.visibility !== 'hidden' &&
                rect.width > 0 &&
                rect.height > 0 &&
                (!img.complete || img.naturalWidth === 0)
              );
            })
            .map((img) => img.getAttribute('src'));
        });
      },
      {
        timeout: 12_000,
        message: 'All visible images must finish loading with naturalWidth > 0',
      }
    )
    .toEqual([]);
}

function isUnexpectedConsoleError(text: string): boolean {
  // Initial unauthenticated /api/v1/auth/me probe legitimately returns 401 before sign-in
  if (text.includes('status of 401')) return false;
  return true;
}

async function enterPlatformIfSplash(page: Page) {
  const enterBtn = page.getByRole('button', { name: /Enter Platform/i });
  if (await enterBtn.isVisible({ timeout: 3000 }).catch(() => false)) {
    await enterBtn.click();
  }
}

async function navigateTab(page: Page, desktopLabel: string, mobileLabel: string) {
  const desktopNav = page.locator('aside nav').getByRole('button', { name: desktopLabel });
  if (await desktopNav.isVisible()) {
    await desktopNav.click();
    return;
  }
  const mobileNav = page
    .locator('nav[aria-label="Mobile navigation"]')
    .getByRole('button', { name: mobileLabel });
  if (await mobileNav.isVisible().catch(() => false)) {
    await mobileNav.click();
    return;
  }
  await page.getByRole('button', { name: desktopLabel }).first().click();
}

test.describe('BuildTrust End-to-End Verification Suite', () => {
  test('1. 3D Splash, Accessibility & Dark/Light Widget, Luxury Landing, Security Headers, 60 Global Assets, PWA Manifest & OpenAPI /docs/api', async ({
    page,
    request,
  }, testInfo) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error' && isUnexpectedConsoleError(msg.text())) {
        consoleErrors.push(msg.text());
      }
    });
    page.on('pageerror', (err) => pageErrors.push(String(err)));

    // 1. Root HTTP response & security headers
    const rootRes = await page.goto('/', { waitUntil: 'networkidle' });
    expect(rootRes).toBeTruthy();
    expect(rootRes!.status()).toBe(200);
    const headers = rootRes!.headers();
    expect(headers['content-security-policy']).toContain("default-src 'self'");
    expect(headers['x-content-type-options']).toBe('nosniff');
    expect(headers['x-frame-options']).toBe('DENY');
    expect(headers['referrer-policy']).toBeTruthy();

    // 2. Pure-CSS 3D Splash Page (zero technical/security jargon)
    await expect(
      page.getByText(/Renovate your property with complete/i)
    ).toBeVisible();
    const splashText = (await page.locator('body').innerText()).toLowerCase();
    for (const forbidden of ['httponly', 'pbkdf2', 'hmac', 'd1 rbac', 'indexeddb', 'sha-256']) {
      expect(splashText, `Splash must not show dev jargon "${forbidden}"`).not.toContain(
        forbidden
      );
    }
    await assertAllVisibleImagesLoaded(page);
    await assertNoHorizontalOverflow(page);

    if (testInfo.project.name === 'desktop-chromium') {
      await maybeCapture(page, '01-splash-desktop.png');
    } else {
      await maybeCapture(page, '01-splash-mobile.png');
    }

    // 3. Floating Left Circular Accessibility Widget (All-Dark Mode Enforced)
    await expect(page.locator('html')).toHaveClass(/\bdark\b/);
    const a11yBtn = page.getByRole('button', {
      name: 'Accessibility and display settings',
    });
    await expect(a11yBtn).toBeVisible();
    await a11yBtn.click();
    await expect(page.locator('#a11y-panel-title')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Light', exact: true })).toHaveCount(0);

    await page.getByRole('button', { name: '112%', exact: true }).click();
    await expect(page.locator('html')).toHaveAttribute('data-text-scale', 'large');
    await page.getByRole('switch', { name: /High Contrast Mode/i }).click();
    await expect(page.locator('html')).toHaveClass(/\bhigh-contrast\b/);
    await page.getByRole('switch', { name: /Reduce Motion/i }).click();
    await expect(page.locator('html')).toHaveClass(/\breduce-motion\b/);

    await page.getByRole('button', { name: /Reset Defaults/i }).click();
    await expect(page.locator('html')).toHaveClass(/\bdark\b/);
    await page
      .getByRole('button', { name: 'Close accessibility and display settings' })
      .click();

    // 4. Enter Platform -> Luxury LandingAuth (Global Hub Preview defaults to Zurich, zero dev jargon)
    await page.getByRole('button', { name: /Enter Platform/i }).click();
    await expect(page.getByText('Lukas Meier')).toBeVisible();
    await expect(page.getByText('Jonas Keller')).toBeVisible();
    await expect(page.getByText('Clara Weber')).toBeVisible();
    await page.getByRole('button', { name: 'Nairobi', exact: true }).click();
    await expect(page.getByText('Amina Hassan')).toBeVisible();
    await expect(page.getByText('Abdi Farah')).toBeVisible();
    await expect(page.getByText('Eng. David Ochieng, MRICS')).toBeVisible();
    const loginText = (await page.locator('body').innerText()).toLowerCase();
    for (const forbidden of ['httponly', 'pbkdf2', 'hmac', 'd1 rbac', 'sha-256']) {
      expect(loginText, `Login must not show dev jargon "${forbidden}"`).not.toContain(
        forbidden
      );
    }
    await assertAllVisibleImagesLoaded(page);
    await assertNoHorizontalOverflow(page);

    if (testInfo.project.name === 'desktop-chromium') {
      await maybeCapture(page, '02-login-desktop.png');
    } else {
      await maybeCapture(page, '02-login-mobile.png');
    }

    // 5. Verify core images, icons, PWA manifest, and sampled 30+30 Global Projects assets return HTTP 200
    const requiredAssets = [
      '/images/hero-renovation.jpg',
      '/images/site-demolition.jpg',
      '/images/site-tiling-plumbing.jpg',
      '/images/site-carpentry-electrical.jpg',
      '/images/site-handover-living.jpg',
      '/images/avatar-client.jpg',
      '/images/avatar-contractor.jpg',
      '/images/avatar-mediator.jpg',
      '/images/avatars/char-01.jpg',
      '/images/avatars/char-15.jpg',
      '/images/avatars/char-30.jpg',
      '/images/sites/site-01.jpg',
      '/images/sites/site-15.jpg',
      '/images/sites/site-30.jpg',
      '/icons/icon-192.png',
      '/icons/icon-512.png',
      '/icons/apple-touch-icon.png',
      '/icons/favicon.svg',
      '/manifest.webmanifest',
      '/robots.txt',
      '/sitemap.xml',
    ];
    for (const assetPath of requiredAssets) {
      const r = await request.get(assetPath);
      expect(r.status(), `Asset ${assetPath} must return 200`).toBe(200);
    }

    const manifest = (await (await request.get('/manifest.webmanifest')).json()) as {
      short_name: string;
      icons: Array<{ src: string }>;
    };
    expect(manifest.short_name).toBe('BuildTrust');
    expect(manifest.icons.length).toBeGreaterThanOrEqual(2);

    // 6. Verify /api/v1/health
    const health = await request.get('/api/v1/health');
    expect(health.status()).toBe(200);
    const healthJson = (await health.json()) as { status: string };
    expect(healthJson.status).toBe('ok');

    // 7. Verify /docs/api loads cleanly with OpenAPI 3.1 endpoints & zero CSP errors
    const docsPage = await page.context().newPage();
    const docsErrors: string[] = [];
    docsPage.on('console', (m) => {
      if (m.type() === 'error') docsErrors.push(m.text());
    });
    const docsRes = await docsPage.goto('/docs/api', { waitUntil: 'networkidle' });
    expect(docsRes!.status()).toBe(200);
    await expect(docsPage.getByText('BuildTrust Edge API')).toBeVisible();
    await expect(docsPage.getByText('/api/v1/webhooks/mockpay')).toBeVisible();
    expect(docsErrors).toEqual([]);
    if (testInfo.project.name === 'desktop-chromium') {
      await maybeCapture(docsPage, '07-openapi-docs-desktop.png');
    }
    await docsPage.close();

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('2. Client (Amina Hassan): Dashboard, Base Currency Opt-Out, Site Photos, MockPay, Scope & Changes, Global Projects, PDF & Statements', async ({
    page,
  }, testInfo) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error' && isUnexpectedConsoleError(msg.text())) {
        consoleErrors.push(msg.text());
      }
    });

    await page.goto('/', { waitUntil: 'networkidle' });
    await enterPlatformIfSplash(page);
    // Verify Zurich hub opens with Zurich's own People In Charge in the account menu
    await page.getByRole('button', { name: /Lukas Meier/i }).click();
    await expect(page.locator('main').getByText('BT-2026-ZH01').first()).toBeVisible();
    await page.getByRole('button', { name: /Account menu for Lukas Meier/i }).click();
    await expect(page.getByRole('menu').getByText('Jonas Keller')).toBeVisible();
    await expect(page.getByRole('menu').getByText('Clara Weber')).toBeVisible();
    await expect(page.getByRole('menu').getByText('Amina Hassan')).toHaveCount(0);
    await page.getByRole('menuitem', { name: /Sign Out/i }).click();
    await enterPlatformIfSplash(page);

    // Switch hub preview to Nairobi and verify full flagship escrow journey
    await page.getByRole('button', { name: 'Nairobi', exact: true }).click();
    await page.getByRole('button', { name: /Amina Hassan/i }).click();

    // Overview dashboard loads with BT-2026-01 & Escrow Balanced
    await expect(page.locator('main').getByText('BT-2026-01').first()).toBeVisible();
    await expect(page.locator('main').getByText(/Escrow Balanced/i).first()).toBeVisible();
    await assertAllVisibleImagesLoaded(page);
    await assertNoHorizontalOverflow(page);

    // Test Base Display Currency Opt-Out (switch to USD via Accessibility FAB)
    await page
      .getByRole('button', { name: 'Accessibility and display settings' })
      .click();
    await page.locator('#a11y-currency-select').selectOption('USD');
    await page
      .getByRole('button', { name: 'Close accessibility and display settings' })
      .click();
    await expect(page.locator('main').getByText(/≈.*(\$|\bUSD\b)/i).first()).toBeVisible();

    // Reset back to Deal Currency (EUR)
    await page
      .getByRole('button', { name: 'Accessibility and display settings' })
      .click();
    await page.getByRole('button', { name: /Reset Defaults/i }).click();
    await page
      .getByRole('button', { name: 'Close accessibility and display settings' })
      .click();

    if (testInfo.project.name === 'desktop-chromium') {
      await maybeCapture(page, '03-client-dashboard-desktop.png');
    } else {
      await maybeCapture(page, '03-client-dashboard-mobile.png');
    }

    // Milestones tab
    await navigateTab(page, 'Milestones', 'Milestones');
    await expect(
      page.getByText('Demolition, Site Prep & Wall Hacking').first()
    ).toBeVisible();

    // If Milestone 4 is still in draft, fund via Escrow Transfer modal
    const fundBtn = page.getByRole('button', { name: /Fund Milestone/i }).first();
    if (await fundBtn.isVisible()) {
      await fundBtn.click();
      await expect(page.locator('#mockpay-modal-title')).toBeVisible();
      await page.getByRole('button', { name: /Confirm Escrow Transfer/i }).click();
      await expect(page.locator('#mockpay-modal-title')).toBeHidden({ timeout: 15_000 });
    }

    // Verify PDF receipt certificate returns valid %PDF- bytes
    const pdfCheck = await page.evaluate(async () => {
      const resp = await fetch('/api/v1/milestones/1/certificate', {
        credentials: 'include',
      });
      const buf = new Uint8Array(await resp.arrayBuffer());
      const head = new TextDecoder().decode(buf.subarray(0, 5));
      return {
        status: resp.status,
        contentType: resp.headers.get('content-type'),
        head,
        size: buf.byteLength,
      };
    });
    expect(pdfCheck.status).toBe(200);
    expect(pdfCheck.contentType).toContain('application/pdf');
    expect(pdfCheck.head).toBe('%PDF-');
    expect(pdfCheck.size).toBeGreaterThan(1000);

    // Site Photos tab -> check Verified Original & signed images
    await navigateTab(page, 'Site Photos', 'Photos');
    await expect(page.getByText(/Verified Original/i).first()).toBeVisible();
    await assertAllVisibleImagesLoaded(page);
    if (testInfo.project.name === 'desktop-chromium') {
      await maybeCapture(page, '04-site-photos-desktop.png');
    }

    // Scope & Changes tab -> check BOQ & seeded VO-2026-001
    await navigateTab(page, 'Scope & Changes', 'Scope');
    await expect(page.getByText('BOQ-01').first()).toBeVisible();
    await expect(page.getByText('VO-2026-001').first()).toBeVisible();
    if (testInfo.project.name === 'desktop-chromium') {
      await maybeCapture(page, '05-scope-changes-desktop.png');
    }

    // Statements tab -> verify journal & client IP confidentiality redaction
    await navigateTab(page, 'Statements', 'Statements');
    await expect(page.getByText('JRN-2026-0001').first()).toBeVisible();
    await expect(page.getByText(/Redacted \(Confidential\)/i).first()).toBeVisible();
    await assertNoHorizontalOverflow(page);

    // Global Projects tab (30+30 showcase)
    if (testInfo.project.name === 'desktop-chromium') {
      await navigateTab(page, 'Global Projects', 'Global Projects');
      await expect(
        page.locator('main').getByRole('heading', { name: /Global/i }).first()
      ).toBeVisible();
      await assertAllVisibleImagesLoaded(page);
      await maybeCapture(page, '06-global-projects-desktop.png');
    }

    expect(consoleErrors).toEqual([]);
  });

  test('3. Contractor (Abdi Farah): Live Automated Cost Review VO + Offline Site Photo Sync', async ({
    page,
  }, testInfo) => {
    // Mutating contractor AI + offline sync journey runs once on desktop viewport to avoid duplicate mutations.
    if (testInfo.project.name !== 'desktop-chromium') return;

    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error' && isUnexpectedConsoleError(msg.text())) {
        consoleErrors.push(msg.text());
      }
    });

    await page.goto('/', { waitUntil: 'networkidle' });
    await enterPlatformIfSplash(page);
    await page.getByRole('button', { name: 'Nairobi', exact: true }).click();
    await page.getByRole('button', { name: /Abdi Farah/i }).click();
    await expect(page.locator('main').getByText('BT-2026-01').first()).toBeVisible();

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

  test('4. Mediator (Eng. David Ochieng, MRICS): Read-Only Site Photos & Full Compliance Statements', async ({
    page,
  }, testInfo) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error' && isUnexpectedConsoleError(msg.text())) {
        consoleErrors.push(msg.text());
      }
    });

    await page.goto('/', { waitUntil: 'networkidle' });
    await enterPlatformIfSplash(page);
    await page.getByRole('button', { name: 'Nairobi', exact: true }).click();
    await page.getByRole('button', { name: /Eng\. David Ochieng/i }).click();
    await expect(page.locator('main').getByText('BT-2026-01').first()).toBeVisible();

    // Site Photos must be read-only for Mediator (no file upload input)
    await navigateTab(page, 'Site Photos', 'Photos');
    await expect(page.locator('#site-proof-file-input')).toHaveCount(0);

    // Statements & Audit trail loads cleanly with unredacted compliance IPs
    await navigateTab(page, 'Statements', 'Statements');
    await expect(page.getByText('JRN-2026-0001').first()).toBeVisible();
    const auditText = await page.locator('main').innerText();
    expect(auditText).not.toContain('Redacted (Confidential)');
    expect(auditText).toMatch(/\b\d{1,3}(?:\.\d{1,3}){3}\b/);
    await assertNoHorizontalOverflow(page);

    if (testInfo.project.name === 'desktop-chromium') {
      await maybeCapture(page, '08-mediator-statements-desktop.png');
    }

    expect(consoleErrors).toEqual([]);
  });

  test('5. Fresh Client Registration + Multi-Currency (CHF) Create Project + Add BOQ + Escrow Funding', async ({
    page,
  }, testInfo) => {
    // Fresh registration onboarding runs once on desktop viewport to avoid duplicate account creation.
    if (testInfo.project.name !== 'desktop-chromium') return;

    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error' && isUnexpectedConsoleError(msg.text())) {
        consoleErrors.push(msg.text());
      }
    });

    await page.goto('/', { waitUntil: 'networkidle' });
    await enterPlatformIfSplash(page);
    await page.getByRole('button', { name: 'Create Account' }).click();

    // SEC-08b: Mediator must NOT be selectable during public signup
    const roleOptions = await page.locator('#auth-role option').allTextContents();
    expect(roleOptions.join(' ').toLowerCase()).not.toContain('mediator');

    // QA-2: Email must be cleared when switching to Register tab
    await expect(page.locator('#auth-email')).toHaveValue('');

    const uniqueEmail = `e2e.client.${Date.now()}@buildtrust-e2e.io`;
    await page.locator('#auth-name').fill('Elena Rossi');
    await page.locator('#auth-role').selectOption('client');
    await page.locator('#auth-email').fill(uniqueEmail);
    await page.locator('#auth-password').fill('BuildTrust!2026');
    await page.getByRole('button', { name: /Create Account/i }).last().click();

    // Welcoming onboarding state with Create Project button (no dead-end)
    await expect(
      page
        .getByRole('button', { name: /Create Renovation Project|New Project/i })
        .first()
    ).toBeVisible();
    await page
      .getByRole('button', { name: /Create Renovation Project|New Project/i })
      .first()
      .click();

    await expect(page.locator('#create-project-title')).toBeVisible();
    await page.locator('#new-proj-title').fill('Courtyard Residence Remodel');
    await page.locator('#new-proj-addr').fill('Site Ref: Residence 18B');
    await page.locator('#new-proj-currency').selectOption('CHF');
    await page.getByRole('button', { name: /Create Escrow Project/i }).click();

    await expect(page.getByText('Courtyard Residence Remodel').first()).toBeVisible({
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
