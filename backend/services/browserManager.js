// Most sources use JSON or HTML. Load Playwright only when rendering is needed.
async function launchBrowser() {
  const { chromium } = require('playwright');
  return chromium.launch({ headless: true });
}

module.exports = { launchBrowser };
