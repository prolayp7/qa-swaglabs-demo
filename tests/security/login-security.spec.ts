import { expect, test } from '@playwright/test';
import { LoginPage } from '../../pages/LoginPage';
import { LOGIN_ERRORS, SHARED_PASSWORDF } from '../../test-data/users';

test.describe('Login security checks', () => {
    test('masks the password and does not persist it in the browser', async ({ page }) => {
        const loginPage = new LoginPage(page);

        await loginPage.goto();
        await expect(loginPage.passwordInput).toHaveAttribute('type', 'password');
        await loginPage.login('standard_user', SHARED_PASSWORDF);
        await expect(loginPage.productPageTitle).toBeVisible();

        const browserState = await page.evaluate(() => JSON.stringify({
            localStorage: Object.values(localStorage),
            sessionStorage: Object.values(sessionStorage),
            cookies: document.cookie,
        }));
        const cookieValues = (await page.context().cookies()).map(cookie => cookie.value).join('\n');

        expect(page.url()).not.toContain(SHARED_PASSWORDF);
        expect(browserState).not.toContain(SHARED_PASSWORDF);
        expect(cookieValues).not.toContain(SHARED_PASSWORDF);
    });

    test('uses a generic error for unknown credentials without echoing them', async ({ page }) => {
        const loginPage = new LoginPage(page);
        const username = 'unknown_security_test_user';
        const password = 'invalid_security_test_password';

        await loginPage.goto();
        await loginPage.login(username, password);

        await expect(loginPage.errorMessage).toHaveText(LOGIN_ERRORS.mismatch);
        await expect(page).toHaveURL(/\/$/);
        expect(await page.locator('body').innerText()).not.toContain(username);
        expect(await page.locator('body').innerText()).not.toContain(password);
    });

    test('clears the authenticated session on logout and blocks inventory access', async ({ page }) => {
        const loginPage = new LoginPage(page);

        await loginPage.goto();
        await loginPage.login('standard_user', SHARED_PASSWORDF);
        await expect(loginPage.productPageTitle).toBeVisible();

        await page.getByRole('button', { name: 'Open Menu' }).click();
        await page.getByText('Logout', { exact: true }).click();
        await expect(loginPage.usernameInput).toBeVisible();

        const sessionCookies = (await page.context().cookies())
            .filter(cookie => cookie.name === 'session-username');
        expect(sessionCookies).toHaveLength(0);

        await page.goto('/inventory.html');
        await expect(loginPage.usernameInput).toBeVisible();
        await expect(loginPage.productPageTitle).toBeHidden();
    });

    test('sets secure flags on the authentication cookie', async ({ page }) => {
        const loginPage = new LoginPage(page);

        await loginPage.goto();
        await loginPage.login('standard_user', SHARED_PASSWORDF);
        await expect(loginPage.productPageTitle).toBeVisible();

        const sessionCookies = (await page.context().cookies())
            .filter(cookie => cookie.name === 'session-username');
        expect(sessionCookies.length).toBeGreaterThan(0);

        const insecureFlags = sessionCookies.flatMap(cookie => [
            ...(!cookie.secure ? [`${cookie.name} is missing Secure`] : []),
            ...(!cookie.httpOnly ? [`${cookie.name} is missing HttpOnly`] : []),
            ...(!/^(Strict|Lax)$/.test(cookie.sameSite) ? [`${cookie.name} has an unsafe SameSite value`] : []),
        ]);
        expect(insecureFlags, insecureFlags.join(', ')).toEqual([]);
    });

    test('sets baseline browser security headers', async ({ request }) => {
        const response = await request.get('/');
        expect(response.ok()).toBe(true);

        const headers = response.headers();
        const requiredHeaders = [
            'strict-transport-security',
            'content-security-policy',
            'x-content-type-options',
            'referrer-policy',
        ];
        const missingSecurityControls = requiredHeaders.filter(header => !headers[header]);
        const hasFrameProtection = Boolean(headers['x-frame-options'])
            || /\bframe-ancestors\b/i.test(headers['content-security-policy'] ?? '');
        if (!hasFrameProtection) {
            missingSecurityControls.push('x-frame-options or CSP frame-ancestors');
        }
        if (headers['x-content-type-options'] && headers['x-content-type-options'] !== 'nosniff') {
            missingSecurityControls.push('x-content-type-options: nosniff');
        }

        expect(missingSecurityControls, `Missing or misconfigured security controls: ${missingSecurityControls.join(', ')}`).toEqual([]);
    });
});
