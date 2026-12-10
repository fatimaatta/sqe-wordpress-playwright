import { test, expect } from '@playwright/test';

async function loginAsAdmin(page) {
  await page.addLocatorHandler(
    page.locator('.components-modal__screen-overlay'),
    async (overlay) => {
      const closeBtn = overlay.getByRole('button', { name: 'Close' }).first();
      if (await closeBtn.isVisible().catch(() => false)) {
        await closeBtn.click();
      } else {
        await page.keyboard.press('Escape');
      }
    }
  );

  await page.goto('/wp-login.php', { waitUntil: 'load' });
  await page.locator('#user_login').fill('admin_user');
  await page.locator('#user_pass').fill('Test@12345');
  await page.locator('#wp-submit').click();

  // If WordPress reloaded wp-login.php (cookie check / focus race), submit once more
  await page.waitForTimeout(1000);
  if (page.url().includes('wp-login.php')) {
    await page.locator('#user_login').fill('admin_user');
    await page.locator('#user_pass').fill('Test@12345');
    await page.locator('#wp-submit').click();
  }

  await expect(page).toHaveURL(/\/wp-admin\/?$/, { timeout: 20000 });
}

async function setGutenbergTitle(page, titleText) {
  const editorFrame = page.frameLocator('iframe[name="editor-canvas"]');
  const titleInFrame = editorFrame.locator('.editor-post-title__input, [aria-label="Add title"]').first();
  const titleDirect = page.locator('.editor-post-title__input, [aria-label="Add title"]').first();

  await expect(titleInFrame.or(titleDirect)).toBeVisible({ timeout: 25000 });

  await expect(async () => {
    const target = (await titleInFrame.isVisible()) ? titleInFrame : titleDirect;
    await target.click();
    await target.fill(titleText);
    await expect(target).toHaveText(titleText, { timeout: 2000 });
  }).toPass({ timeout: 15000 });
}

async function saveOrPublishEditor(page, expectedSnackbarRegex) {
  const topBarBtn = page.getByRole('region', { name: 'Editor top bar' }).locator('.editor-post-publish-button__button');
  const confirmPanelBtn = page.locator('.editor-post-publish-panel__header-publish-button button');

  await expect(async () => {
    // If the pre-publish confirmation drawer is already open, click its Publish button directly
    if (await confirmPanelBtn.isVisible().catch(() => false)) {
      await confirmPanelBtn.click();
    } else {
      await topBarBtn.click();
      if (await confirmPanelBtn.isVisible({ timeout: 1500 }).catch(() => false)) {
        await confirmPanelBtn.click();
      }
    }
    await expect(page.locator('.components-snackbar')).toContainText(expectedSnackbarRegex, { timeout: 4000 });
  }).toPass({ timeout: 25000 });
}

test.describe.serial('Module 2: Post & Page Management (FR-04, FR-05, FR-11)', () => {

  test('TC-08: Create & Publish New Post (FR-04)', async ({ page }, testInfo) => {
    const postTitle = `SQE Post ${testInfo.project.name}`;
    await loginAsAdmin(page);
    await page.goto('/wp-admin/post-new.php', { waitUntil: 'domcontentloaded' });

    await setGutenbergTitle(page, postTitle);
    await saveOrPublishEditor(page, /Post published/);
  });

  test('TC-09: Edit & Update Existing Post (FR-04)', async ({ page }, testInfo) => {
    const originalTitle = `SQE Post ${testInfo.project.name}`;
    const updatedTitle = `${originalTitle} Updated`;

    await loginAsAdmin(page);
    await page.goto('/wp-admin/edit.php', { waitUntil: 'domcontentloaded' });

    await page.locator('#post-search-input').fill(originalTitle);
    await page.locator('#search-submit').click();

    await page.locator('a.row-title').first().click();

    await setGutenbergTitle(page, updatedTitle);
    await saveOrPublishEditor(page, /Post (updated|published)/);
  });

  test('TC-10: Delete Post / Move to Trash (FR-04)', async ({ page }, testInfo) => {
    const updatedTitle = `SQE Post ${testInfo.project.name} Updated`;

    await loginAsAdmin(page);
    await page.goto('/wp-admin/edit.php', { waitUntil: 'domcontentloaded' });

    await page.locator('#post-search-input').fill(updatedTitle);
    await page.locator('#search-submit').click();

    const postRow = page.locator('#the-list tr').first();
    await postRow.hover();
    await postRow.locator('a.submitdelete').click();

    await expect(page.locator('#message')).toContainText('moved to the Trash');
  });

  test('TC-11: Empty Post Title & Content Validation (FR-11)', async ({ page }) => {
    await loginAsAdmin(page);
    await page.goto('/wp-admin/post-new.php', { waitUntil: 'domcontentloaded' });

    const publishBtn = page.getByRole('region', { name: 'Editor top bar' }).getByRole('button', { name: 'Publish', exact: true });
    await expect(publishBtn).toBeVisible({ timeout: 15000 });
    await expect(publishBtn).toHaveAttribute('aria-disabled', 'true');
  });

  test('TC-12: Create & Publish New Page (FR-05)', async ({ page }, testInfo) => {
    const pageTitle = `SQE Page ${testInfo.project.name}`;
    await loginAsAdmin(page);
    await page.goto('/wp-admin/post-new.php?post_type=page', { waitUntil: 'domcontentloaded' });

    await setGutenbergTitle(page, pageTitle);
    await saveOrPublishEditor(page, /Page published/);
  });

  test('TC-13: Edit & Update Existing Page (FR-05)', async ({ page }, testInfo) => {
    const originalTitle = `SQE Page ${testInfo.project.name}`;
    const updatedTitle = `${originalTitle} Updated`;

    await loginAsAdmin(page);
    await page.goto('/wp-admin/edit.php?post_type=page', { waitUntil: 'domcontentloaded' });

    await page.locator('#post-search-input').fill(originalTitle);
    await page.locator('#search-submit').click();

    await page.locator('a.row-title').first().click();

    await setGutenbergTitle(page, updatedTitle);
    await saveOrPublishEditor(page, /Page (updated|published)/);
  });

  test('TC-14: Delete Page / Move to Trash (FR-05)', async ({ page }, testInfo) => {
    const updatedTitle = `SQE Page ${testInfo.project.name} Updated`;

    await loginAsAdmin(page);
    await page.goto('/wp-admin/edit.php?post_type=page', { waitUntil: 'domcontentloaded' });

    await page.locator('#post-search-input').fill(updatedTitle);
    await page.locator('#search-submit').click();

    const pageRow = page.locator('#the-list tr').first();
    await pageRow.hover();
    await pageRow.locator('a.submitdelete').click();

    await expect(page.locator('#message')).toContainText('moved to the Trash');
  });

});