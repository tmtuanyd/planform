import { defineConfig, devices } from '@playwright/test'

const PORT = 4102

export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  // The 3D view is drawn in software here, so its first frames can take seconds.
  expect: { timeout: 15_000 },
  retries: process.env.CI ? 1 : 0,
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
    // Headless machines have no GPU. SwiftShader draws the 3D view in software.
    launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } }, testIgnore: /phone/ },
    { name: 'phone', use: { ...devices['Pixel 7'], viewport: { width: 390, height: 844 } }, testMatch: /phone/ },
  ],
  webServer: { command: 'npm run preview', port: PORT, reuseExistingServer: !process.env.CI },
})
