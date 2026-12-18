import {defineConfig} from '@playwright/test';
import baseConfig from './playwright.config';

export default defineConfig({
    ...baseConfig,
    testDir:'tests/security',
    testIgnore:[],
    outputDir: 'test-results/security',
    reporter:[
        ['list'],
        ['html', { outputFolder: 'playwright-security-report', open: 'never' }],
    ]
});