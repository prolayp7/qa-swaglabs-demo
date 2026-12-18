import {performance} from 'node:perf_hooks';
import {expect,test} from '@playwright/test';
import {CartPage} from '../../pages/CartPage';
import {CheckoutPage} from '../../pages/CheckoutPage';
import {LoginPage} from '../../pages/LoginPage';
import {ProductPage} from '../../pages/ProductPage';
import {
    VALID_CHECKOUT_CUSTOMER,
    CHECKOUT_INFORMATION_REGRESSION_CASE
} from '../../test-data/checkoutData';
import {CheckoutExpectedItem,createCheckoutTotals} from '../utils/checkoutUtils';
import {SWAG_LABS_USERS} from '../../test-data/users';
import {findDuplicateNames,parsePricesToCents,formatCents} from '../utils/priceUtils';

interface CheckoutEvidance{
    status:'PASS' | 'FAIL' | 'BLOCKED';
    customer:typeof VALID_CHECKOUT_CUSTOMER;
    expectedProductCount:number;
    actualProductCount:number;
    expectedNames:string[];
    actualNames:string[];
    expectedPrices:number[];
    actaualPrices:(number | null)[];
    expectedQuantities:number[];
    actualQuantitues:number[];
    missingNames:string[];
    unexpectedNames:string[];
    duplicateNames:string[];
    incorrectPrices:string[];
    incorrectQuanties:string[];
    expectedSubtotal:number;
    actualSubtotal:number;
    expectedTax:number;
    actualTax:number;
    expectedGrandtotal:number;
    actualGrandtotal:number;
    failureCategory:string;
    failureReason:string;
    performance:Record<string,number>;
}


function createEmptyEvidance(status:'PASS' | 'FAIL' | 'BLOCKED'):CheckoutEvidance{
    return {
        status,
        customer: VALID_CHECKOUT_CUSTOMER,
        expectedProductCount:0,
        actualProductCount:0,
        expectedNames:[],
        actualNames:[],
        expectedPrices:[],
        actaualPrices:[],
        expectedQuantities:[],
        actualQuantitues:[],
        missingNames:[],
        unexpectedNames:[],
        duplicateNames:[],
        incorrectPrices:[],
        incorrectQuanties:[],
        expectedSubtotal:0,
        actualSubtotal:0,
        expectedTax:0,
        actualTax:0,
        expectedGrandtotal:0,
        actualGrandtotal:0,
        failureCategory:'None',
        failureReason:'',
        performance:{},
    };
}

function createExpectedCheckoutItems(products:readonly {name:string,displayedPrice:string} []):CheckoutExpectedItem[]{
    return products.map(product=>{
        const priceInCents=parsePricesToCents([product.displayedPrice])[0];
        if(priceInCents===null){
            throw new Error(`Invalid price for the ${product.name}`);
        }

        return{
            name:product.name,
            displayedPrice:product.displayedPrice,
            priceInCents:priceInCents,
            quantity:1
        };
    });
}

const testEvidance=new Map<string,CheckoutEvidance>();

