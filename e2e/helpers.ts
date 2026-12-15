import { expect, type Page } from '@playwright/test';
import * as fs from 'node:fs';
import * as path from 'node:path';

const SCREENSHOT_DIR = process.env.PLAYWRIGHT_SCREENSHOT_DIR || '';

// Valid 1x1 emerald PNG that decodes with naturalWidth === 1 in Chromium
export function makeValidTestPngBuffer(): Buffer {
  return Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    'base64'
  );
}

export async function maybeCapture(page: Page, filename: string): Promise<void> {
  if (!SCREENSHOT_DIR) return;
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  await page.screenshot({
    path: path.join(SCREENSHOT_DIR, filename),
    fullPage: false,
  });
}

export async function assertNoHorizontalOverflow(page: Page): Promise<void> {
  const metrics = await page.evaluate(() => {
    const overflow = document.documentElement.scrollWidth - document.documentElement.clientWidth;
    const mapEl = document.getElementById('global-hub-map');
    const mapRect = mapEl ? mapEl.getBoundingClientRect() : null;
    return {
      overflow,
      viewportWidth: window.innerWidth,
      mapLeft: mapRect ? Math.round(mapRect.left) : null,
      mapRight: mapRect ? Math.round(mapRect.right) : null,
    };
  });
  expect(metrics.overflow, 'Page must not overflow horizontally').toBeLessThanOrEqual(2);
  if (metrics.mapLeft !== null && metrics.mapRight !== null) {
    expect(
      metrics.mapLeft,
      'Map diagram container must not shift left of viewport'
    ).toBeGreaterThanOrEqual(-1);
    expect(
      metrics.mapRight,
      'Map diagram container must stay inside viewport width'
    ).toBeLessThanOrEqual(metrics.viewportWidth + 2);
  }
}

export async function assertAllVisibleImagesLoaded(page: Page): Promise<void> {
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

export function isUnexpectedConsoleError(text: string): boolean {
  // Initial unauthenticated /api/v1/auth/me probe legitimately returns 401 before demo launch
  return !text.includes('status of 401');
}

export async function openHubPickerIfSplash(page: Page): Promise<void> {
  const browseBtn = page.getByRole('button', { name: /Browse All 9 City Hubs/i });
  if (await browseBtn.isVisible({ timeout: 3000 }).catch(() => false)) {
    await browseBtn.click();
  }
}

export async function navigateTab(
  page: Page,
  desktopLabel: string,
  mobileLabel: string
): Promise<void> {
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
