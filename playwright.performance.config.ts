import {defineConfig} from '@playwright/test';
import baseConfig from './playwright.config';

export default defineConfig({
    ...baseConfig,
    fullyParallel: false,
    workers: 1,
    outputDir: 'test-results/performance',
    reporter:[
        ['list'],
        ['html', { outputFolder: 'playwright-performance-report', open: 'never' }],
    ]
});