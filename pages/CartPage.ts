import type { Locator,Page} from '@playwright/test';
import { BasePage } from './BasePage';
import {parseCartBadgeCount} from '../tests/utils/cartUtils';

export interface CartItemInformation{
    name:string;
    displayedPrice:string;
    quantity:number;
    description:string;
    imageSrc:string | null;
    imageAlt:string | null;
}


export class CartPage extends BasePage{
    readonly shoppingCartLink:Locator;
    readonly cartBadge:Locator;
    readonly pageTitle:Locator;
    readonly cartItemsLocator:Locator;
    readonly continueShoppingButton:Locator;

    constructor(page:Page){
        super(page);
        this.shoppingCartLink=page.locator('[data-test="shopping-cart-link"]');
        this.cartBadge=page.locator('[data-test="shopping-cart-badge"]');
        this.cartItemsLocator=page.locator('.cart_item[data-test="inventory-item"]');
        this.pageTitle=page.locator('[data-test="title"]');
        this.continueShoppingButton=page.locator('[data-test="continue-shopping"]');
    }

    async isCartPageDisplayed():Promise<boolean>{
        const pathname=new URL(this.page.url()).pathname;
        return pathname.endsWith('/cart.html') && await this.pageTitle.isVisible();
    }

    async openCart():Promise<void>{
        await this.shoppingCartLink.waitFor({state:'visible'});
        await this.shoppingCartLink.click();
    }

    async continueShopping():Promise<void>{
        await this.continueShoppingButton.waitFor({state:'visible'});
        await this.continueShoppingButton.click();
    }

    async getCartBadgeCount():Promise<number>{
        if(!await this.cartBadge.isVisible()){
            return 0;
        }

        return parseCartBadgeCount(await this.cartBadge.textContent());
    }


    async getCartItems():Promise<CartItemInformation[]>{
        const count=await this.cartItemsLocator.count();
        const items:CartItemInformation[]=[];

        for(let index=0;index<count;index++){
            const item=this.cartItemsLocator.nth(index);
            const nameLocator=item.locator('[data-test="inventory-item-name"]');
            const priceLocator=item.locator('[data-test="inventory-item-price"]');
            const quantityLocator=item.locator('[data-test="item-quantity"]');
            const descriptionLocator=item.locator('[data-test="inventory-item-desc"]');
            const imageLocator=item.locator('img');

            const name=(await nameLocator.textContent())?.trim();
            const displayedPrice=(await priceLocator.textContent())?.trim();
            const quantityText=(await quantityLocator.textContent())?.trim();
            const description=(await descriptionLocator.textContent())?.trim();
            const imageExists=await imageLocator.count()>0;
            const imageSrc=imageExists ? await(await imageLocator.first().getAttribute('src')):null;
            const imageAlt=imageExists ? await(await imageLocator.first().getAttribute('alt')):null;

            if(!name){
                throw new Error(`Cart item at index "${index}" has a missing product name`);
            }

            if(!displayedPrice){
                throw new Error(`Cart item "${name}" has a missing product price`);
            }

            if(!quantityText){
                throw new Error(`Cart item "${name}" has a missing product quantity`);
            }

            if(!description){
                throw new Error(`Cart item "${name}" has a missing product description`);
            }

            const quantity=Number(quantityText);

            if(!Number.isSafeInteger(quantity) || quantity<1){
                throw new Error(`cart item "${name}" has an invalid quantity value: ${quantityText}`);
            }


            items.push({name,displayedPrice,quantity,description,imageSrc,imageAlt});

        }

        return items;
    }

    async getCartItemCount():Promise<number>{
        const items=await this.getCartItems();
        return items.reduce((total,item)=>total+item.quantity,0);
    }
}