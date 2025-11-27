const puppeteer = require('puppeteer');
const path = require('path');

(async () => {
  const nonTomato = `C:/Users/Akash B M/OneDrive/Pictures/Screenshots/Screenshot 2025-11-07 135748.png`;
  const ripe = path.resolve(__dirname, '..', 'public', 'Ripe', 'healthy (10).jpg');
  console.log('Using files:\n', nonTomato, '\n', ripe);

  const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox','--disable-setuid-sandbox'] });
  const page = await browser.newPage();
  page.on('console', msg => console.log('PAGE LOG:', msg.text()));

  try {
    // Try to find a running dev server on localhost:3000-3010
    let connected = false;
    let baseUrl = null;
    for (let port = 3000; port <= 3010; port++) {
      try {
        const url = `http://localhost:${port}/scanner`;
        await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 5000 });
        // basic check
        if (page.url().includes('/scanner') || (await page.title().catch(()=>''))) {
          connected = true;
          baseUrl = `http://localhost:${port}`;
          console.log('Connected to dev server at', baseUrl);
          break;
        }
      } catch (e) {
        // try next
      }
    }
    if (!connected) throw new Error('Could not connect to local dev server on ports 3000-3010');

    // Wait for the hidden file input
    const fileInput = await page.$('input.file-input');
    if (!fileInput) throw new Error('file input not found');

    // Upload non-tomato
    console.log('Uploading non-tomato image...');
    try {
      await fileInput.uploadFile(nonTomato);
    } catch (e) {
      console.warn('Non-tomato file upload failed (file may not exist):', e.message);
    }

    // Wait for analysis to complete: either an error appears or navigation to /results
    let errorText = null;
    try {
      await page.waitForFunction(() => {
        const err = document.querySelector('.error');
        return !!err && err.innerText.trim().length > 0;
      }, { timeout: 10000 });
      const errEl = await page.$('.error');
      errorText = await page.evaluate(el => el.innerText, errEl);
    } catch (e) {
      console.log('No error shown for non-tomato within timeout.');
    }
    console.log('Non-tomato UI output:\n', errorText);

    // Now upload a ripe tomato image from dataset
    console.log('Uploading ripe dataset image...');
    try {
      await fileInput.uploadFile(ripe);
    } catch (e) {
      console.warn('Ripe file upload failed (file may not exist):', e.message);
    }

    // Wait for navigation to /results which indicates success
    try {
      await page.waitForNavigation({ timeout: 15000 });
      console.log('Navigation happened. Current URL:', page.url());
      // capture some result text if present
      const resultNode = await page.$('body');
      const bodyText = await page.evaluate(el => el.innerText.slice(0, 800), resultNode);
      console.log('Results page snippet:\n', bodyText);
    } catch (e) {
      console.log('Did not navigate to /results within timeout.');
      // Maybe results are presented differently - capture any error text
      const errEl = await page.$('.error');
      if (errEl) console.log('Error after ripe upload:', await page.evaluate(el => el.innerText, errEl));
    }

  } catch (err) {
    console.error('Test failed:', err);
  } finally {
    await browser.close();
  }
})();
