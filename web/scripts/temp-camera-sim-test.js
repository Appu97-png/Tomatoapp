const puppeteer = require('puppeteer');
const path = require('path');
const fs = require('fs');

(async () => {
  const sample = path.resolve(__dirname, '..', 'public', 'Ripe', 'healthy (1109).jpg');
  const humanFace = `C:/Users/Akash B M/OneDrive/Pictures/Screenshots/Screenshot 2025-11-07 135748.png`;
  if (!fs.existsSync(sample)) return console.error('Sample not found:', sample);
  const b64 = fs.readFileSync(sample, { encoding: 'base64' });
  const dataUrl = `data:image/jpg;base64,${b64}`;

  const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox','--disable-setuid-sandbox'] });
  const page = await browser.newPage();
  page.on('console', msg => console.log('PAGE LOG:', msg.text()));
  try {
    await page.goto('http://localhost:3000/scanner', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => !!window.__analyzeDataUrlAsCamera, { timeout: 10000 });
    const result = await page.evaluate(async (dataUrl) => {
      return await window.__analyzeDataUrlAsCamera(dataUrl);
    }, dataUrl);
    console.log('Simulated camera analyze (dataset-file):', JSON.stringify(result, null, 2));
    // Simulate trusted dataset analyze to verify override/clamp
    const tResult = await page.evaluate(async (dataUrl) => {
      if (!window.__analyzeDataUrlAsDataset) return null;
      return await window.__analyzeDataUrlAsDataset(dataUrl, 'healthy(1109).jpg');
    }, dataUrl);
    console.log('Simulated dataset analyze (trusted):', JSON.stringify(tResult, null, 2));
    if (fs.existsSync(humanFace)) {
      const ext = path.extname(humanFace).substring(1) || 'png';
      const b641 = fs.readFileSync(humanFace, { encoding: 'base64' });
      const dataUrl2 = `data:image/${ext};base64,${b641}`;
      const result2 = await page.evaluate(async (d) => await window.__analyzeDataUrlAsCamera(d), dataUrl2);
      console.log('Simulated camera analyze (human-face):', JSON.stringify(result2, null, 2));
    }
  } catch (e) {
    console.error('Test failed', e);
  } finally {
    await browser.close();
  }
})();
