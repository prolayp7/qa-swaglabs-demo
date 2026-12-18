import {expect,test} from '@playwright/test';
import {performance} from 'node:perf_hooks';
import {LoginPage} from '../../pages/Loginpage';
import {ProductPage,type ProductInformation} from '../../pages/ProductPage';
import {CartPage} from '../../pages/CartPage';
import {SWAG_LABS_USERS} from '../../test-data/users';
import {parsePriceToCents,findDuplicateNames} from '../utils/priceUtils';



interface ExpectedCartItem{
    name:string;
    displayedPrice:string;
    quantity:number;
    description:string;
    imageSrc:string;
    imageAlt:string;
    priceInCents:number;
}

interface CartValidationEvidance{
    status:'PASS'|'FAIL'|'BLOCKED';
    expectedCartCount:number;
    actualCartCount:number;
    expectedNames:string[];
    actualNames:string[];
    expectedPrices:string[];
    actualPrices:string[];
    expectedQuantities:number[];
    actualQuantities:number[];
    missingNames:string[];
    unExpectedNames:string[];
    duplicatedNames:string[];
    incorrectPrices:string[];
    incorrectQuantities:string[];
    failureReason:string;
    failureCategory:string;
    performance:Record<string,number>;
}


function createEmptyEvidance(status:'PASS'|'FAIL'|'BLOCKED'):CartValidationEvidance{
    return{
        status,
        expectedCartCount:0,
        actualCartCount:0,
        expectedNames:[],
        actualNames:[],
        expectedPrices:[],
        actualPrices:[],
        expectedQuantities:[],
        actualQuantities:[],
        missingNames:[],
        unExpectedNames:[],
        duplicatedNames:[],
        incorrectPrices:[],
        incorrectQuantities:[],
        failureReason:'',
        failureCategory:'Automation defect',
        performance:{},
    }
}


function createExpepectedItems(products:readonly ProductInformation[]):ExpectedCartItem[]{
    return products.map(product=>{
        const priceInCents=parsePriceToCents(product.displayedPrice);
        if(priceInCents===null){
            throw new Error(`Invalid product price for "${product.name}":" ${product.displayedPrice}"`);
        }

        return{
            name:product.name,
            displayedPrice:product.displayedPrice,
            quantity:1,
            priceInCents,
            description:product.description,
            imageSrc:product.imageSrc,
            imageAlt:product.imageAlt
        };

    });
}

const testEvidance=new Map<string,CartValidationEvidance>();


