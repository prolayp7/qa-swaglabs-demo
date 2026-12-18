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
import {
    CONFIRMATION_URL_SUFFIX,
    CONFIRMATION_HEADING,
    CONFIRMATION_MESSAGE,
    CONFIRMATION_INDICATOR_ALT,
    type OrderCompletionTiming,
} from '../utils/orderUtils';
import {createCheckoutTotals,type CheckoutExpectedItem} from '../utils/checkoutUtils';
import {parsePricesToCents, parsePriceToCents} from '../utils/priceUtils';
import {saveConfirmationPdfDownload} from '../utils/pdfUtils';


interface PdfTestEvidanbce{
    status:'PASS' | 'FAIL' | 'BLOCKED';
    username:string;
    orderCompletionStatus:'CONFIRMED' | 'NOT_CONFIRMED' | 'BLOCKED';
    pdfGenerationStatus:'GENERATED' | 'NOT_GENERATED' | 'BLOCKED',
    timestamp:string;
    expectedFilename:string;
    actualFilename:string;
    resolvedPdfPath:string;
    relativerPdfPath:string;
    filezeSizeBytes:number;
    signatureValid:boolean;
    structureValid:boolean;
    textExtractionAvailable:boolean;
    textExtractError:string;
    headingFound:boolean;
    messageFound:boolean;
    actualUrl:string;
    finishClickCount:number;
    failureCategory:string;
    failureReason:string;
    performance:{
        orderCompletionMs?:number;
        pdfIntializationMs?:number;
        pdfRenderingMs?:number;
        pdfWriteMs?:number;
        pdfvalidationMs?:number;
        totalPdfMs?:number
    }

}


