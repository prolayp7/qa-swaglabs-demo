import {defineConfig} from '@playwright/test';
import baseConfig from './playwright.config';

export default defineConfig({
    ...baseConfig,
    fullyParallel: false,
    workers: 1,
    projects: baseConfig.projects?.map(project => ({
        ...project,
        use: {
            ...project.use,
            viewport: {width: 1600, height: 900},
            deviceScaleFactor: 2,
        },
    })),
    use:{
        ...baseConfig.use,
        screenshot: 'on',
        launchOptions: {
            slowMo: 500
        }
    }
});