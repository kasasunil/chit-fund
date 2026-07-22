const { defineConfig, devices } = require('@playwright/test');

module.exports = defineConfig({
  testDir: './tests',
  timeout: 30000,
  workers: 1,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: process.env.BASE_URL || 'http://127.0.0.1:8080',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure'
  },
  projects: [
    {
      name: 'small-phone',
      use: { ...devices['iPhone SE'] }
    },
    {
      name: 'common-phone',
      use: { ...devices['Pixel 7'] }
    },
    {
      name: 'large-phone',
      use: { ...devices['iPhone 15 Pro Max'] }
    }
  ]
});
