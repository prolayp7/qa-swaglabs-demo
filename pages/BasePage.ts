import { Page } from '@playwright/test';

export class BasePage{

    constructor(protected readonly page:Page){}

    async goto(path='/'):Promise<void>{
        await this.page.goto(path);
    }
}