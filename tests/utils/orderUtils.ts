export const CONFIRMATION_URL_SUFFIX='/checkout-complete.html';
export const CONFIRMATION_TITLE='Checkout: Complete!';
export const CONFIRMATION_HEADING='Thank you for your order!';
export const CONFIRMATION_MESSAGE='Your order has been dispatched, and will arrive just as fast as the pony can get there!';
export const CONFIRMATION_INDICATOR_ALT='Pony Express';

export interface OrderCompletionTiming{
    beforeFinishClickMs:number;
    confirmationNavigationMs:number;
    confirmationHeadingMs:number;
    confirmationMessageMs:number;
    totalCompleteMs:number;
}