import { test, expect } from '@playwright/test';

test.describe('Module 1: Authentication & User Roles (FR-01, FR-02, FR-03, FR-07)', () => {

  test('TC-01: Valid Admin Login (FR-01)', async ({ page }) => {
    await page.goto('/wp-login.php');
    await page.locator('#user_login').fill('admin_user');
    await page.locator('#user_pass').fill('Test@12345');
    await page.locator('#wp-submit').click();

    await expect(page).toHaveURL(/\/wp-admin\/?$/);
    await expect(page.locator('#wpadminbar')).toContainText('Howdy, admin_user');
  });

  test('TC-02: Invalid Password Login (FR-02)', async ({ page }) => {
    await page.goto('/wp-login.php');
    await page.locator('#user_login').fill('admin_user');
    await page.locator('#user_pass').fill('WrongPass123');
    await page.locator('#wp-submit').click();

    const errorBox = page.locator('#login_error');
    await expect(errorBox).toBeVisible();
    await expect(errorBox).toContainText('The password you entered for the username admin_user is incorrect');
  });

  test('TC-03: Empty Credentials Validation (FR-02)', async ({ page }) => {
    await page.goto('/wp-login.php');
    await page.locator('#user_login').fill('');
    await page.locator('#user_pass').fill('');
    await page.locator('#wp-submit').click();

    // Verify HTML5 required validation prevents submission and stays on login page
    await expect(page.locator('#user_login')).toHaveAttribute('required', 'required');
    await expect(page.locator('#user_login')).toBeFocused();
    await expect(page).toHaveURL(/wp-login\.php/);
  });

  test('TC-04: User Logout & Session Termination (FR-03)', async ({ page }) => {
    await page.goto('/wp-login.php');
    await page.locator('#user_login').fill('admin_user');
    await page.locator('#user_pass').fill('Test@12345');
    await page.locator('#wp-submit').click();
    await expect(page).toHaveURL(/\/wp-admin\/?$/);

    // Extract logout URL and decode HTML entities (&amp; -> &)
    const rawLogoutUrl = await page.locator('#wp-admin-bar-logout a').getAttribute('href');
    const logoutUrl = rawLogoutUrl.replace(/&amp;/g, '&');
    await page.goto(logoutUrl);

    // If WordPress asks "Do you really want to log out?", click the confirm link
    const confirmLink = page.locator('a[href*="action=logout"]');
    if (await confirmLink.isVisible({ timeout: 2000 }).catch(() => false)) {
      await confirmLink.click();
    }

    await expect(page).toHaveURL(/loggedout=true/);
    await expect(page.locator('.message')).toContainText('You are now logged out');

    // Attempt to go back and verify dashboard is not accessible
    await page.goBack();
    await expect(page).not.toHaveURL(/\/wp-admin\/?$/);
  });

  test('TC-05: Subscriber Unauthorized Admin Access (FR-07)', async ({ page }) => {
    await page.goto('/wp-login.php');
    await page.locator('#user_login').fill('subscriber_user');
    await page.locator('#user_pass').fill('Test@12345');
    await page.locator('#wp-submit').click();
    await expect(page).toHaveURL(/\/wp-admin\/profile\.php/);

    // Attempt to access post creation URL directly
    await page.goto('/wp-admin/post-new.php');

    // Verify WordPress blocks access and displays permission error
    await expect(page.locator('body')).toContainText('Sorry, you are not allowed to access this page.');
  });

  test('TC-06: Contributor Publish Restriction (FR-07)', async ({ page }) => {
    test.setTimeout(60000); // Allow extra time for Gutenberg editor under parallel load

    await page.goto('/wp-login.php');
    await page.locator('#user_login').fill('contributor_user');
    await page.locator('#user_pass').fill('Test@12345');
    await page.locator('#wp-submit').click();
    await expect(page).toHaveURL(/\/wp-admin\/?$/);

    await page.goto('/wp-admin/post-new.php');

    // Dismiss Gutenberg "Welcome to the block editor" modal if it pops up
    const closeWelcomeBtn = page.getByRole('button', { name: 'Close' });
    if (await closeWelcomeBtn.isVisible({ timeout: 5000 }).catch(() => false)) {
      await closeWelcomeBtn.click();
    }

    // Wait for editor title box (handles both iframe and direct DOM)
    const editorFrame = page.frameLocator('iframe[name="editor-canvas"]');
    const titleInFrame = editorFrame.getByRole('textbox', { name: 'Add title' });
    const titleDirect = page.getByRole('textbox', { name: 'Add title' });

    await expect(titleInFrame.or(titleDirect)).toBeVisible({ timeout: 20000 });
    if (await titleInFrame.isVisible()) {
      await titleInFrame.fill('Contributor Draft');
    } else {
      await titleDirect.fill('Contributor Draft');
    }

    // Verify top-right button says "Submit for Review" instead of "Publish"
    const submitBtn = page.getByRole('button', { name: 'Submit for Review' });
    await expect(submitBtn).toBeVisible();
  });

});