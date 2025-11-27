import { Router } from 'express';
import { getDb } from './db.js';

const router = Router();

function normalizeScanInput(body) {
  const { imageUri, analysisResult, timestamp } = body;
  if (!imageUri || !analysisResult || !timestamp) {
    return { valid: false, error: 'imageUri, analysisResult, timestamp are required' };
  }
  const {
    severity = 'Unknown',
    confidence = 0,
    description = '',
    recommendations = [],
    isTomato = false,
  } = analysisResult;
  return {
    valid: true,
    data: {
      imageUri,
      severity,
      confidence: Math.round(Number(confidence) || 0),
      description,
      recommendations: JSON.stringify(recommendations || []),
      isTomato: isTomato ? 1 : 0,
      timestamp,
    },
  };
}

router.get('/', async (req, res) => {
  try {
    const db = await getDb();
    const rows = await db.allAsync(
      'SELECT id, imageUri, severity, confidence, description, recommendations, isTomato, timestamp FROM scans ORDER BY datetime(timestamp) DESC'
    );
    const scans = rows.map((r) => ({
      id: r.id,
      imageUri: r.imageUri,
      analysisResult: {
        severity: r.severity,
        confidence: r.confidence,
        description: r.description,
        recommendations: JSON.parse(r.recommendations || '[]'),
        isTomato: Boolean(r.isTomato),
      },
      timestamp: r.timestamp,
    }));
    res.json(scans);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch scans' });
  }
});

router.post('/', async (req, res) => {
  try {
    const norm = normalizeScanInput(req.body);
    if (!norm.valid) return res.status(400).json({ error: norm.error });
    const { data } = norm;
    const db = await getDb();
    const stmt = await db.runAsync(
      'INSERT INTO scans (imageUri, severity, confidence, description, recommendations, isTomato, timestamp) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [
        data.imageUri,
        data.severity,
        data.confidence,
        data.description,
        data.recommendations,
        data.isTomato,
        data.timestamp,
      ]
    );
    const created = await db.getAsync('SELECT * FROM scans WHERE id = ?', [stmt.lastID]);
    res.status(201).json({ id: created.id });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to create scan' });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid id' });
    const db = await getDb();
    const result = await db.runAsync('DELETE FROM scans WHERE id = ?', [id]);
    if (result.changes === 0) return res.status(404).json({ error: 'Not found' });
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to delete scan' });
  }
});

router.get('/stats/summary', async (req, res) => {
  try {
    const db = await getDb();
    const total = await db.getAsync('SELECT COUNT(*) as c FROM scans');
    const healthy = await db.getAsync("SELECT COUNT(*) as c FROM scans WHERE severity = 'Healthy'");
    const mild = await db.getAsync("SELECT COUNT(*) as c FROM scans WHERE severity = 'Mild Infection'");
    const severe = await db.getAsync("SELECT COUNT(*) as c FROM scans WHERE severity = 'Severe'");
    const avg = await db.getAsync('SELECT AVG(confidence) as a FROM scans');
    const last = await db.getAsync('SELECT timestamp FROM scans ORDER BY datetime(timestamp) DESC LIMIT 1');
    res.json({
      totalScans: total?.c || 0,
      healthyCount: healthy?.c || 0,
      mildInfectionCount: mild?.c || 0,
      severeCount: severe?.c || 0,
      averageConfidence: Math.round(avg?.a || 0),
      lastScanDate: last?.timestamp || null,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to compute stats' });
  }
});

router.get('/export', async (req, res) => {
  try {
    const db = await getDb();
    const scans = await db.allAsync('SELECT * FROM scans ORDER BY datetime(timestamp) DESC');
    const payload = {
      exportDate: new Date().toISOString(),
      version: '1.0.0',
      scanHistory: scans.map((r) => ({
        imageUri: r.imageUri,
        analysisResult: {
          severity: r.severity,
          confidence: r.confidence,
          description: r.description,
          recommendations: JSON.parse(r.recommendations || '[]'),
          isTomato: Boolean(r.isTomato),
        },
        timestamp: r.timestamp,
      })),
    };
    res.json(payload);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to export data' });
  }
});

router.post('/import', async (req, res) => {
  try {
    const { scanHistory } = req.body || {};
    if (!Array.isArray(scanHistory)) return res.status(400).json({ error: 'scanHistory array required' });
    const db = await getDb();
    let inserted = 0;
    for (const item of scanHistory) {
      const norm = normalizeScanInput(item);
      if (!norm.valid) continue;
      const d = norm.data;
      await db.runAsync(
        'INSERT INTO scans (imageUri, severity, confidence, description, recommendations, isTomato, timestamp) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [d.imageUri, d.severity, d.confidence, d.description, d.recommendations, d.isTomato, d.timestamp]
      );
      inserted++;
    }
    res.json({ inserted });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to import data' });
  }
});

export default router;


