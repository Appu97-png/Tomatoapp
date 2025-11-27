// Web storage utilities using backend API with local fallback cache

const SCAN_HISTORY_KEY = 'tomato_scan_history';
const MAX_HISTORY_ITEMS = 100;
const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:3000';

async function fetchJSON(url, options) {
  const res = await fetch(url, options);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function getLocalCache() {
  try {
    const raw = localStorage.getItem(SCAN_HISTORY_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

async function setLocalCache(scans) {
  try {
    localStorage.setItem(SCAN_HISTORY_KEY, JSON.stringify(scans));
  } catch {}
}

export async function saveScanResult(scanData) {
  // Save to backend
  try {
    await fetchJSON(`${API_BASE_URL}/api/scans`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        imageUri: scanData.imageUri,
        analysisResult: scanData.analysisResult,
        timestamp: scanData.timestamp || new Date().toISOString(),
      }),
    });
  } catch (e) {
    console.error('Backend save failed, caching locally:', e);
  }

  // Update local cache for immediate UX
  const existing = await getLocalCache();
  const updated = [scanData, ...existing];
  if (updated.length > MAX_HISTORY_ITEMS) updated.splice(MAX_HISTORY_ITEMS);
  await setLocalCache(updated);
  return true;
}

export async function getScanHistory() {
  try {
    const scans = await fetchJSON(`${API_BASE_URL}/api/scans`, { method: 'GET' });
    if (Array.isArray(scans) && scans.length > 0) {
      await setLocalCache(scans);
      return scans;
    }
    // If backend returns empty but we have local cache (e.g., offline previous saves), keep showing cache
    const cache = await getLocalCache();
    return cache.length > 0 ? cache : scans;
  } catch (e) {
    console.warn('Backend fetch failed, using local cache:', e);
    return getLocalCache();
  }
}

export async function clearScanHistory() {
  // No backend endpoint for full clear; just clear local cache
  localStorage.removeItem(SCAN_HISTORY_KEY);
  return true;
}

export async function getScanStatistics() {
  const history = await getScanHistory();
  if (history.length === 0) {
    return {
      totalScans: 0,
      healthyCount: 0,
      mildInfectionCount: 0,
      severeCount: 0,
      averageConfidence: 0,
      lastScanDate: null
    };
  }
  const stats = history.reduce((acc, scan) => {
    acc.totalScans++;
    acc.confidenceSum += scan.analysisResult.confidence;
    switch (scan.analysisResult.severity) {
      case 'Healthy': acc.healthyCount++; break;
      case 'Mild Infection': acc.mildInfectionCount++; break;
      case 'Severe': acc.severeCount++; break;
    }
    return acc;
  }, { totalScans: 0, healthyCount: 0, mildInfectionCount: 0, severeCount: 0, confidenceSum: 0 });
  return {
    ...stats,
    averageConfidence: Math.round(stats.confidenceSum / stats.totalScans),
    lastScanDate: history[0]?.timestamp || null
  };
}

export async function exportScanData() {
  try {
    return await fetchJSON(`${API_BASE_URL}/api/scans/export`, { method: 'GET' });
  } catch (e) {
    // Fallback: export local cache
    const history = await getLocalCache();
    const statistics = await getScanStatistics();
    return { exportDate: new Date().toISOString(), statistics, scanHistory: history, version: '1.0.0' };
  }
}

export async function importScanData(data) {
  if (!data || !Array.isArray(data.scanHistory)) throw new Error('Invalid data format');
  try {
    await fetchJSON(`${API_BASE_URL}/api/scans/import`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ scanHistory: data.scanHistory })
    });
  } catch (e) {
    console.warn('Backend import failed, caching locally:', e);
    await setLocalCache(data.scanHistory);
  }
  return true;
}

export async function getRecentScans(days = 7) {
  const history = await getScanHistory();
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - days);
  return history.filter(s => new Date(s.timestamp) >= cutoff);
}

export async function searchScansBySeverity(severity) {
  const history = await getScanHistory();
  return history.filter(s => s.analysisResult.severity === severity);
}

export async function deleteScan(scanIndex) {
  const history = await getScanHistory();
  if (scanIndex < 0 || scanIndex >= history.length) return false;
  const item = history[scanIndex];
  if (item && item.id) {
    try {
      await fetchJSON(`${API_BASE_URL}/api/scans/${item.id}`, { method: 'DELETE' });
    } catch (e) {
      console.warn('Backend delete failed, updating local cache only:', e);
    }
  }
  history.splice(scanIndex, 1);
  await setLocalCache(history);
  return true;
}

export async function deleteScanById(id) {
  try {
    await fetchJSON(`${API_BASE_URL}/api/scans/${id}`, { method: 'DELETE' });
  } catch (e) {
    console.warn('Backend delete by id failed, updating local cache only:', e);
  }
  const history = await getLocalCache();
  const idx = history.findIndex((h) => h.id === id);
  if (idx >= 0) {
    history.splice(idx, 1);
    await setLocalCache(history);
  }
  return true;
}

export function downloadScanData() {
  exportScanData().then(data => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tomato-scan-data-${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }).catch(error => {
    console.error('Error downloading scan data:', error);
  });
}
