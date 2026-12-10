import { test, expect } from '@playwright/test';

const SUBMIT_BTN = '#commentform input[type="submit"], #commentform button[type="submit"]';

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

  await page.waitForTimeout(1000);
  if (page.url().includes('wp-login.php')) {
    await page.locator('#user_login').fill('admin_user');
    await page.locator('#user_pass').fill('Test@12345');
    await page.locator('#wp-submit').click();
  }

  await expect(page).toHaveURL(/\/wp-admin\/?$/, { timeout: 20000 });
}

// Fills the public comment form (name/email only if the form asks for them)
async function fillCommentForm(page, commentText, browserTag) {
  await page.locator('#comment').fill(commentText);
  const authorInput = page.locator('#author');
  if (await authorInput.isVisible().catch(() => false)) {
    await authorInput.fill(`SQE Visitor ${browserTag}`);
    await page.locator('#email').fill(`visitor-${browserTag.toLowerCase()}@example.com`);
  }
}

// Submits a comment. WordPress blocks comments from the same IP within ~15s
// ("You are posting comments too quickly"), and 3 browsers share one IP,
// so on that message we wait and try again.
async function submitCommentWithFloodRetry(page, targetUrl, commentText, browserTag) {
  await expect(async () => {
    await page.goto(targetUrl, { waitUntil: 'domcontentloaded' });
    await fillCommentForm(page, commentText, browserTag);
    await page.locator(SUBMIT_BTN).first().click();

    const body = page.locator('body');
    let state = 'pending';
    await expect
      .poll(
        async () => {
          const text = await body.innerText().catch(() => '');
          if (text.includes(commentText) || /duplicate comment/i.test(text)) {
            state = 'ok';
          } else if (/too quickly/i.test(text)) {
            state = 'flood';
          } else {
            state = 'pending';
          }
          return state;
        },
        { timeout: 15000 }
      )
      .not.toBe('pending');

    expect(state).toBe('ok');
  }).toPass({ timeout: 100000, intervals: [16000] });
}

