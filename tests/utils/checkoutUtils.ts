import { parsePricesToCents} from '../utils/priceUtils';

export interface CheckoutExpectedItem{
    name:string;
    displayedPrice:string;
    priceInCents:number;
    quantity:number
}

export interface CheckoutCalculatedTOtal{
    subtotalInCents:number;
    taxInCents:number;
    grandtotalInCents:number;
}

export function createCheckoutSubtotal(item:readonly CheckoutExpectedItem[]):number{
    return item.reduce((total,item)=>total+item.priceInCents*item.quantity,0);
}

export function createCheckoutTax(subtotalInCents:number):number{
    const totalTaxIncents=subtotalInCents*0.08;

    return Math.round(totalTaxIncents);
}


export function createCheckoutTotals(items:readonly CheckoutExpectedItem[]):CheckoutCalculatedTOtal{
    const subTotalInCents=createCheckoutSubtotal(items);
    const taxCents=createCheckoutTax(subTotalInCents);

    return {
        subtotalInCents:subTotalInCents,
        taxInCents:taxCents,
        grandtotalInCents:subTotalInCents+taxCents
    }
}





