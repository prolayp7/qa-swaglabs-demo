import {performance} from 'node:perf_hooks';
import {expect,test} from '@playwright/test';
import {CartPage} from '../../pages/CartPage';
import {CheckoutPage} from '../../pages/CheckoutPage';
import {LoginPage} from '../../pages/LoginPage';
import {ProductPage} from '../../pages/ProductPage';
import {OrderConfirmationPage} from '../../pages/OrderConfirmationPage';
import {
    VALID_CHECKOUT_CUSTOMER
} from '../../test-data/checkoutData';
import {SWAG_LABS_USERS} from '../../test-data/users';
import {createCheckoutTotals,type CheckoutExpectedItem} from '../utils/checkoutUtils';
import {parsePricesToCents, parsePriceToCents} from '../utils/priceUtils';
import {
    CONFIRMATION_URL_SUFFIX,
    CONFIRMATION_TITLE,
    CONFIRMATION_HEADING,
    CONFIRMATION_MESSAGE,
    CONFIRMATION_INDICATOR_ALT,
    type OrderCompletionTiming,
} from '../utils/orderUtils';


interface OrderConfirmationEvidance{
    status:'PASS' | 'FAIL' | 'BLOCKED';
    finishClickCount:number;
    expectedOverviewUrl:string;
    actualUrl:string;
    expectedConfirmationHeadinh:string;
    actualConfirmationHeading:string | null;
    expectedConfirmationMessage:string;
    actualConfirmationMessage:string;
    expectedIndicatorAlt:string;
    actualIndicatorAlt:string | null;
    refreshSupported:boolean | null;
    failureCategory:string;
    failureReason:string;
    performance:Partial<OrderCompletionTiming>
}

function createEmptyEvidance(status:'PASS' | 'FAIL' | 'BLOCKED'):OrderConfirmationEvidance{
    return {
        status,
        finishClickCount:0,
        expectedOverviewUrl:CONFIRMATION_URL_SUFFIX,
        actualUrl:'',
        expectedConfirmationHeadinh:CONFIRMATION_HEADING,
        actualConfirmationHeading:null,
        expectedConfirmationMessage:CONFIRMATION_MESSAGE,
        actualConfirmationMessage:'',
        expectedIndicatorAlt:CONFIRMATION_INDICATOR_ALT,
        actualIndicatorAlt:null,
        refreshSupported:null,
        failureCategory:'None',
        failureReason:'',        
        performance:{},
    };
}

function createExpectedCheckoutItems(products:readonly {name:string; displayedPrice:string}[]):CheckoutExpectedItem[]{
    return products.map(product=>{
        const priceIncents=parsePriceToCents(product.displayedPrice);
        if(priceIncents===null){
            throw new Error(`Invalid product price for ${product.name}:${product.displayedPrice}`);
        }

        return{
            name:product.name,
            displayedPrice:product.displayedPrice,
            priceInCents:priceIncents,
            quantity:1
        };
    });
}

const testEvidance=new Map<string,OrderConfirmationEvidance>();


