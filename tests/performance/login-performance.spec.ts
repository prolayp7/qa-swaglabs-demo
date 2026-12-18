import {performance} from 'node:perf_hooks';
import { expect,test} from '@playwright/test';
import { LoginPage } from '../../pages/LoginPage';
import { SWAG_LABS_USERS,SHARED_PASSWORDF } from '../../test-data/users';


test.describe('Login Performance Tests',()=>{

    for(const user of SWAG_LABS_USERS){
        test(`EC01- Login performance for ${user.username}`,async({page},testInfo)=>{
            const loginPage=new LoginPage(page);
            await loginPage.goto('/');
            await loginPage.usernameInput.fill(user.username);
            await loginPage.passwordInput.fill(SHARED_PASSWORDF);

            const startedAt=performance.now();
            await loginPage.loginButton.click();

            let outcome:string;
            outcome='';
            if(user.expected.kind==='locked-out'){
                await expect(loginPage.errorMessage).toContainText(user.expected.errorMessage);

                await expect(page).toHaveURL(/\/$/);
                await expect(loginPage.productPageTitle).toBeVisible();
                outcome='Products Displayed';
            }

            const durationMs=Number(performance.now()-startedAt).toFixed(2);
            const result={
                username:user.username,
                outcome,
                durationMs
            };

            console.log(`[PERFORMANCE] ${result.username}:${result.durationMs} ms (${result.outcome})`);

            await testInfo.attach(`login-performance-${user.username}.json`,{
                body:Buffer.from(JSON.stringify(result,null,2)),
                contentType:'application/json'
            });
        });
    }


});