test.describe('TC04 - Open cart and verify the all the added products',()=>{
    test.afterEach(async ({page},testInfo)=>{
        const user=SWAG_LABS_USERS.find(candidate=>testInfo.title.includes(candidate.username));
        const evidance=testEvidance.get(testInfo.title)??createEmptyEvidance(testInfo.status==='passed'?'PASS':'FAIL');

        if(evidance.status==='PASS' && testInfo.title!=='passed'){
            evidance.status='FAIL';
            evidance.failureCategory=evidance.failureCategory==='Automation defect'?'Automation defect':evidance.failureCategory;
        }

        const assertionErrors=testInfo.errors.map(error=>error.message??'No failure message was provided').join('\n');

        await testInfo.attach('TC04-execution-result.json',{
            body:Buffer.from(JSON.stringify({
                testCaseID:'TC04',
                username:user?.username??'No applicable',
                testCategory:'functional',
                status:evidance.status,
                expectedCartCount:evidance.expectedCartCount,
                actualCartCount:evidance.actualCartCount,
                expectedNames:evidance.expectedNames,
                actualNames:evidance.actualNames,
                expectedPrices:evidance.expectedPrices,
                actualPrices:evidance.actualPrices,
                expectedQuantities:evidance.expectedQuantities,
                actualQuantities:evidance.actualQuantities,
                missingNames:evidance.missingNames,
                unExpectedNames:evidance.unExpectedNames,
                duplicatedNames:evidance.duplicatedNames,
                incorrectPrices:evidance.incorrectPrices,
                incorrectQuantities:evidance.incorrectQuantities,
                performanceOvervation:evidance.performance,
            },null,2)),
            contentType:'application/json',
        });

        if(testInfo.status!=='passed'){
            await testInfo.attach('TC04-failure-screenshot.png',{
                body:await page.screenshot({fullPage:true}),
                contentType:'image/png'
            });
        }

    });

    for(const user of SWAG_LABS_USERS){
        if(user.expected.kind==='locked-out'){
            const lockedOutExpectation=user.expected;
            test(`TC04 - ${user.username} - blocked`,async ({page},testInfo)=>{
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
       
        test(`TC04 - 001 ${user.username} - primary cart verification`,async({page},testInfo)=>{
            test.setTimeout(60_000);
            const loginPage=new LoginPage(page);
            const productPage=new ProductPage(page);
            const cartPage=new CartPage(page);
            const evidance=createEmptyEvidance('PASS');

            testEvidance.set(testInfo.title,evidance);

            await loginPage.goto();
            await loginPage.login(user.username,user.password);
            await expect(page).toHaveURL(/\/inventory\.html(?:[?#].*)?$/);
            await expect(productPage.pageTitle).toBeVisible();

            const actualProducts=await productPage.getProducts();
            expect(actualProducts.length).toBeGreaterThan(0);

            const expectedProducts=createExpepectedItems(actualProducts);
            
            evidance.expectedNames=expectedProducts.map(product=>product.name);
            evidance.expectedPrices=expectedProducts.map(product=>product.displayedPrice);
            evidance.expectedQuantities=expectedProducts.map(product=>product.quantity);
            evidance.expectedCartCount=expectedProducts.reduce((total,product)=>total+product.quantity,0);

            for(const name of expectedProducts.map(item=>item.name)){
                await expect(productPage.getProductContainber(name)).toHaveCount(1);
                await expect(productPage.getAddToCartButton(name)).toHaveCount(1);
            }

            expect(await productPage.getCartCount()).toBe(0);

            for(let index=0;index<expectedProducts.length;index++){
                try{
                    await productPage.addProductToCart(expectedProducts[index].name);
                    await expect.poll(()=>
                        productPage.getCartCount(),
                        {timeout:15_000,message:`Cart count did not become ${index+1}`},
                ).toBe(index+1);
                await expect(productPage.getRemoveButton(expectedProducts[index].name)).toBeVisible();
                }catch(error){
                    evidance.status='FAIL';
                    evidance.actualCartCount=await productPage.getCartCount();
                    evidance.failureCategory='Incorrect cart count';
                    evidance.failureReason=error instanceof Error ? error.message:String(error);

                    throw error;
                }
            }

            await expect(productPage.shoppingCartLink).toBeVisible();
            await expect(productPage.cartBadge).toBeVisible();

            const openStartAt=performance.now();
            await cartPage.openCart();
            await expect(page).toHaveURL(/\/cart\.html(?:[?#].*)?$/);
            evidance.performance.openCartMs=Number((performance.now()-openStartAt).toFixed(2));

            await expect(cartPage.pageTitle).toContainText('Cart');

            const itemsAvailableStartAt=performance.now();

            await expect.poll(()=>
                    cartPage.cartItemsLocator.count(),
                    {timeout:15_000,message:'Cart items did not become available'},
            ).toBe(expectedProducts.length);
            evidance.performance.waitForContentMs=Number((performance.now()-itemsAvailableStartAt).toFixed(2));

            const retriveStartedAt=performance.now();
            
            const actualItems=await cartPage.getCartItems();
            evidance.performance.retriveCartMs=Number((performance.now()-retriveStartedAt).toFixed(2));

            evidance.actualNames=actualItems.map(item=>item.name);
            evidance.actualPrices=actualItems.map(item=>item.displayedPrice);
            evidance.actualQuantities=actualItems.map(item=>item.quantity);
            evidance.actualCartCount=actualItems.reduce((total,item)=>total+item.quantity,0);

            evidance.duplicatedNames=findDuplicateNames(evidance.actualNames);
            const expectedNameSet=new Set(expectedProducts.map(item=>item.name));
            const actualNameSet=new Set(actualItems.map(item=>item.name));

            evidance.missingNames=expectedProducts.map(item=>item.name).filter(name=>!actualNameSet.has(name)).sort();

            evidance.unExpectedNames=actualItems.map(item=>item.name).filter(name=>!expectedNameSet.has(name)).sort();

            evidance.incorrectPrices=actualItems.filter(actualItem=>{
                const expectedItem=expectedProducts.find(item=>item.name===actualItem.name);
                if(!expectedItem){
                    return false;
                }
                const actualPriceInCents=parsePriceToCents(actualItem.displayedPrice);
                return actualPriceInCents!==expectedItem.priceInCents;
            }).map(item=>item.name);

            const validationStartAt=performance.now();
                try{
                    expect(evidance.actualCartCount).toBe(evidance.expectedCartCount);
                    expect(evidance.missingNames).toEqual([]);
                    expect(evidance.unExpectedNames).toEqual([]);
                    expect(evidance.incorrectQuantities).toEqual([]);
                    expect(evidance.incorrectPrices).toEqual([]);

                    for(let expectedItem of expectedProducts){
                        const matchingItems=actualItems.filter(item=>item.name===expectedItem.name);
                        expect(matchingItems).toHaveLength(1);
                        expect(matchingItems[0].displayedPrice).toBe(expectedItem.displayedPrice);
                        expect(matchingItems[0].quantity).toBe(expectedItem.quantity);
                        expect(matchingItems[0].description).toBe(expectedItem.description);
                    }

                }catch(error){
                    evidance.status='FAIL';
                    evidance.failureReason=error instanceof Error ? error.message : String(error);

                    if(evidance.missingNames.length>0){
                        evidance.failureCategory='Missing Products';
                    }else if(evidance.unExpectedNames.length>0){
                        evidance.failureCategory='Unexpected Products';
                    }else if(evidance.duplicatedNames.length>0){
                        evidance.failureCategory='Duplicate Products';
                    }
                    else if(evidance.incorrectQuantities.length>0){
                        evidance.failureCategory='Incorrect quantity';
                    }else if(evidance.incorrectPrices.length>0){
                        evidance.failureCategory='Incorrect price';
                    }else if(evidance.actualCartCount!==evidance.expectedCartCount){
                        evidance.failureCategory='Incorrect cart count';
                    }else {
                        evidance.failureCategory='Incorrect name or name-price association';
                    }

                    throw error;
                }finally{
                    evidance.performance.completeValidationMs=Number((performance.now()-validationStartAt).toFixed(2));
                    evidance.performance.totalCartVerificationMs=Number((
                        evidance.performance.openCartMs+
                        evidance.performance.waitForContentMs+
                        evidance.performance.retriveCartMs+
                        evidance.performance.completeValidationMs
                    ));
                }

            
        });

        test(`TC04 - 002 ${user.username} - empty and one product cart boundaries`,async ({page},testInfo)=>{
            const loginPage=new LoginPage(page);
            const productPage=new ProductPage(page);
            const cartPage=new CartPage(page);
            testEvidance.set(testInfo.title,createEmptyEvidance('PASS'));

            await loginPage.goto();
            await loginPage.login(user.username,user.password);
            await expect(page).toHaveURL(/\inventory\.html(?:[?#].*)?$/);
            await expect.poll(() => productPage.getCartCount()).toBe(0);
            await expect(productPage.cartBadge).toBeHidden();

            await cartPage.openCart();
            await expect(cartPage.pageTitle).toContainText('Cart');
            await expect(cartPage.cartItemsLocator).toHaveCount(0);
            await expect.poll(() => cartPage.getCartBadgeCount()).toBe(0);
            await expect(cartPage.continueShoppingButton).toBeVisible();

            await cartPage.continueShopping();
            await expect(page).toHaveURL(/\inventory\.html(?:[?#].*)?$/);
            await expect(productPage.pageTitle).toBeVisible();

            const products=await productPage.getProducts();
            expect(products.length).toBeGreaterThan(0);
            await expect(productPage.addProductToCart(products[0].name));
            await expect.poll(()=>productPage.getCartCount()).toBe(1);

            await cartPage.openCart();
            await expect.poll(()=>cartPage.getCartItemCount()).toBe(1);
            const oneItemcart=await cartPage.getCartItems();
            expect(oneItemcart).toHaveLength(1);
            expect(oneItemcart[0].name).toBe(products[0].name);
            expect(oneItemcart[0].quantity).toBe(1);
            await expect(cartPage.cartBadge).toHaveText('1');
        });   


        test(`TC04 - 003 ${user.username} - cart remains correct after navigation`,async ({page},testInfo)=>{
            if(user.username==='performance_glitch_user'){
                test.setTimeout(60_000);
            }
            const loginPage=new LoginPage(page);
            const productPage=new ProductPage(page);
            const cartPage=new CartPage(page);
            testEvidance.set(testInfo.title,createEmptyEvidance('PASS'));

            await loginPage.goto();
            await loginPage.login(user.username,user.password);
            await expect(page).toHaveURL(/\inventory\.html(?:[?#].*)?$/);

            const products=await productPage.getProducts();
            const expecttedItems=createExpepectedItems(products);

            testEvidance.set(testInfo.title,{
                ...createEmptyEvidance('PASS'),
                expectedNames:expecttedItems.map(item=>item.name),
                expectedPrices:expecttedItems.map(item=>item.displayedPrice),
                expectedQuantities:expecttedItems.map(item=>item.quantity),
                expectedCartCount:expecttedItems.length
            });


            for(const item of expecttedItems){
                await productPage.addProductToCart(item.name);
            }

            await cartPage.openCart();
            await expect(cartPage.pageTitle).toContainText('Cart');
            await expect(cartPage.cartItemsLocator).toHaveCount(products.length);
            const firstCartItem=await cartPage.getCartItems();
            expect(firstCartItem).toHaveLength(products.length);
            expect(findDuplicateNames(firstCartItem.map(item=>item.name))).toEqual([]);

            const expectCartToMatch=async()=>{
                await expect(cartPage.cartItemsLocator).toHaveCount(firstCartItem.length);
                expect(await cartPage.getCartItems()).toEqual(firstCartItem);
            };

            await page.reload();
            await expect(cartPage.pageTitle).toContainText('Cart');
            await expectCartToMatch();

            await cartPage.continueShopping();
            await expect(productPage.pageTitle).toBeVisible();
            await page.reload();
            await expect(productPage.pageTitle).toBeVisible();
            await expect(productPage.inventoryItemLocator).toHaveCount(products.length);
            expect(await productPage.getProducts()).toEqual(products);


            if(user.username==='standard_user'){
                await productPage.sortPriceHighToLow();
                await expect(productPage.sortingDropdown).toHaveValue('hilo');
            }

            await cartPage.openCart();
            await expect(cartPage.pageTitle).toContainText('Cart');
            await expectCartToMatch();

            await page.goBack();
            await expect(productPage.pageTitle).toBeVisible();
            await page.goForward();
            await expect(cartPage.pageTitle).toContainText('Cart');
            await expectCartToMatch();
        });        
    }

    
});