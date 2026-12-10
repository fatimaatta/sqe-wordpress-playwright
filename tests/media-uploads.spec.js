import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';

// Valid 1x1 pixel PNG binary buffer
const VALID_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

async function loginAsAdmin(page) {
  await page.goto('/wp-login.php', { waitUntil: 'load' });
  await page.locator('#user_login').fill('admin_user');
  await page.locator('#user_pass').fill('Test@12345');
  await page.locator('#wp-submit').click();

  await page.waitForTimeout(1000);
  if (page.url().includes('wp-login.php')) {
    await page.locator('#user_login').fill('admin_user');
    await page.locator('#user_pass').fill('Test@12345');
    await page.locator('#wp-submit').click();
  }

  await expect(page).toHaveURL(/\/wp-admin\/?$/, { timeout: 20000 });
}

test.describe.serial('Module 3: Media Uploads & Reliability (FR-06, FR-11)', () => {
  const tempDir = path.join(process.cwd(), 'test-assets');

  test.beforeAll(() => {
    if (!fs.existsSync(tempDir)) {
      fs.mkdirSync(tempDir, { recursive: true });
    }
  });

  test('TC-16: Upload Valid Image (PNG) to Media Library (FR-06)', async ({ page }, testInfo) => {
    const fileName = `sqe-valid-${testInfo.project.name.replace(/\s+/g, '-')}.png`;
    const filePath = path.join(tempDir, fileName);
    fs.writeFileSync(filePath, Buffer.from(VALID_PNG_BASE64, 'base64'));

    await loginAsAdmin(page);
    await page.goto('/wp-admin/media-new.php?browser-uploader', { waitUntil: 'domcontentloaded' });

    await page.locator('#async-upload').setInputFiles(filePath);
    await page.locator('#html-upload').click();

    await expect(page).toHaveURL(/\/wp-admin\/upload\.php/, { timeout: 20000 });
    await expect(
      page.getByRole('checkbox', { name: fileName.replace('.png', '') }).first()
    ).toBeVisible({ timeout: 15000 });
  });

  test('TC-17: View & Delete Uploaded Media File (FR-06)', async ({ page }, testInfo) => {
    const baseName = `sqe-valid-${testInfo.project.name.replace(/\s+/g, '-')}`;

    await loginAsAdmin(page);
    await page.goto('/wp-admin/upload.php?mode=list', { waitUntil: 'domcontentloaded' });

    await page.locator('#media-search-input').fill(baseName);
    await page.locator('#search-submit').click();

    const mediaRow = page.locator('#the-list tr', { hasText: baseName }).first();
    await expect(mediaRow).toBeVisible({ timeout: 15000 });

    page.once('dialog', (dialog) => dialog.accept());

    await mediaRow.hover();
    await mediaRow.locator('a.submitdelete').click();

    await expect(page.locator('#message')).toContainText('permanently deleted', { timeout: 15000 });
  });

  test('TC-18: Unsupported File Type Rejection (.exe) (FR-11)', async ({ page }, testInfo) => {
    const badFileName = `invalid-script-${testInfo.project.name.replace(/\s+/g, '-')}.exe`;
    const badFilePath = path.join(tempDir, badFileName);
    fs.writeFileSync(badFilePath, 'MZ_DUMMY_EXECUTABLE_CONTENT');

    await loginAsAdmin(page);
    await page.goto('/wp-admin/media-new.php?browser-uploader', { waitUntil: 'domcontentloaded' });

    await page.locator('#async-upload').setInputFiles(badFilePath);
    await page.locator('#html-upload').click();

    await expect(page.locator('body')).toContainText(
      /not allowed to upload this file type|Sorry, this file type is not permitted/i,
      { timeout: 15000 }
    );
  });

});