test.describe.serial('Module 4: Comments, Search & Validation (FR-08, FR-09, FR-11)', () => {
  const postUrls = {};

  test.beforeAll(async ({ browser }, testInfo) => {
    test.setTimeout(120000);

    // Create one published post per browser with comments enabled so TC-21..TC-24 have a clean target
    const context = await browser.newContext({ baseURL: testInfo.project.use.baseURL });
    const page = await context.newPage();
    const browserTag = testInfo.project.name.replace(/\s+/g, '-');
    const postTitle = `SQE Comment Search Target ${browserTag}`;

    await loginAsAdmin(page);
    await page.goto('/wp-admin/post-new.php', { waitUntil: 'domcontentloaded' });

    // Wait for the editor and switch off the Welcome Guide
    await page.waitForFunction(
      () => window.wp && window.wp.data && window.wp.data.select('core/editor'),
      null,
      { timeout: 40000 }
    );
    await page.evaluate(() => {
      const prefs = window.wp.data.dispatch('core/preferences');
      if (prefs && prefs.set) {
        prefs.set('core/edit-post', 'welcomeGuide', false);
        prefs.set('core/edit-post', 'welcomeGuideTemplate', false);
      }
    });

    const editorFrame = page.frameLocator('iframe[name="editor-canvas"]');
    const titleSelector = '.editor-post-title__input, [aria-label="Add title"]';
    const titleInFrame = editorFrame.locator(titleSelector).first();
    const titleDirect = page.locator(titleSelector).first();
    await expect(titleInFrame.or(titleDirect).first()).toBeVisible({ timeout: 40000 });

    await expect(async () => {
      const target = (await titleInFrame.isVisible()) ? titleInFrame : titleDirect;
      await target.click();
      await target.fill(postTitle);
      await expect(target).toHaveText(postTitle, { timeout: 2000 });
    }).toPass({ timeout: 20000 });

    await expect(page.locator('.components-modal__screen-overlay')).toHaveCount(0, { timeout: 10000 });

    await page.getByRole('region', { name: 'Editor top bar' }).getByRole('button', { name: 'Publish', exact: true }).click();
    const confirmBtn = page.locator('.editor-post-publish-panel__header-publish-button button');
    await expect(confirmBtn).toBeVisible({ timeout: 15000 });
    await confirmBtn.click();

    await expect(page.locator('.components-snackbar')).toContainText('Post published', { timeout: 15000 });

    // Grab the published post URL (View Post link, with a fallback to the editor's permalink)
    let href = null;
    try {
      const viewPostLink = page.locator('.post-publish-panel__postpublish-buttons a', { hasText: 'View Post' }).first();
      href = await viewPostLink.getAttribute('href', { timeout: 8000 });
    } catch (e) {
      href = null;
    }
    if (!href) {
      href = await page.evaluate(() => window.wp.data.select('core/editor').getPermalink());
    }
    postUrls[testInfo.project.name] = href;

    await context.close();
  });

  test('TC-21: Submit Valid Comment on Published Post (FR-08)', async ({ page }, testInfo) => {
    test.setTimeout(150000);

    const browserTag = testInfo.project.name.replace(/\s+/g, '-');
    const commentText = `Automated SQE verification comment from ${browserTag}`;
    const targetUrl = postUrls[testInfo.project.name];

    await submitCommentWithFloodRetry(page, targetUrl, commentText, browserTag);

    // Comment (live or awaiting moderation) is visible on the post page
    await expect(page.locator('body')).toContainText(/Automated SQE verification comment|Duplicate comment/i, { timeout: 15000 });
  });

  test('TC-22: Empty Comment Submission Validation (FR-11)', async ({ page }, testInfo) => {
    const targetUrl = postUrls[testInfo.project.name];
    await page.goto(targetUrl, { waitUntil: 'domcontentloaded' });

    // Fill name/email if required, but leave #comment empty
    const authorInput = page.locator('#author');
    if (await authorInput.isVisible().catch(() => false)) {
      await authorInput.fill('Empty Comment Tester');
      await page.locator('#email').fill('emptytest@example.com');
    }
    await page.locator('#comment').fill('');

    // The comment box has the HTML "required" attribute, so the browser would block the
    // submit itself. Turn off browser validation so WordPress's server-side check runs.
    await page.locator('#commentform').evaluate((form) => {
      form.noValidate = true;
      form.querySelectorAll('[required]').forEach((el) => el.removeAttribute('required'));
    });

    await page.locator(SUBMIT_BTN).first().click();

    // WordPress wp_die validation page for blank comment text
    await expect(page.locator('body')).toContainText(/Please type your comment|Error/i, { timeout: 15000 });
  });

  test('TC-23: Admin Comment Moderation - Approve & Trash (FR-08)', async ({ page }, testInfo) => {
    const browserTag = testInfo.project.name.replace(/\s+/g, '-');
    const commentText = `Automated SQE verification comment from ${browserTag}`;

    await loginAsAdmin(page);
    await page.goto('/wp-admin/edit-comments.php', { waitUntil: 'domcontentloaded' });

    const commentRow = page.locator('#the-comment-list tr.comment', { hasText: commentText }).first();
    await expect(commentRow).toBeVisible({ timeout: 15000 });

    // Hover over the comment row and approve if unapproved, then move to Trash
    await commentRow.hover();
    const approveLink = commentRow.locator('span.approve a');
    if (await approveLink.isVisible().catch(() => false)) {
      await approveLink.click();
      await page.waitForTimeout(800);
    }

    await commentRow.hover();
    await commentRow.locator('span.trash a').click();
    await expect(commentRow).toBeHidden({ timeout: 10000 });
  });

  test('TC-24: Site Search with Valid Keyword (FR-09)', async ({ page }, testInfo) => {
    const browserTag = testInfo.project.name.replace(/\s+/g, '-');
    const searchQuery = `SQE Comment Search Target ${browserTag}`;

    await page.goto(`/?s=${encodeURIComponent(searchQuery)}`, { waitUntil: 'domcontentloaded' });

    // A real result link must exist (not just the "Search results for: ..." heading)
    const resultLink = page.locator('a', { hasText: searchQuery }).first();
    await expect(resultLink).toBeVisible({ timeout: 15000 });
  });

  test('TC-25: Site Search with Non-Existent Keyword (FR-09)', async ({ page }) => {
    await page.goto('/?s=xyznonexistentkeyword999888', { waitUntil: 'domcontentloaded' });

    // WordPress adds the "search-no-results" class to <body> for any theme
    await expect(page.locator('body')).toHaveClass(/search-no-results/, { timeout: 15000 });

    // Theme wording differs (Twenty Twenty-Five says "nothing was found")
    await expect(page.locator('main')).toContainText(
      /Nothing Found|nothing was found|nothing matched|no results/i,
      { timeout: 15000 }
    );
  });

});