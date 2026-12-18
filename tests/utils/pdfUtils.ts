import type { Download } from '@playwright/test';
import { performance } from 'node:perf_hooks';
import { mkdir, open, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { PDFParse } from 'pdf-parse';

export interface PdfGenerationResult {
    filename: string;
    resolvedPath: string;
    relativePath: string;
    sizeBytes: number;
    signatureValid: boolean;
    structureValid: boolean;
    textExtractionAvailable: boolean;
    textExtractionError: string;
    extractedText: string;
    headingFound: boolean;
    messageFound: boolean;
    pdfRenderingMs: number;
    pdfWriteMs: number;
    pdfValidationMs: number;
}

export function createPdfTimestamp(date: Date = new Date()): string {
    const year = date.getUTCFullYear();
    const month = String(date.getUTCMonth() + 1).padStart(2, '0');
    const day = String(date.getUTCDate()).padStart(2, '0');
    const hour = String(date.getUTCHours()).padStart(2, '0');
    const minute = String(date.getUTCMinutes()).padStart(2, '0');
    const second = String(date.getUTCSeconds()).padStart(2, '0');
    return `${year}${month}${day}_${hour}${minute}${second}`;
}

export function sanitizePdfUsername(username: string): string {
    const sanitized = Array.from(username.trim())
        .map(character => (
            (character >= 'A' && character <= 'Z') ||
            (character >= 'a' && character <= 'z') ||
            (character >= '0' && character <= '9') ||
            character === '_' ||
            character === '-'
        ) ? character : '_')
        .join('')
        .replace(/^_+|_+$/g, '');
    if (!sanitized) {
        throw new Error('Cannot construct a PDF filename: the username is empty.');
    }
    return sanitized;
}

export function createPdfFilename(username: string, timestamp: string): string {
    return `order-confirmation_${sanitizePdfUsername(username)}_${timestamp}.pdf`;
}

export async function reserveAndWritePdf(
    outputDirectory: string,
    baseFilename: string,
    pdfBuffer: Uint8Array,
): Promise<{ resolvedPath: string; filename: string }> {
    await mkdir(outputDirectory, { recursive: true });

    const extension = path.extname(baseFilename);
    const stem = path.basename(baseFilename, extension);
    let collisionNumber = 1;

    while (collisionNumber < 10000) {
        const suffix = collisionNumber === 1 ? '' : `_${collisionNumber}`;
        const filename = `${stem}${suffix}${extension}`;
        const resolvedPath = path.resolve(outputDirectory, filename);

        try {
            const handle = await open(resolvedPath, 'wx');
            try {
                await handle.writeFile(pdfBuffer);
            } finally {
                await handle.close();
            }
            return { resolvedPath, filename };
        } catch (error) {
            if ((error as NodeJS.ErrnoException).code === 'EEXIST') {
                collisionNumber += 1;
                continue;
            }
            throw new Error(`Could not write PDF "${resolvedPath}": ${String(error)}`);
        }
    }

    throw new Error(`Could not reserve a unique PDF filename in "${outputDirectory}".`);
}

export async function saveConfirmationPdfDownload(
    download: Download,
    projectRoot: string = process.cwd(),
    pdfRenderingMs: number,
): Promise<PdfGenerationResult> {
    const outputDirectory = path.resolve(projectRoot, 'test-results', 'pdf');
    await mkdir(outputDirectory, { recursive: true });
    const filename = download.suggestedFilename();
    if (path.extname(filename).toLowerCase() !== '.pdf') {
        throw new Error(`The order confirmation download is not a PDF: "${filename}"`);
    }

    const writeStartedAt = performance.now();
    const pdfBuffer = await readFile(await download.path());
    const written = await reserveAndWritePdf(outputDirectory, filename, pdfBuffer);
    const pdfWriteMs = Number((performance.now() - writeStartedAt).toFixed(2));

    const validationStartedAt = performance.now();
    const result = await validatePdf(written.resolvedPath, written.filename);
    const pdfValidationMs = Number((performance.now() - validationStartedAt).toFixed(2));
    return {
        ...result,
        pdfRenderingMs,
        pdfWriteMs,
        pdfValidationMs,
    };
}

export async function validatePdf(
    resolvedPath: string,
    filename: string,
): Promise<PdfGenerationResult> {
    let fileStats;
    try {
        fileStats = await stat(resolvedPath);
    } catch (error) {
        throw new Error(`PDF file does not exist at "${resolvedPath}": ${String(error)}`);
    }

    if (!fileStats.isFile()) {
        throw new Error(`PDF output is not a regular file: "${resolvedPath}"`);
    }

    const handle = await open(resolvedPath, 'r');
    let pdfBytes: Buffer;
    try {
        const chunk = Buffer.allocUnsafe(fileStats.size);
        await handle.read(chunk, 0, fileStats.size, 0);
        pdfBytes = chunk;
    } finally {
        await handle.close();
    }

    const signatureValid = pdfBytes.subarray(0, 5).toString('ascii') === '%PDF-';
    const tail = pdfBytes.subarray(Math.max(0, pdfBytes.length - 4096)).toString('latin1');
    const structureValid =
        pdfBytes.length > 100 &&
        pdfBytes.includes(Buffer.from(' obj')) &&
        tail.includes('%%EOF');

    let textExtractionAvailable = false;
    let textExtractionError = '';
    let extractedText = '';
    let headingFound = false;
    let messageFound = false;

    const parser = new PDFParse({ data: pdfBytes });
    try {
        const textResult = await parser.getText();
        textExtractionAvailable = true;
        extractedText = textResult.text;
        headingFound = extractedText.includes('Thank you for your order!');
        messageFound = extractedText.includes(
            'will arrive just as fast as the pony can get there.',
        );
    } catch (error) {
        textExtractionAvailable = false;
        textExtractionError =
            error instanceof Error
                ? error.message
                : `Independent PDF text extraction failed: ${String(error)}`;
    } finally {
        await parser.destroy();
    }

    const relativePath = path.relative(process.cwd(), resolvedPath).split(path.sep).join('/');

    return {
        filename,
        resolvedPath,
        relativePath,
        sizeBytes: fileStats.size,
        signatureValid,
        structureValid,
        textExtractionAvailable,
        textExtractionError,
        extractedText,
        headingFound,
        messageFound,
        pdfRenderingMs: 0,
        pdfWriteMs: 0,
        pdfValidationMs: 0,
    };
}