test.describe('TC05 - Checkout Information and Order Overview Validation',()=>{
    test.afterEach(async({page},testInfo)=>{
        const user=SWAG_LABS_USERS.find(candidate=>testInfo.title.includes(candidate.username));
        const evidance=testEvidance.get(testInfo.title)??createEmptyEvidance(testInfo.status==='passed'?'PASS':'FAIL');

        const assertionErrors=testInfo.errors.map(error=>error.message??'No failure message was provided').join('\n');

        if(assertionErrors){
            evidance.failureReason=evidance.failureReason || assertionErrors;
        }


        await testInfo.attach('TC05-execution-result.json',{
            body:Buffer.from(JSON.stringify({
                testCaseID:'TC05',
                username:user?.username??'No applicable',
                testCategory:'functional',
                status:evidance.status,
                customer:evidance.customer,
                productCount:{
                    expect:evidance.expectedProductCount,
                    actual:evidance.actualProductCount
                },
                expectedProductNames:evidance.expectedNames,
                actualProductName:evidance.actualNames,
                expectedPrices:evidance.expectedPrices,
                actualPrices:evidance.actaualPrices,
                expectedQuantities:evidance.expectedQuantities,
                actualQuantities:evidance.actualQuantitues,
                unExpectedNames:evidance.unexpectedNames,
                duplicatedNames:evidance.duplicateNames,
                incorrectPrices:evidance.incorrectPrices,
                incorrectQuantities:evidance.incorrectQuanties,
                financialValidation:{
                    expectedSubtotal:evidance.expectedSubtotal,
                    actualSubtotal:evidance.actualSubtotal,
                    expectedTax:evidance.expectedTax,
                    actualTax:evidance.actualTax,
                    expectedGrandtotal:evidance.expectedGrandtotal,
                    actualGrandtotal:evidance.actualGrandtotal,
                },
                failureCategory:evidance.status==='PASS'?'None':evidance.failureCategory,
                failureReason:evidance.status==='PASS'?'':evidance.failureReason,
                performanceOberservation:evidance.performance
            },null,2)),
            contentType:'application/json',
        });

        if(testInfo.status!=='passed'){
            await testInfo.attach('TC05-failure-screenshot.png',{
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

        test(`TC05 - 001 - ${user.username} - primary checkout`,async({page},testInfo)=>{
            const loginPage=new LoginPage(page);
            const productPage=new ProductPage(page);
            const cartPage=new CartPage(page);
            const checkoutPage=new CheckoutPage(page);
            const evidance=createEmptyEvidance('PASS');
            evidance.customer=VALID_CHECKOUT_CUSTOMER;
            testEvidance.set(testInfo.title,evidance);
            const totalStartedAt=performance.now();

            await loginPage.goto();
            await loginPage.login(user.username,user.password);
            await expect(page).toHaveURL(/\/inventory\.html(?:[?#].*)?$/);
            await expect(productPage.pageTitle).toBeVisible();

            const actualProducts=await productPage.getProducts();
            expect(actualProducts.length).toBeGreaterThan(0);

            const expectedItems=createExpectedCheckoutItems(actualProducts);

            evidance.expectedNames=expectedItems.map(product=>product.name);
            evidance.expectedPrices=expectedItems.map(product=>product.priceInCents);
            evidance.expectedQuantities=expectedItems.map(product=>product.quantity);
            evidance.expectedProductCount=expectedItems.reduce((total,item)=>total+item.quantity,0);

            expect(await productPage.getCartCount()).toBe(0);
            for(const name of expectedItems.map(item=>item.name)){
                await productPage.addProductToCart(name);
            }

            try{
                await expect.poll(()=>productPage.getCartCount()).toBe(expectedItems.length);
            }catch(error){
                evidance.status='FAIL';
                evidance.actualProductCount=await productPage.getCartCount();
                evidance.actualNames=await productPage.getProductsNames();
                evidance.failureCategory='Incorrect cart count';
                evidance.failureReason=error instanceof Error ? error.message:String(error);
            }


            await cartPage.openCart();
            await expect(page).toHaveURL(/\/cart\.html(?:[?#].*)?$/);
            await expect(cartPage.pageTitle).toContainText('Cart');

            const cartItems=await cartPage.getCartItems();
            evidance.actualProductCount=await cartItems.reduce((total,item)=>total+item.quantity,0);
            evidance.actualNames=await cartItems.map(item=>item.name);
            evidance.actaualPrices=parsePricesToCents(cartItems.map(item=>item.displayedPrice));
            evidance.actualQuantitues=await cartItems.map(item=>item.quantity);
            try{
                expect(cartItems).toHaveLength(expectedItems.length);
                for(const expectedItem of expectedItems){
                    const matchingCartItem=cartItems.find(item=>item.name===expectedItem.name);
                    expect(matchingCartItem).toBeDefined();
                    expect(matchingCartItem?.displayedPrice).toBe(expectedItem.displayedPrice);
                    expect(matchingCartItem?.quantity).toBe(1);
                }
            }catch(error){
                evidance.status='FAIL';
                evidance.failureReason=error instanceof Error ? error.message:String(error);
                const incorrectPrice=cartItems.some(item=>{
                    const expectedItem=expectedItems.find(itemP=>itemP.name===item.name);
                    return Boolean(expectedItem && item.displayedPrice!== expectedItem.displayedPrice);
                });
                evidance.failureCategory=incorrectPrice?'Incorrect price':'Incorrect cart count';
                throw error;
            }

            await expect(checkoutPage.checkoutButton).toBeVisible();
            const openStartedAt=performance.now();
            await checkoutPage.openCheckout();
            await expect(page).toHaveURL(/\/checkout-step-one\.html(?:[?#].*)?$/);
            await expect(checkoutPage.pageTitle).toContainText('Checkout: Your Information');
            evidance.performance.openCheckoutMs=Number((performance.now()-openStartedAt).toFixed(2));

            await expect(checkoutPage.firstNameInput).toBeVisible();
            await expect(checkoutPage.lastnameInput).toBeVisible();
            await expect(checkoutPage.postCodeInput).toBeVisible();

            const filloutStartedAt=performance.now();
            await checkoutPage.fillCustomerInformation(VALID_CHECKOUT_CUSTOMER);
            await expect(checkoutPage.firstNameInput).toHaveValue(VALID_CHECKOUT_CUSTOMER.firstName);
            await expect(checkoutPage.lastnameInput).toHaveValue(VALID_CHECKOUT_CUSTOMER.lastName);
            await expect(checkoutPage.postCodeInput).toHaveValue(VALID_CHECKOUT_CUSTOMER.postalCode);
            evidance.performance.enterCustomerInformationMs=Number((performance.now()-filloutStartedAt).toFixed(2));

            const continueToOverviewStartedAt=performance.now();
            await checkoutPage.continueToOverview();
            await expect(page).toHaveURL(/\/checkout-step-two\.html(?:[?#].*)?$/);
            await expect(checkoutPage.pageTitle).toContainText('Checkout: Overview');
            evidance.performance.continueToOverviewMs=Number((performance.now()-continueToOverviewStartedAt).toFixed(2));

            const overviewStartedAt=performance.now();
            await expect.poll(()=>checkoutPage.overvieItemLocators.count()).toBe(expectedItems.length);
            const overviewItems=await checkoutPage.getOverviewItems();
            evidance.performance.overviewInformationAvailableMs=Number((performance.now()-overviewStartedAt).toFixed(2));

            evidance.actualNames=overviewItems.map(item=>item.name);
            evidance.actaualPrices=parsePricesToCents(overviewItems.map(item=>item.displayedPrice));
            evidance.actualQuantitues=overviewItems.map(item=>item.quantity);
            evidance.actualProductCount=overviewItems.reduce((total,item)=>total+item.quantity,0);

            evidance.duplicateNames=findDuplicateNames(evidance.actualNames);

            const expectedNames=new Set(evidance.expectedNames);
            const actualNames=new Set(evidance.actualNames);

            evidance.missingNames=evidance.expectedNames.filter(name=>!actualNames.has(name)).sort();
            evidance.unexpectedNames=evidance.actualNames.filter(name=>!expectedNames.has(name)).sort();
            evidance.incorrectPrices=overviewItems.filter(actualItem=>{
                const expectedItem=expectedItems.find(item=>item.name===actualItem.name);
                return Boolean(expectedItem && parsePricesToCents([actualItem.displayedPrice])[0]!==expectedItem.priceInCents);
            }).map(actualItem=>actualItem.name);

            evidance.incorrectQuanties=overviewItems.filter(actualItem=>{
                const expectedItem=expectedItems.find(item=>item.name===actualItem.name);
                return Boolean(expectedItem && actualItem.quantity!==expectedItem.quantity);
            }).map(item=>item.name);

            await expect(checkoutPage.finishButton).toBeVisible();

            const summary=await checkoutPage.getSummary();
            const actualSubtotal=parsePricesToCents([summary.displayedSubtotal])[0];
            const actualTax=parsePricesToCents([summary.displayedTax])[0];
            const actualGrandTotal=parsePricesToCents([summary.displayedGrandTotal])[0];

            if(actualSubtotal===null || actualTax===null || actualGrandTotal===null){
                throw new Error(`Checkout page summary contains malformed money :${JSON.stringify(summary)}`);
            }

            const totals=createCheckoutTotals(expectedItems);
            evidance.actualSubtotal=actualSubtotal;
            evidance.actualTax=actualTax;
            evidance.actualGrandtotal=actualGrandTotal;

            evidance.expectedSubtotal=totals.subtotalInCents;
            evidance.expectedTax=totals.taxInCents;
            evidance.expectedGrandtotal=totals.grandtotalInCents;

            const validationStartedAt=performance.now();
            try{
                expect(evidance.actualProductCount).toBe(evidance.expectedProductCount);
                expect(evidance.missingNames).toEqual([]);
                expect(evidance.unexpectedNames).toEqual([]);
                expect(evidance.duplicateNames).toEqual([]);
                expect(evidance.incorrectPrices).toEqual([]);
                expect(evidance.incorrectQuanties).toEqual([]);

                for(const expectedItem of expectedItems){
                    const matchinItems=overviewItems.filter(item=>item.name===expectedItem.name);
                    expect(matchinItems).toHaveLength(1);
                    expect(matchinItems[0].displayedPrice).toBe(expectedItem.displayedPrice);
                    expect(matchinItems[0].quantity).toBe(expectedItem.quantity);
                }

                expect(actualSubtotal).toBe(totals.subtotalInCents);
                expect(actualTax).toBe(totals.taxInCents);

                expect(actualGrandTotal).toBe(totals.subtotalInCents+totals.taxInCents);
                expect(actualGrandTotal).toBe(totals.grandtotalInCents);

            }catch(error){
                evidance.status='FAIL';
                evidance.failureReason=error instanceof Error ? error.message:String(error);
                if(evidance.missingNames.length>0) evidance.failureCategory='Missing product';
                else if(evidance.unexpectedNames.length>0) evidance.failureCategory='Unexpected product';
                else if(evidance.duplicateNames.length>0) evidance.failureCategory='Duplicate product';
                else if(evidance.incorrectPrices.length>0) evidance.failureCategory='Incorrect price';
                else if(evidance.incorrectQuanties.length>0) evidance.failureCategory='Incorrect quantity';
                else if(actualSubtotal!==totals.subtotalInCents) evidance.failureCategory='Incorrect subtotal';
                else if(actualTax!==totals.taxInCents) evidance.failureCategory='Incorrect tax';
                else if(actualGrandTotal!==totals.grandtotalInCents) evidance.failureCategory='Incorrect grandtotal';
                else evidance.failureCategory='Incorrect name and price association';
                throw error;
            }finally{
                evidance.performance.financialValidationMs=Number((performance.now()-validationStartedAt).toFixed(2));
                evidance.performance.totalCehcoutOverviewMs=Number((performance.now()-totalStartedAt).toFixed(2));
            }
        });

    }

    for(const regressionCase of CHECKOUT_INFORMATION_REGRESSION_CASE){

        test(`TC05-regression - statndard user - ${regressionCase.name}`,async({page},testInfor)=>{
            const loginPage=new LoginPage(page);
            const productPage=new ProductPage(page);
            const cartPage=new CartPage(page);
            const checkoutPage=new CheckoutPage(page);
            const evidance=createEmptyEvidance('PASS');
            evidance.customer={
                firstName:regressionCase.customer.firstName,
                lastName:regressionCase.customer.lastName,
                postalCode:regressionCase.customer.postalCode
            }
            
            testEvidance.set(testInfor.title,evidance);

            await loginPage.goto();
            await loginPage.login('standard_user','secret_sauce');
            await expect(page).toHaveURL(/\/inventory\.html(?:[?#].*)?$/);
            await expect(productPage.pageTitle).toBeVisible();

            const products=await productPage.getProducts();
            expect(products.length).toBeGreaterThan(0);
            await productPage.addProductToCart(products[0].name);
            await cartPage.openCart();
            await checkoutPage.openCheckout();
            await expect(page).toHaveURL(/\/checkout-step-one\.html(?:[?#].*)?$/);

            await checkoutPage.fillCustomerInformation(regressionCase.customer);
            await checkoutPage.continueToOverview();

            if(regressionCase.expectedError){
                await expect(checkoutPage.errorMessage).toContainText(regressionCase.expectedError);
                await expect(page).toHaveURL(/\/checkout-step-one\.html(?:[?#].*)?$/);
            }else{
                await expect(page).toHaveURL(/\/checkout-step-two\.html(?:[?#].*)?$/);
                await expect(checkoutPage.pageTitle).toContainText('Checkout: Overview');
                await expect(checkoutPage.finishButton).toBeVisible();
            }

        });

    }


});
