import type { Locator,Page } from '@playwright/test';
import { BasePage } from './BasePage';

export class LoginPage extends BasePage{
    readonly usernameInput:Locator;
    readonly passwordInput:Locator
    readonly loginButton:Locator;
    readonly errorMessage:Locator;
    readonly productPageTitle:Locator;

    constructor(page:Page){
        super(page);
        this.usernameInput=page.getByPlaceholder('Username');
        this.passwordInput=page.getByPlaceholder('Password');
        this.loginButton=page.getByRole('button', { name: 'Login' });
        this.errorMessage=page.locator('[data-test="error"]');
        this.productPageTitle=page.getByText('Products',{exact:true});
    }


    async login(username:string,password:string):Promise<void>{
        await this.usernameInput.fill(username);
        await this.passwordInput.fill(password);
        await this.loginButton.click();
    }

    async submitUsernameAndEmptyPassword(username:string):Promise<void>{
        await this.usernameInput.fill(username);
        await this.passwordInput.clear();
        await this.loginButton.click();
    }

    async submitEmptyUsernameAndPassword(password:string):Promise<void>{
        await this.usernameInput.clear();
        await this.passwordInput.fill(password);
        await this.loginButton.click();
    }
}