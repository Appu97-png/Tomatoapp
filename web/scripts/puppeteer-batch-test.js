const puppeteer = require('puppeteer');
const path = require('path');
const fs = require('fs');

(async () => {
  // Test a mix of Ripe / Unripe / Reject images to validate category-based confidence/rating.
  const ripeDir = path.resolve(__dirname, '..', 'public', 'Ripe');
  const unripeDir = path.resolve(__dirname, '..', 'public', 'Unripe');
  const rejectDir = path.resolve(__dirname, '..', 'public', 'Reject');
  const ripeSamples = ['healthy (1003).jpg','healthy (1109).jpg','healthy (1098).jpg'];
  const unripeSamples = ['unripe (100).jpg','unripe (110).jpg','unripe (120).jpg'];
  const rejectSamples = ['reject (1).jpg','reject (2).jpg'];
  const files = [];
  files.push(...ripeSamples.map(f=>path.join(ripeDir,f)).filter(f=>fs.existsSync(f)));
  files.push(...unripeSamples.map(f=>path.join(unripeDir,f)).filter(f=>fs.existsSync(f)));
  files.push(...rejectSamples.map(f=>path.join(rejectDir,f)).filter(f=>fs.existsSync(f)));
  if (!files.length) return console.log('No sample files found in Ripe/Unripe/Reject folders.');

  const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox','--disable-setuid-sandbox'] });
  const page = await browser.newPage();
  page.on('console', msg => console.log('PAGE LOG:', msg.text()));

  try {
    // Try connect
    let connected = false;
    let baseUrl = null;
    for (let port = 3000; port <= 3010; port++) {
      try {
        await page.goto(`http://localhost:${port}/scanner`, { waitUntil: 'domcontentloaded', timeout: 5000 });
        if (page.url().includes('/scanner') || (await page.title().catch(()=>''))) {
          connected = true; baseUrl = `http://localhost:${port}`; break;
        }
      } catch (e) {}
    }
    if (!connected) {
      // Attempt to spawn a local dev server on port 3000, then probe again
      console.log('No dev server found — starting a local dev server on port 3000 for tests');
      const spawn = require('child_process').spawn;
      // Use the environment port to force create-react-app to use port 3000
      const env = Object.assign({}, process.env, { PORT: '3000' });
      const server = spawn('npm', ['start'], { cwd: path.resolve(__dirname, '..'), env, shell: true, stdio: ['ignore','pipe','pipe'] });
      server.stdout.on('data', d => process.stdout.write(`[dev-server] ${d}`));
      server.stderr.on('data', d => process.stderr.write(`[dev-server] ${d}`));
      // Poll for server availability on 3000
      const startTime = Date.now();
      const timeout = 120000; // 2 minutes max
      while (!connected && (Date.now() - startTime) < timeout) {
        try {
          await page.goto('http://localhost:3000/scanner', { waitUntil: 'domcontentloaded', timeout: 3000 });
          connected = true; baseUrl = 'http://localhost:3000';
          break;
        } catch (e) {
          await new Promise(res => setTimeout(res, 1000));
        }
      }
      if (!connected) {
        // Clean up server process
        try { server.kill(); } catch (e) {}
        throw new Error('Could not connect to a spawned local dev server on port 3000');
      }
      // Keep server running for the duration of the test and kill it at the end of the test (final block)
      console.log('Connected to spawned dev server on port 3000');
      // Expose server for cleanup
      global.__TEST_SPAWNED_DEV_SERVER = server;
    }
    console.log('Connected to', baseUrl);

    const results = [];
    // We'll query new file input each iteration (handles are invalid after navigation)

    for (const file of files) {
      console.log('Uploading', file);
      await page.goto(`${baseUrl}/scanner`, { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('input.file-input', { timeout: 5000 });
      const fileInput = await page.$('input.file-input');
      await fileInput.uploadFile(file);
      // Wait for either navigation to results or error
      let confidence = null; let rating = null; let redRatio = null; let err = null; let analysisDescription = null;
      try {
        await page.waitForNavigation({ timeout: 15000 });
        await page.waitForSelector('.confidence-value', { timeout: 15000 });
        const confText = await page.evaluate(() => {
          const el = document.querySelector('.confidence-value');
          return el ? el.innerText : null;
        });
        const confNum = confText ? parseInt(confText.replace('%','').trim(),10) : null;
        confidence = confNum;
        const ratingText = await page.evaluate(() => {
          const el = document.querySelector('.rating-value');
          return el ? el.innerText : null;
        });
        const ratingNum = ratingText ? parseInt(ratingText.replace('/5','').trim(),10) : null;
        rating = ratingNum;
        analysisDescription = await page.evaluate(() => {
          const el = document.querySelector('.description-text');
          return el ? el.innerText : null;
        });
        // Try to find redRatio in the page context
        const rr = await page.evaluate(() => {
          try {
            if (typeof window.__LAST_DETECTION_RED_RATIO !== 'undefined') return window.__LAST_DETECTION_RED_RATIO;
            // fallback: parse description text for 'ripe coverage ~xx%'
            const d = document.querySelector('.description-text');
            if (!d) return null;
            const m = /ripe coverage ~([0-9]{1,3})%/.exec(d.innerText);
            if (m) return parseInt(m[1], 10)/100;
            return null;
          } catch(e){ return null }
        });
        redRatio = rr;
      } catch (e) {
        // Maybe error element popped up
        const errEl = await page.$('.error');
        if (errEl) err = await page.evaluate(el => el.innerText, errEl);
      }
      results.push({ file, confidence, rating, redRatio, err, description: analysisDescription });
      // Return to scanner ready for next file (handled at start of loop)
      // slight delay
      await new Promise(res=>setTimeout(res, 500));
    }
    console.log('Batch results:'); console.table(results);
    // Add a simulated camera scan of a human face to check whether skin-size rejection prevents false positives:
    try {
      const humanFace = `C:/Users/Akash B M/OneDrive/Pictures/Screenshots/Screenshot 2025-11-07 135748.png`;
      if (fs.existsSync(humanFace)) {
        const ext = path.extname(humanFace).substring(1) || 'png';
        const b64 = fs.readFileSync(humanFace, { encoding: 'base64' });
        const dataUrl = `data:image/${ext};base64,${b64}`;
        // ensure the page is ready
        await page.goto(`${baseUrl}/scanner`, { waitUntil: 'domcontentloaded' });
        const analyzeRes = await page.evaluate(async (d) => {
          if (window.__analyzeDataUrlAsCamera) return await window.__analyzeDataUrlAsCamera(d);
          return null;
        }, dataUrl);
        console.log('Simulated camera analyze (human face):', analyzeRes && analyzeRes.detection && analyzeRes.detection.redRatio, 'isTomato:', analyzeRes && analyzeRes.isTomato, 'confidence:', analyzeRes && analyzeRes.confidence, 'skinRatio:', analyzeRes && analyzeRes.detection && analyzeRes.detection.skinRatio);
      }
    } catch (e) { console.warn('Simulated camera analyze failed:', e); }
  } catch (err) {
    console.error('Test failed:', err);
  } finally { await browser.close(); }
})();