function createEmptyEvidance(status:'PASS' | 'FAIL' | 'BLOCKED',username:string):PdfTestEvidanbce{
    return {
        status,
        username,
        orderCompletionStatus:status==='BLOCKED' ? 'BLOCKED':'NOT_CONFIRMED',
        pdfGenerationStatus:status==='BLOCKED' ? 'BLOCKED':'NOT_GENERATED',
        timestamp:'',
        expectedFilename:'',
        actualFilename:'',
        resolvedPdfPath:'',
        relativerPdfPath:'',
        filezeSizeBytes:0,
        signatureValid:false,
        structureValid:false,
        textExtractionAvailable:false,
        textExtractError:'',
        headingFound:false,
        messageFound:false,
        actualUrl:'',
        finishClickCount:0,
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


const testEvidance=new Map<string,PdfTestEvidanbce>();

test.describe('TC07 - Generating and save order confirmation PDF',()=>{
     test.afterEach(async({page},testInfo)=>{
        const user=SWAG_LABS_USERS.find(candidate=>testInfo.title.includes(candidate.username));
        const evidance=testEvidance.get(testInfo.title)??createEmptyEvidance(testInfo.status==='passed'?'PASS':'FAIL',user?.username ?? 'Not applicable');

        if(evidance.status==='PASS' && testInfo.status!=='passed'){
            evidance.status='FAIL';
            evidance.failureCategory='Automation failure';
        }

        const assertionErrors=testInfo.errors.map(error=>error.message??'No failure message was provided').join('\n');

        await testInfo.attach('TC07-execution-result.json',{
            body:Buffer.from(JSON.stringify({
                testCaseID:'TC07',
                username:user?.username??'No applicable',
                testCategory:'functional',
                status:evidance.status,
                orderCompletionStatus:evidance.orderCompletionStatus,
                pdfGenerationStatus:evidance.pdfGenerationStatus,
                timestamp:evidance.timestamp,
                expectedFilename:evidance.expectedFilename,
                actualFilename:evidance.actualFilename,
                resolvedPdfPath:evidance.resolvedPdfPath,
                relativerPdfPath:evidance.relativerPdfPath,
                filezeSizeBytes:evidance.filezeSizeBytes,
                pdfValidation:{
                    signatureValid:evidance.signatureValid,
                    structureValid:evidance.structureValid,
                    textExtractionAvailable:evidance.textExtractionAvailable,
                    textExtractError:evidance.textExtractError,
                    headingFound:evidance.headingFound,
                    messageFound:evidance.messageFound,
                },                
                actualUrl:evidance.actualUrl || page.url(),
                finishClickCount:evidance.finishClickCount,
                failureCategory:evidance.status==='PASS'?'None':evidance.failureCategory,
                failureReason:evidance.status==='PASS'?'':evidance.failureReason,
                performance:evidance.performance
            },null,2)),
            contentType:'application/json',
        });

        if(evidance.actualFilename && evidance.resolvedPdfPath){
            await testInfo.attach(evidance.actualFilename,{
                path:evidance.resolvedPdfPath,
                contentType:'application/pdf'
            });
        }

        if(testInfo.status!=='passed'){
            await testInfo.attach('TC07-failure-screenshot.png',{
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
                    ...createEmptyEvidance('BLOCKED',user.username),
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


        test(`TC07 - 001 - ${user.username} - complete order pdf`,async({page},testInfo)=>{
            test.setTimeout(60_000);
            const loginPage=new LoginPage(page);
            const productPage=new ProductPage(page);
            const cartPage=new CartPage(page);
            const checkoutPage=new CheckoutPage(page);
            const confirmationPage=new OrderConfirmationPage(page);
            const evidance=createEmptyEvidance('PASS',user.username);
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

            evidance.orderCompletionStatus='CONFIRMED';
            evidance.actualUrl=await confirmationPage.getCurrentUrl();
            evidance.performance.orderCompletionMs=Number((performance.now()-totalStartedAt).toFixed(2));

            await expect(page).toHaveURL(`${CONFIRMATION_URL_SUFFIX}`);
            await expect(confirmationPage.confirmationHeading).toContainText(CONFIRMATION_HEADING);
            await expect(confirmationPage.confirmationMessage).toContainText(CONFIRMATION_MESSAGE);

            const pdfInitializationMs=performance.now();
            evidance.expectedFilename='';
            evidance.performance.pdfIntializationMs=Number((performance.now()-pdfInitializationMs).toFixed(2));

            try{
                const downloadStartedAt=performance.now();
                const downloadPromise=page.waitForEvent('download');
                await expect(confirmationPage.generatePdfButton).toBeVisible();
                await confirmationPage.generatePdfButton.click();
                const download=await downloadPromise;
                const pdfRenderingMs=Number((performance.now()-downloadStartedAt).toFixed(2));
                const result=await saveConfirmationPdfDownload(download,process.cwd(),pdfRenderingMs);
                evidance.performance.pdfRenderingMs=result.pdfRenderingMs;
                evidance.performance.pdfWriteMs=result.pdfWriteMs;
                evidance.performance.pdfvalidationMs=result.pdfValidationMs;
                evidance.actualFilename=result.filename;
                evidance.resolvedPdfPath=result.resolvedPath;
                evidance.filezeSizeBytes=result.sizeBytes;
                evidance.signatureValid=result.signatureValid;
                evidance.structureValid=result.structureValid;
                evidance.textExtractionAvailable=result.textExtractionAvailable;
                evidance.textExtractError=result.textExtractionError;
                evidance.headingFound=result.headingFound;
                evidance.messageFound=result.messageFound;
                evidance.pdfGenerationStatus='GENERATED';
                const filenameMatch=result.filename.match(
                    /^swag-labs-order-(\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2})\.pdf$/i,
                );
                evidance.timestamp=filenameMatch?.[1] ?? '';
                evidance.expectedFilename=`swag-labs-order-${evidance.timestamp}.pdf`;
            }catch(error){
                evidance.status='FAIL';
                evidance.pdfGenerationStatus='NOT_GENERATED';
                evidance.failureCategory='PDF-generation error';
                evidance.failureReason=error instanceof Error?error.message:String(error);
                throw error;
            }

            await expect(evidance.actualFilename).toBe(evidance.expectedFilename);

            if(evidance.filezeSizeBytes<=0){
                evidance.status='FAIL';
                evidance.failureCategory='PDF-filesize error';
                evidance.failureReason=`PDF has zero size:${evidance.filezeSizeBytes}`;
                throw new Error(evidance.failureReason);
            }

            expect(evidance.signatureValid).toBe(true);
            expect(evidance.structureValid).toBe(true);


            if(!evidance.textExtractionAvailable){
                evidance.status='FAIL';
                evidance.failureCategory='PDF-text extraction not available';
                evidance.failureReason=evidance.textExtractError || 'PDF text extraction is not available';
                throw new Error(evidance.failureReason);
            }

            expect(evidance.headingFound).toBe(true);
            expect(evidance.messageFound).toBe(true);

            evidance.performance.totalPdfMs=Number((performance.now()-pdfInitializationMs).toFixed(2));



        })
    }



});
