import {expect,test} from '@playwright/test';
import {LoginPage} from '../../pages/Loginpage';
import {ProductPage} from '../../pages/ProductPage';
import {SWAG_LABS_USERS} from '../../test-data/users';
import { resourceLimits } from 'node:worker_threads';

const testEvidance=new Map<string,Record<string,unknown>>();

test.describe('TC03 -  Add every product to cart',()=>{
    
    test.afterEach(async ({page},testInfo)=>{
        const user=SWAG_LABS_USERS.find(candidate=>testInfo.title.includes(candidate.username));
        const failureReason=testInfo.errors.map(error=>error.message??'No failure message was found').join('\n');
        const evidance=testEvidance.get(testInfo.title)??{};

        await testInfo.attach('TC03-executio-result.json',{
            body:Buffer.from(JSON.stringify({
                testCaseID:'TC03',
                username:user?.username??'No applicable',
                testCategory:'functional',
                expectedResult:evidance.expectedResult ?? 'Add every displayed product to cat and increment the cart exactly by one item',
                actualResult:evidance.actualResult??'No TC03 result was recorded',
                status:evidance.status==='BLOCKED'?'BLOCKED':(testInfo.status==='passed'?'PASS':'FAIL'),
                ...(evidance.productName ? {productName:evidance.productName}:{}),
                ...(evidance.expectedCartCount!==undefined ? {expectedCartCount:evidance.expectedCartCount}:{}),
                ...(evidance.actualCartCount!==undefined ? {actualCartCount:evidance.actualCartCount}:{}),
                ...(evidance.additionResults ? {additionResults:evidance.additionResults}:{}),
                ...(failureReason?{errorMessage:failureReason}:{})
            },null,2)),
            contentType:'application/json',
        });


        if(testInfo.status!=='passed'){
            await testInfo.attach('TC03-failure-screenshot.png',{
                body:await page.screenshot({fullPage:true}),
                contentType:'image/png'
            });
        }

    });


    for(const user of SWAG_LABS_USERS){
        if(user.expected.kind==='locked-out'){
            const lockedOutExpectation=user.expected;

            test(`TC03 - ${user.username} - blocked`,async ({page},testInfo)=>{
                const loginPage=new LoginPage(page);
                testEvidance.set(testInfo.title,{
                    status:'BLOCKLED',
                    expectedResult:'Blocked:locked_out_user remains blocked and can not access the product page',
                    actualResul:'Login returned the expected locked-out-user'
                }); 

                await loginPage.goto();
                await loginPage.login(user.username,user.password);
                await expect(loginPage.errorMessage).toContainText(lockedOutExpectation.errorMessage);
                await expect(page).toHaveURL(/\/$/);

            });
            continue;
        }

        test(`TC03 - 001 to 012 ${user.username} - add every product`,async({page},testInfo)=>{
            if(user.username==='standard_user'){
                test.setTimeout(60_000);
            }

            const loginPage=new LoginPage(page);
            const productPage=new ProductPage(page);

            await loginPage.goto();
            await loginPage.login(user.username,user.password);
            await expect(page).toHaveURL(/\/inventory\.html(?:[?#].*)?$/);
            await expect(productPage.pageTitle).toBeVisible();

            const productNames=await productPage.getProductsNames();
            expect(productNames.length).toBeGreaterThan(0);

            for(const name of productNames){
                await expect(productPage);
                await expect(productPage.getProductContainber(name)).toHaveCount(1);
                await expect(productPage.getAddToCartButton(name)).toBeVisible();
            }


            expect(await productPage.getCartCount()).toBe(0);

            const additionResults:Array<Record<string,unknown>>=[];

            for(const productName of productNames){
                const beforeCount=await productPage.getCartCount();
                const expectedCartCount=beforeCount+1;

                let errorMessage:string | undefined;

                try{
                    await productPage.addProductToCart(productName);

                    await expect.poll(()=>productPage.getCartCount(),{
                        timeout:5_000,
                        messge:`cart count didi not increased after adding ${productName}`,
                    }).toBe(expectedCartCount);

                    await expect(productPage.getRemoveButton(productName)).toBeVisible({
                        timeout:5_000
                    });
                 

                } catch(error){
                    errorMessage=error instanceof Error ? error.message:String(error);
                }


                const acutalCartCount=await productPage.getCartCount();
                const wasAdded=(await productPage.getRemoveButton(productName).count())>0;
                const passed=wasAdded && acutalCartCount===expectedCartCount;

                additionResults.push({
                    productName,
                    expectedCartCount,
                    acutalCartCount,
                    result:passed?'PASS':'FAIL',
                    ...(errorMessage?{errorMessage}:{}),
                });

                const failedProducts=additionResults.filter(result=>result.result==='FAIL');

                testEvidance.set(testInfo.title,{
                    status:failedProducts.length===0?'PASS':'FAIL',
                    additionResults,
                    expectedResult:'Every product has been added to the cart and the cart increaments after each successfull addition',
                    actualResult:failedProducts.length?`Add-to-cart failed:${failedProducts.map(item=>item.productname).join(',')}`:'All products were added successfully'
                });

                expect(failedProducts,'Products that did not added to the cart').toEqual([]);

            }
        });
    }

    test('TC03-011 to 012 - standard_user - only the seclected product changed',async({page},testInfo)=>{
        const loginPage=new LoginPage(page);
        const productPage=new ProductPage(page);
        const standardUser=SWAG_LABS_USERS.find(users=>users.username==='standard_user');

        if(!standardUser){
            throw Error('standard user must be available as an applicable centralized user');
        }


        await loginPage.goto();
        await loginPage.login(standardUser.username,standardUser.password);
        await expect(page).toHaveURL(/\/inventory\.html(?:[?#].*)?$/);

        const productNames=await productPage.getProductsNames();

        expect(productNames.length).toBeGreaterThan(1);
        const slectedName=productNames[0];

        await expect(productPage.getCartCount()).resolves.toBe(0);
        await productPage.addProductToCart(slectedName);
        await expect(productPage.getRemoveButton(slectedName)).toBeVisible();
        await expect.poll(()=>productPage.getCartCount()).toBe(1);
        
        for(const name of productNames.slice(1)){
            await expect(productPage.getAddToCartButton(name)).toBeVisible();
        }

        await expect(productPage.getAddToCartButton(slectedName)).toHaveCount(0);

        testEvidance.set(testInfo.title,{
            status:'PASS',
            expectedResult:'ONly the selected product changes to Remove and the cart count becomes one',
            actialResult:`Only ${slectedName} changed.Other products remain unchanged and retained the Add to cart state.`
        });

    });


});