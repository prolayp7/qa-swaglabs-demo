import type { Locator,Page } from '@playwright/test';
import { BasePage } from './BasePage';

export interface OrderConfirmationInformation{
    url:string;
    title:string;
    heading:string;
    message:string;
    indicatorAlt:string | null;
    backHomeVisible:boolean;
}

export class OrderConfirmationPage extends BasePage{

    readonly pageTitle:Locator;
    readonly confirmationHeading:Locator;
    readonly confirmationMessage:Locator;
    readonly confirmationIndicator:Locator;
    readonly backHomeButton:Locator;
    readonly generatePdfButton:Locator;


    constructor(page:Page){
        super(page);
        this.pageTitle=page.locator('[data-test="title"]');
        this.confirmationHeading=page.locator('[data-test="complete-header"]');
        this.confirmationMessage=page.locator('[data-test="complete-text"]');
        this.confirmationIndicator=page.locator('[data-test="pony-express"]');
        this.backHomeButton=page.locator('[data-test="back-to-products"]');
        this.generatePdfButton=page.getByRole('button',{name:'Generate PDF order'});
    }


    async waitForConfirmationPage(timeout=30_000):Promise<void>{
        await this.page.waitForURL(/\/checkout-complete\.html(?:[?#].*)?$/,{timeout});
        await this.pageTitle.waitFor({state:'visible',timeout});
        await this.confirmationHeading.waitFor({state:'visible',timeout});
    }

    getCurrentUrl():string{
        return this.page.url();
    }


    async getConfirmationHeading():Promise<string>{
     await this.confirmationHeading.waitFor({state:'visible'});
     return (await this.confirmationHeading.textContent())?.trim()??'';
    }

    async getConfirmationMessage():Promise<string>{
        await this.confirmationMessage.waitFor({state:'visible'});
        return (await this.confirmationMessage.textContent())?.trim()??'';
    }

    async getConfirmationIndicatorAlt():Promise<string | null>{
        await this.confirmationIndicator.waitFor({state:'visible'});
        return await this.confirmationIndicator.getAttribute('alt');
    }

}