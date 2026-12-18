import type { Locator,Page} from '@playwright/test';
import { BasePage } from './BasePage';
import {parseCartBadgeCount} from '../tests/utils/cartUtils';


export interface ProductInformation{
    name:string;
    displayedPrice:string;
    description:string;
    imageSrc:string;
    imageAlt:string;
}

export class ProductPage extends BasePage {
    readonly pageTitle:Locator;
    readonly sortingDropdown:Locator;
    readonly productNamesLocator:Locator;
    readonly productPriceLocator:Locator;
    readonly inventoryItemLocator:Locator;
    readonly cartBadge:Locator;
    readonly shoppingCartLink:Locator;
    readonly sortingoptions:Locator;

    constructor(page:Page){
        super(page);
        
        this.sortingDropdown=page.getByRole('combobox',{name:'Sort Products'});
        this.pageTitle=page.locator('[data-test="title"]');
        this.productNamesLocator=page.locator('[data-test="inventory-item-name"]');
        this.productPriceLocator=page.locator('[data-test="inventory-item-price"]');
        this.inventoryItemLocator=page.locator('[data-test="inventory-item"]');
        this.sortingoptions=this.sortingDropdown.locator('option');
        this.cartBadge=page.locator('[data-test="shopping-cart-badge"]');
        this.shoppingCartLink=page.locator('[data-test="shopping-cart-link"]');
    }

    async isProductPageDisplayed():Promise<boolean>{
        const pathname=new URL(this.page.url()).pathname;
        return pathname.endsWith('/inventory.html') && await this.pageTitle.isVisible();
    }


    async sortPriceHighToLow():Promise<void>{
        await this.sortingDropdown.selectOption('hilo');
    }

    async getSelectedSortingOption():Promise<string>{
        return await this.sortingDropdown.inputValue();
    }


    async getSortingOptionsLables():Promise<string[]>{
        return await this.sortingoptions.allTextContents();
    }


    async getProductsNames():Promise<string[]>{
        return await this.productNamesLocator.allTextContents();
    }


    async getProductsPrices():Promise<string[]>{
        return await this.productPriceLocator.allTextContents();
    }


    async getProducts():Promise<ProductInformation[]>{
        const productCount=await this.inventoryItemLocator.count();
        const products:ProductInformation[]=[];

        for(let index=0;index<productCount;index++){
            const product=this.inventoryItemLocator.nth(index);
            const image=product.locator('img').first();

            products.push({
                name:(await product.locator('[data-test="inventory-item-name"]').textContent())?.trim() ?? '',
                displayedPrice:(await product.locator('[data-test="inventory-item-price"]').textContent())?.trim() ?? '',
                description:(await product.locator('[data-test="inventory-item-desc"]').textContent())?.trim() ?? '',
                imageSrc:await image.getAttribute('src') ?? '',
                imageAlt:await image.getAttribute('alt') ?? '',
            });
        }

        return products;
    }


    getProductContainber(name:string):Locator{
        return this.inventoryItemLocator.filter({
            has:this.page.getByText(name,{exact:true}),
        });
    }


    getAddToCartButton(name:string):Locator{
        return this.getProductContainber(name).locator('[data-test^="add-to-cart-"]');
    };

    getRemoveButton(name:string):Locator{
        return this.getProductContainber(name).locator('[data-test^="remove-"]');
    };


    async getCartCount():Promise<number>{
        if(!await this.cartBadge.isVisible()){
            return 0;
        }

        const displayedCount=await this.cartBadge.textContent();
        return parseCartBadgeCount(displayedCount);
    }

    async addProductToCart(name:string):Promise<void>{
        const addButton=this.getAddToCartButton(name);
        await addButton.waitFor({state:'visible'});
        await addButton.click();
    }
}