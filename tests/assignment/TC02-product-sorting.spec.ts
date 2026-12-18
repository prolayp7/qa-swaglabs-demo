import {expect,test} from '@playwright/test';
import {LoginPage} from '../../pages/Loginpage';
import {ProductPage} from '../../pages/ProductPage';
import {
    findDuplicateNames,
    findMissingNames,
    isDescendingPriceOrder,
    parsePricesToCents
} from '../utils/priceUtils';
import {SWAG_LABS_USERS} from '../../test-data/users';

const testEvidance=new Map<string,Record<string,unknown>>();

test.describe('TC02 - Sort Products by Price high to low',()=>{
    test.afterEach(async ({page},testInfo)=>{
        const user=SWAG_LABS_USERS.find(candidate=>testInfo.title.includes(candidate.username));

        const failureReason=testInfo.errors.map(error=>error.message??'No failure message was found').join('\n');

        const evidance=testEvidance.get(testInfo.title)??{};


        await testInfo.attach('TC02-execution-result.json',{
            body:Buffer.from(JSON.stringify({
                testCaseID:'TC02',
                username:user?.username??'No applicable',
                testCategory:'functional',
                expectedResult:evidance.expectedResult ?? 'Sort products from high to low',
                actualResult:evidance.actualResult??'No TC02 result was recorded',
                status:evidance.status==='BLOCKED'?'BLOCKED':(testInfo.status==='passed'?'PASS':'FAIL'),
                actualPriceSequence:evidance.actualPriceSequence??[],
                ...(failureReason?{errorMessage:failureReason}:{})
            },null,2)),
            contentType:'application/json',
        });

       if(testInfo.status!=='passed'){
        const screenshot=await page.screenshot({fullPage:true});
        await testInfo.attach('TC02-failure-screenshot.png',{
            body:screenshot,
            contentType:'image/png'
        });
       }
    });


    for(const user of SWAG_LABS_USERS){
        if(user.expected.kind==='locked-out'){
            const lockedOutExpectation=user.expected;

            test(`TC02 - ${user.username} - blocked`,async({page},testInfo)=>{
                const loginPage=new LoginPage(page);
                testEvidance.set(testInfo.title,{
                    status:'BLOCKLED',
                    expectedResult:'Blocked:locked_out_user is not authenticated and can not access the sorting functionalities',
                    actualResul:'User remains on the login page due to the expected locked-out restriction'
                });

                await loginPage.goto();
                await loginPage.login(user.username,user.password);
                await expect(loginPage.errorMessage).toContainText(lockedOutExpectation.errorMessage);
                await expect(page).toHaveURL(/\/$/);
            });
        }

        test(`TC02 - 001 ${user.username} - sorting dropdown visible`,async({page},testInfo)=>{
            const loginPage=new LoginPage(page);
            const productPage=new ProductPage(page);
            testEvidance.set(testInfo.title,{
                status:'PASS',
                expectedResult:'Sorting dropdown is visible on the product page',
                actualResult:'Sorting dropdown was visble'
            });

            await loginPage.goto();
            await loginPage.login(user.username,user.password);
            await expect(page).toHaveURL(/\/inventory\.html(?:[?#].*)?$/);
            await expect(productPage.pageTitle).toBeVisible();
            await expect(productPage.sortingDropdown).toBeVisible();
        });


        test(`TC02 - 002 - ${user.username} - sorting option`,async({page},testInfo)=>{

            const loginPage=new LoginPage(page);
            const productPage=new ProductPage(page);

            await loginPage.goto();
            await loginPage.login(user.username,user.password);

            const labels=await productPage.getSortingOptionsLables();

            testEvidance.set(testInfo.title,{
                status:'PASS',
                expectedResult:'Dropdown includes the Name (A to Z),Name (Z to A) and Price (high to low)',
                actualResult:`Dropdown label:${labels.join(', ')}`
            });


            expect(labels).toEqual(expect.arrayContaining([
                'Name (A to Z)',
                'name (Z to A)',
                'Price (high to low)',
                'Price (low to high)'
            ]));
        });



        test(`TC02 - ${user.username} - primary product sorting`,async({page},testInfo)=>{
            const loginPage=new LoginPage(page);
            const productPage=new ProductPage(page);

            await loginPage.goto();
            await loginPage.login(user.username,user.password);

            await expect(page).toHaveURL(/\/inventory.html(?:[?#].*)?$/);
            await expect(productPage.pageTitle).toBeVisible();

            const baselineProducts=await productPage.getProducts();
            const baselineNames=baselineProducts.map(product=>product.name);
            const baselinePrices=baselineProducts.map(product=>product.displayedPrice);
            const baselinnePricevalues=parsePricesToCents(baselinePrices);

            expect(baselineNames.length).toBeGreaterThan(0);

            expect(baselineNames.length).toBe(await productPage.productNamesLocator.count());
            expect(baselineNames.length).toBe(await productPage.productPriceLocator.count());

            await productPage.sortPriceHighToLow();


            await expect(productPage.sortingDropdown).toHaveValue('hilo');

            const sortedProducts=await productPage.getProducts();

            const sortedNames=sortedProducts.map(product=>product.name);
            const sortedPrices=sortedProducts.map(product=>product.displayedPrice);

            const sortedPriceValue=parsePricesToCents(sortedPrices);

            testEvidance.set(testInfo.title,{
                status:'PASS',
                expectedResult:'Every adjacent price is greater than or equal to the next and remaining are unchanged',
                actualResult:'Price (high to low) was selected and the actual products remained complete and unchanged',
                actualPriceSequence:'sortedPrice'
            });


            expect(sortedNames.length).toBe(baselineNames.length);
            expect(findDuplicateNames(sortedNames)).toEqual([]);
            expect(findMissingNames(baselineNames,sortedNames)).toEqual([]);

            const baselinePriceByName=new Map(baselineProducts.map(product=>[product.name,product.displayedPrice]));
            const associationsMatch=sortedProducts.every(product=>baselinePriceByName.get(product.name)===product.displayedPrice
            );

            expect(associationsMatch).toBe(true);
            expect(isDescendingPriceOrder(sortedPriceValue)).toBe(true);

        });

        test(`TC02 - 003 ${user.username} - re-sort after navigation`,async({page},testInfo)=>{
            const loginPage=new LoginPage(page);
            const productPage=new ProductPage(page);

            await loginPage.goto();
            await loginPage.login(user.username,user.password);

            await page.goto('/cart.html');
            await page.goto('/inventory.html');


            await expect(productPage.sortingDropdown).toBeVisible();
            await productPage.sortPriceHighToLow();
            await expect(productPage.sortingDropdown).toHaveValue('hilo');


            const prices=await productPage.getProductsPrices();
            const priceValues=parsePricesToCents(prices);

            testEvidance.set(testInfo.title,{
                status:'PASS',
                expectedResult:'Sorting remains selectable after navigation.',
                actualResult:'Hilo was selected after returning to inventory',
                actualPriceSequence:prices
            });


            expect(isDescendingPriceOrder(priceValues)).toBe(true);
        });
    }
});