test.describe('TC06 - Complete order and verify confirmation',()=>{
    test.afterEach(async({page},testInfo)=>{
        const user=SWAG_LABS_USERS.find(candidate=>testInfo.title.includes(candidate.username));
        const evidance=testEvidance.get(testInfo.title)??createEmptyEvidance(testInfo.status==='passed'?'PASS':'FAIL');

        if(evidance.status==='PASS' && testInfo.status!=='passed'){
            evidance.status='FAIL';
            evidance.failureCategory='Automation failure';
        }

        const assertionErrors=testInfo.errors.map(error=>error.message??'No failure message was provided').join('\n');

        await testInfo.attach('TC05-execution-result.json',{
            body:Buffer.from(JSON.stringify({
                testCaseID:'TC06',
                username:user?.username??'No applicable',
                testCategory:'functional',
                status:evidance.status,
                orderCompletionStatus:
                    evidance.status==='PASS' ? 'CONFIRMED' : evidance.status==='BLOCKED' ?'BLOCKED':'NOT CONFIRMED',
                finishClickCount:evidance.finishClickCount,
                expectedOverviewUrl:CONFIRMATION_URL_SUFFIX,
                actualUrl:evidance.actualUrl || page.url(),
                expectedConfirmationHeadinh:evidance.expectedConfirmationHeadinh,
                actualConfirmationHeading:evidance.actualConfirmationHeading,
                expectedConfirmationMessage:evidance.expectedConfirmationMessage,
                actualConfirmationMessage:evidance.actualConfirmationMessage,
                expectedIndicatorAlt:evidance.expectedIndicatorAlt,
                actualIndicatorAlt:evidance.actualIndicatorAlt,
                refreshSupported:evidance.refreshSupported,
                failureCategory:evidance.status==='PASS'?'None':evidance.failureCategory,
                failureReason:evidance.status==='PASS'?'':evidance.failureReason,
                performanceOberservation:evidance.performance
            },null,2)),
            contentType:'application/json',
        });


        if(testInfo.status!=='passed'){
            await testInfo.attach('TC06-failure-screenshot.png',{
                body:await page.screenshot({fullPage:true}),
                contentType:'image/png'
            });
        }
    });


     for(const user of SWAG_LABS_USERS){
        if(user.expected.kind==='locked-out'){
            const lockedOutExpectation=user.expected;
            test(`TC05 - ${user.username} - blocked`,async ({page},testInfo)=>{
                const loginPage=new LoginPage(page);
                testEvidance.set(testInfo.title,{
                    ...createEmptyEvidance('BLOCKED'),
                    failureCategory:'Authentication restriction',
                    failureReason:'locked_out_user cannot access the product page',
                });

                await loginPage.goto();
                await loginPage.login(user.username,user.password);
                await expect(loginPage.errorMessage).toContainText(lockedOutExpectation.errorMessage);
                await expect(page).toHaveURL(/\/$/);
            });
            continue;
        }

        test(`TC06 - 001 - ${user.username} -complete order`,async({page},testInfo)=>{
            const loginPage=new LoginPage(page);
            const productPage=new ProductPage(page);
            const cartPage=new CartPage(page);
            const checkoutPage=new CheckoutPage(page);
            const confirmationPage=new OrderConfirmationPage(page);
            const evidance=createEmptyEvidance('PASS');
            testEvidance.set(testInfo.title,evidance);
            const totalStartedAt=performance.now();

            await loginPage.goto();
            await loginPage.login(user.username,user.password);
            await expect(page).toHaveURL(/\/inventory\.html(?:[?#].*)?$/);
            await expect(productPage.pageTitle).toBeVisible();

            const actualProducts=await productPage.getProducts();
            expect(actualProducts.length).toBeGreaterThan(0);

            const expectedItems=createExpectedCheckoutItems(actualProducts);

            for(const name of expectedItems.map(item=>item.name)){
                await productPage.addProductToCart(name);
            }

            try{
                await expect.poll(()=>productPage.getCartCount()).toBe(expectedItems.length);
            }catch(error){
                evidance.status='FAIL';
                evidance.actualUrl=page.url();
                evidance.failureCategory='Incorrect cart count';
                evidance.failureReason=error instanceof Error ? error.message:String(error);
                throw error;
            }

            await cartPage.openCart();
            await expect(page).toHaveURL(/\/cart\.html(?:[?#].*)?$/);
            await expect(cartPage.pageTitle).toContainText('Cart');

            const cartItems=await cartPage.getCartItems();

            try{
                for(const expectedItem of expectedItems){
                    const actualItem=cartItems.find(item=>item.name===expectedItem.name);
                    await expect(actualItem).toBeDefined();
                    expect(actualItem?.displayedPrice).toBe(expectedItem.displayedPrice);
                    expect(actualItem?.quantity).toBe(1);
                }
            }catch(error){
                evidance.status='FAIL';
                evidance.actualUrl=page.url();
                evidance.failureCategory='Incorrect cart price or quantity';
                evidance.failureReason=error instanceof Error ? error.message:String(error);
                throw error;
            }

            await checkoutPage.openCheckout();
            await expect(page).toHaveURL(/\/checkout-step-one\.html(?:[?#].*)?$/);
            await expect(checkoutPage.pageTitle).toContainText('Checkout: Your Information');
            await checkoutPage.fillCustomerInformation(VALID_CHECKOUT_CUSTOMER);
            await checkoutPage.continueToOverview();

            const overviewItems=await checkoutPage.getOverviewItems();
            expect(overviewItems).toHaveLength(expectedItems.length);
            try{
                for(const expectedItem of expectedItems){
                    const actualItem=overviewItems.find(item=>item.name===expectedItem.name);
                    await expect(actualItem).toBeDefined();
                    expect(actualItem?.displayedPrice).toBe(expectedItem.displayedPrice);
                    expect(actualItem?.quantity).toBe(1);
                }
            }catch(error){
                evidance.status='FAIL';
                evidance.actualUrl=page.url();
                evidance.failureCategory='Incorrect cart price or quantity in summary page';
                evidance.failureReason=error instanceof Error ? error.message:String(error);
                throw error;
            }

            const summary=await checkoutPage.getSummary();
            const actualSubtotal=parsePricesToCents([summary.displayedSubtotal])[0];
            const actualTax=parsePricesToCents([summary.displayedTax])[0];
            const actualGrandTotal=parsePricesToCents([summary.displayedGrandTotal])[0];
            if(actualSubtotal===null || actualTax===null || actualGrandTotal===null){
                evidance.status='FAIL';
                evidance.failureCategory='Incorrect checkout finnacial page';
                evidance.failureReason='malformed checkout summary:${JSON.stringfy(summary)}';
                throw new Error(evidance.failureReason);
            }

            const totals=createCheckoutTotals(expectedItems);
            expect(actualSubtotal).toBe(totals.subtotalInCents);
            expect(actualTax).toBe(totals.taxInCents);
            expect(actualGrandTotal).toBe(totals.grandtotalInCents);

            await expect(checkoutPage.finishButton).toBeVisible();
            await expect(checkoutPage.finishButton).toBeEnabled();

            await expect(checkoutPage.finishButton).toHaveAttribute('data-test','finish');
            await expect(checkoutPage.finishButton).toHaveAccessibleName('Finish');

            const beforeFinishClickAt=performance.now();
            evidance.performance.beforeFinishClickMs=Number(((beforeFinishClickAt-totalStartedAt)).toFixed(2));

            evidance.finishClickCount=1;
            await checkoutPage.finishButton.click();

            try{
                await confirmationPage.waitForConfirmationPage();
            }catch(error){
                evidance.status='FAIL';
                evidance.actualUrl=page.url();
                evidance.failureCategory=evidance.actualUrl.includes(CONFIRMATION_URL_SUFFIX)?'Confirmation page not displayed':'Order subimission navigation failed';
                evidance.failureReason=error instanceof Error ? error.message:String(error);
                throw error;
            }

            evidance.performance.confirmationNavigationMs=Number((performance.now()-beforeFinishClickAt).toFixed(2));

            await expect(page).toHaveURL(`${CONFIRMATION_URL_SUFFIX}`);
            evidance.actualUrl=await confirmationPage.getCurrentUrl();

            const headingStartedAt=performance.now();
            const actualHeading=await confirmationPage.getConfirmationHeading();
            evidance.actualConfirmationHeading=actualHeading;
            evidance.performance.confirmationNavigationMs=Number((performance.now()-headingStartedAt).toFixed(2));

            await expect(confirmationPage.confirmationHeading).toContainText(CONFIRMATION_HEADING);

            const messgeStartedAt=performance.now();
            const actualMessage=await confirmationPage.getConfirmationMessage();
            evidance.actualConfirmationMessage=actualMessage;
            evidance.performance.confirmationNavigationMs=Number((performance.now()-messgeStartedAt).toFixed(2));

            await expect(confirmationPage.confirmationMessage).toContainText(CONFIRMATION_MESSAGE);
            await expect(confirmationPage.pageTitle).toBeVisible();
            await expect(confirmationPage.confirmationIndicator).toBeVisible();
            await expect(confirmationPage.confirmationIndicator).toHaveAttribute('alt',CONFIRMATION_INDICATOR_ALT);

            await expect(confirmationPage.backHomeButton).toBeVisible();
            evidance.actualIndicatorAlt=await confirmationPage.getConfirmationIndicatorAlt();

            const applicationError=page.locator('[data-test="error"]');
            await expect(applicationError).toHaveCount(0);


            try{
                await page.reload();
                await confirmationPage.waitForConfirmationPage();
                await expect(page).toHaveURL(`${CONFIRMATION_URL_SUFFIX}`);
                await expect(confirmationPage.confirmationHeading).toContainText(CONFIRMATION_HEADING);
                evidance.refreshSupported=true;
            }catch(error){
                evidance.refreshSupported=false;
                evidance.status='FAIL';
                evidance.actualUrl=page.url();
                evidance.failureCategory='Automation failure';
                evidance.failureReason=`Confirmation page was nbot accessible after refresh: `+`${error instanceof Error ? error.message:String(error)}`;
                throw error;
            }


            evidance.performance.totalCompleteMs=Number((performance.now()-totalStartedAt).toFixed(2));


        });
     }
});







