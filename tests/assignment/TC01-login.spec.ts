import { expect,test } from '@playwright/test';
import { LoginPage } from '../../pages/LoginPage';

import {
    INVALID_PASSWORD,
    INVALID_USERNAME,
    LOGIN_ERRORS,
    SHARED_PASSWORDF,
    SWAG_LABS_USERS
} from '../../test-data/users';


test.describe('TC01 - Sign in and confirm the Products page',()=>{

    test.afterEach(async ({page},testInfo)=>{
        const user=SWAG_LABS_USERS.find(({username})=>
            testInfo.title.includes(username),
        );

        const loginPage=new LoginPage(page);

        const currentUrl=page.url();

        const isProductUrl=new URL(currentUrl).pathname.includes('inventory.html');

        const productTitleVisible=await loginPage.productPageTitle.isVisible();


        const errorText=(await loginPage.errorMessage.allTextContents()).join(' ').trim();

        let actual:string;


        if(isProductUrl && productTitleVisible){
            actual=`Products page displayed at ${currentUrl}`;
        }else if(errorText){
            actual=`Login page displayed at ${currentUrl} with error message: ${errorText}`;
        }else{
            actual=`Expected page was not reached. Current URL: ${currentUrl}`;
        }

        const failureReason=testInfo.errors.map((message)=>message??'No failure message was provided').join('\n');


        const result={

            testCaseId:'TC01',
            username:user?.username??'Not applicable',
            expected:testInfo.title.includes('invalid password') || testInfo.title.includes('invalid username')?LOGIN_ERRORS.mismatch
            :testInfo.title.includes('empty password')?LOGIN_ERRORS.passwordRequired
            :testInfo.title.includes('empty username') || testInfo.title.includes('empty credentials')?LOGIN_ERRORS.usernameRequired
            :user?.expected.description ?? 'Complete the TC01 login scenario',
            actual,
            status:testInfo.status===testInfo.expectedStatus?'PASS':'FAIL',
            ...(failureReason ? {failureReason}:{}),
        };


        await testInfo.attach('TC01-execution-result.json',{
            body:Buffer.from(JSON.stringify(result,null,2)),
            contentType:'application/json',
        });
    });
    
    for(const user of SWAG_LABS_USERS){

        test(`TC01 - ${user.username}`,async ({page})=>{
            const loginPage=new LoginPage(page);

            await loginPage.goto();

            await expect(loginPage.usernameInput).toBeVisible();

            await expect(loginPage.passwordInput).toBeVisible();

            await expect(loginPage.loginButton).toBeVisible();

            await loginPage.login(user.username,user.password);

            if(user.expected.kind==='locked-out'){

                await expect(page).toHaveURL(/\/$/);

                await expect(loginPage.errorMessage).toContainText(user.expected.errorMessage);

                return;
            }

            await expect(page).toHaveURL(/\/inventory\.html(?:[?#].*)?$/);

            await expect(loginPage.productPageTitle).toBeVisible();

        });


        test(`TC01 - ${user.username} with invalid password`,async ({page})=>{
            const loginPage=new LoginPage(page);

            await loginPage.goto();

            await loginPage.login(user.username,INVALID_PASSWORD);

            await expect(page).toHaveURL(/\/$/);

            await expect(loginPage.errorMessage).toContainText(LOGIN_ERRORS.mismatch);

        });


        test(`TC01 - ${user.username} with empty password`,async ({page})=>{
            const loginPage=new LoginPage(page);

            await loginPage.goto();

            await loginPage.submitUsernameAndEmptyPassword(user.username);

            await expect(page).toHaveURL(/\/$/);
            await expect(loginPage.errorMessage).toContainText(LOGIN_ERRORS.passwordRequired);
        });
    }

    test('TC01 - invalid username with valid password',async ({page})=>{
        const loginPage=new LoginPage(page);

        await loginPage.goto();
        await loginPage.login(INVALID_USERNAME,SHARED_PASSWORDF);

        await expect(page).toHaveURL(/\/$/);
        await expect(loginPage.errorMessage).toContainText(LOGIN_ERRORS.mismatch);
    });

    test('TC01 - empty username with valid password',async ({page})=>{
        const loginPage=new LoginPage(page);

        await loginPage.goto();
        await loginPage.submitEmptyUsernameAndPassword(SHARED_PASSWORDF);

        await expect(page).toHaveURL(/\/$/);
        await expect(loginPage.errorMessage).toContainText(LOGIN_ERRORS.usernameRequired);
    });

    test('TC01 - empty username and password',async ({page})=>{
        const loginPage=new LoginPage(page);

        await loginPage.goto();
        await loginPage.usernameInput.clear();
        await loginPage.passwordInput.clear();
        await loginPage.loginButton.click();

        await expect(page).toHaveURL(/\/$/);
        await expect(loginPage.errorMessage).toContainText(LOGIN_ERRORS.usernameRequired);
    });

});