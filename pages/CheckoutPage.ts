import type { Locator,Page} from '@playwright/test';
import { BasePage } from './BasePage';
import { CheckoutCustomerInformation } from '../test-data/checkoutData';

export interface OverviewItems{
    name:string;
    displayedPrice:string;
    quantity:number;
}

export interface OverviewItemSummary{
    displayedSubtotal:string;
    displayedTax:string;
    displayedGrandTotal:string;
}


export class CheckoutPage extends BasePage{
    readonly checkoutButton:Locator;
    readonly firstNameInput:Locator;
    readonly lastnameInput:Locator;
    readonly postCodeInput:Locator;
    readonly continueButton:Locator;
    readonly pageTitle:Locator;
    readonly errorMessage:Locator;
    readonly overvieItemLocators:Locator;
    readonly finishButton:Locator;
    readonly subtotalLocator:Locator;
    readonly taxLocator:Locator;
    readonly grandTotalLocator:Locator;

    constructor(page:Page){
        super(page);
        this.checkoutButton=page.locator('[data-test="checkout"]');
        this.firstNameInput=page.locator('[data-test="firstName"]');
        this.lastnameInput=page.locator('[data-test="lastName"]');
        this.postCodeInput=page.locator('[data-test="postalCode"]');
        this.continueButton=page.locator('[data-test="continue"]');
        this.pageTitle=page.locator('[data-test="title"]');
        this.errorMessage=page.locator('[data-test="error"]');
        this.overvieItemLocators=page.locator('.cart_item[data-test="inventory-item"]');
        this.finishButton=page.locator('[data-test="finish"]');
        this.subtotalLocator=page.locator('.summary_subtotal_label');
        this.taxLocator=page.locator('.summary_tax_label');
        this.grandTotalLocator=page.locator('.summary_total_label');
    }

    async isCheckoutInformationPageDisplayed():Promise<boolean>{
        const pathname=new URL(this.page.url()).pathname;
        return pathname.endsWith('/checkout-step-one.html') && await this.pageTitle.isVisible();
    }

    async isCheckoutOverviewPageDisplayed():Promise<boolean>{
        const pathname=new URL(this.page.url()).pathname;
        return pathname.endsWith('/checkout-step-two.html') && await this.pageTitle.isVisible();
    }


    async openCheckout():Promise<void>{
        await this.checkoutButton.waitFor({state:'visible'});
        await this.checkoutButton.click();
    }

    async fillCustomerInformation(customer:CheckoutCustomerInformation):Promise<void>{
        await this.firstNameInput.fill(customer.firstName);
        await this.lastnameInput.fill(customer.lastName);
        await this.postCodeInput.fill(customer.postalCode);
    }

    async continueToOverview():Promise<void>{
        await this.continueButton.waitFor({state:'visible'});
        await this.continueButton.click();
    }

    async getOverviewItems():Promise<OverviewItems[]>{
        const items:OverviewItems[]=[];
        const count=await this.overvieItemLocators.count();

        for(let index=0;index<count;index++){
            const item=this.overvieItemLocators.nth(index);
            const name=(await item.locator('[data-test="inventory-item-name"]').textContent())?.trim();
            const displayedPrice=(await item.locator('[data-test="inventory-item-price"]').textContent())?.trim();

            const quantityText=(await item.locator('[data-test="item-quantity"]').textContent())?.trim();

            if(!name){
                throw new Error(`Checkout overview item at ${index} has no product name`);
            }

            if(!displayedPrice){
                throw new Error(`Checkout overview item at ${index} of product ${name} has no price on it`);
            }

            if(!quantityText || !(/^\d+$/.test(quantityText))){
                throw new Error(`Checkout overview item at ${index} of product ${name} has invalid quantity "${quantityText ?? ''}".`);
            }

            const quantity=Number(quantityText);

            if(!Number.isSafeInteger(quantity) || quantity<1){
                throw new Error(`Checkout overview item ${name} has invalid quantity value ${quantityText}`);
            }

            items.push({name,displayedPrice,quantity});
        }

        return items;

    }

    async getSummary():Promise<OverviewItemSummary>{
        await this.subtotalLocator.waitFor({state:'visible'});
        await this.taxLocator.waitFor({state:'visible'});
        await this.grandTotalLocator.waitFor({state:'visible'});

        const displayedSubtotal=(await this.subtotalLocator.textContent())?.trim();

        const displayedTax=(await this.taxLocator.textContent())?.trim();

        const displayedGrandTotal=(await this.grandTotalLocator.textContent())?.trim();


        if(!displayedSubtotal || !displayedTax || !displayedGrandTotal){
            throw new Error('Checkout overview item summary contains one or more missing financial values');
        }

        return {displayedSubtotal,displayedTax,displayedGrandTotal};
    }

}