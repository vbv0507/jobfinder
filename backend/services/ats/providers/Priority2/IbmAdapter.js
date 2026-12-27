const BaseAdapter = require('../../BaseAdapter');
const { launchBrowser } = require('../../../browserManager');

// IBM's public search renders 30 cards at a time. Pagination is a JS action.
class IbmAdapter extends BaseAdapter {
  get parserName() { return 'IBM Careers'; }

  async searchJobs() {
    const browser = await launchBrowser();
    try {
      const page = await browser.newPage();
      await page.goto(this.company.careerUrl, { waitUntil: 'domcontentloaded' });
      const cards = page.locator('a[href*="JobDetail?jobId="]');
      const jobs = new Map();
      for (let number = 1; number <= 10; number++) {
        await cards.first().waitFor({ timeout: 15000 });
        const items = await cards.evaluateAll(links => links.map(link => ({
          title: link.querySelector('.bx--card__heading')?.innerText,
          location: link.querySelector('.ibm--card__copy__inner')?.innerText.split('\n').pop(),
          url: link.href,
          description: link.innerText,
        })));
        for (const item of items) {
          const jobId = new URL(item.url).searchParams.get('jobId');
          jobs.set(jobId, this.normalizeJob({ ...item, jobId, source: 'ibm' }));
        }
        const next = page.getByRole('link', { name: 'Next', exact: true });
        if (items.length < 30 || !await next.isVisible() || await next.getAttribute('aria-disabled') === 'true') break;
        await next.press('Enter', { timeout: 5000 });
        await page.waitForFunction(first => {
          const card = document.querySelector('a[href*="JobDetail?jobId="]');
          return card && card.href !== first;
        },
          items[0].url, { timeout: 10000 });
      }
      return [...jobs.values()].filter(Boolean);
    } finally {
      await browser.close();
    }
  }
}

module.exports = IbmAdapter;
