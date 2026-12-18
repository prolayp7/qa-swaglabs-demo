# QA Swag Labs Demo

An end-to-end test automation framework for [Sauce Demo](https://www.saucedemo.com/) built with Playwright and TypeScript. The project uses the Page Object Model and covers login, product sorting, cart, checkout, order completion, PDF validation, performance, security, and test recording.

## Test coverage

| Area | Description |
| --- | --- |
| `TC01` | Login behavior for valid, invalid, empty, and locked-out credentials |
| `TC02` | Product sorting and re-sorting after navigation |
| `TC03` | Adding one or every product to the cart |
| `TC04` | Cart contents, empty-cart behavior, and cart persistence |
| `TC05` | Checkout field validation and order overview |
| `TC06` | Completing an order and verifying the confirmation |
| `TC07` | Downloading and validating the order confirmation PDF |
| Security | Password masking, credential errors, logout, cookie flags, and HTTP headers |
| Performance | Login timing for all configured Sauce Demo users |

## Technology

- Playwright Test
- TypeScript
- Page Object Model
- `pdf-parse` for PDF text validation
- Chromium (default test browser)

## Project structure

```text
qa-swaglabs-demo/
├── pages/                  # Page Object classes
├── test-data/              # Login and checkout test data
├── tests/
│   ├── assignment/         # TC01-TC07 functional test suites
│   ├── performance/        # Login performance tests
│   ├── security/           # Browser and authentication security checks
│   └── utils/              # Cart, checkout, order, PDF, and price helpers
├── playwright.config.ts
├── playwright.performance.config.ts
├── playwright.security.config.ts
├── playwright.recording.config.ts
├── package.json
└── package-lock.json
```

## Prerequisites

- Node.js 20 or newer
- npm
- Internet access to `https://www.saucedemo.com/`

## Installation

```powershell
git clone https://github.com/prolayp7/qa-swaglabs-demo.git
cd qa-swaglabs-demo
npm install
npx playwright install chromium
```

## Running tests

Run the complete functional suite:

```powershell
npm test
```

Run one browser visible:

```powershell
npm run test:headed
```

Run a specific functional test:

```powershell
npx playwright test tests/assignment/TC01-login.spec.ts
npx playwright test tests/assignment/TC02-product-sorting.spec.ts
npx playwright test tests/assignment/TC03-add-to-cart.spec.ts
npx playwright test tests/assignment/TC04-cart-verification.spec.ts
npx playwright test tests/assignment/TC05-checkout.spec.ts
npx playwright test tests/assignment/TC06-order-completion.spec.ts
npx playwright test tests/assignment/TC07-order-completion-pdf.spec.ts
```

Run a specific test with a visible Chromium window:

```powershell
npx playwright test tests/assignment/TC07-order-completion-pdf.spec.ts --headed
```

Run performance tests five times:

```powershell
npm run test:performance
```

Run performance tests in headed mode:

```powershell
npm run test:performance:headed
```

Run security tests:

```powershell
npm run test:security
```

Run all functional, performance, and security suites:

```powershell
npm run test:all
```

Run tests with the recording configuration:

```powershell
npm run test:record
```

## Reports

Generate the HTML report and open it after a functional run:

```powershell
npm run report
```

Open the performance report:

```powershell
npm run report:performance
```

Open the security report:

```powershell
npm run report:security
```

Report locations:

| Suite | HTML report |
| --- | --- |
| Functional | `playwright.report/index.html` |
| Performance | `playwright-performance-report/index.html` |
| Security | `playwright-security-report/index.html` |

PDF order confirmations are saved in `test-results/pdf/`.

## Type checking

Run the TypeScript compiler without emitting files:

```powershell
npm run typecheck
```

## Configuration

- `playwright.config.ts` defines the base configuration, Chromium project, desktop browser settings, screenshots, traces, and HTML reporting.
- `playwright.performance.config.ts` runs the performance suite serially and saves performance reports separately.
- `playwright.security.config.ts` targets `tests/security` and saves security reports separately.
- `playwright.recording.config.ts` enables screenshots, slow motion, and a 1600x900 viewport for recorded runs.

The default application URL is `https://www.saucedemo.com/`.

## Test artifacts

Generated artifacts include:

- HTML reports
- Screenshots for failed functional tests
- Browser traces for failed tests
- JSON execution results attached to individual tests
- Downloaded and validated order confirmation PDFs
- Performance timing attachments
