import AsyncStorage from '@react-native-async-storage/async-storage';

// Optional: configure API base URL via env; falls back to localhost
const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_URL || process.env.API_URL || 'http://localhost:3000';

async function fetchWithTimeout(resource, options = {}) {
  const { timeout = 6000, ...rest } = options;
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeout);
  try {
    const res = await fetch(resource, { ...rest, signal: controller.signal });
    clearTimeout(id);
    return res;
  } catch (e) {
    clearTimeout(id);
    throw e;
  }
}

async function backendAvailable() {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}/api/scans`, { method: 'GET' });
    return res.ok;
  } catch (_) {
    return false;
  }
}

const SCAN_HISTORY_KEY = 'tomato_scan_history';
const MAX_HISTORY_ITEMS = 100;

// Save scan result to local storage
export async function saveScanResult(scanData) {
  try {
    // Try backend first
    if (await backendAvailable()) {
      const res = await fetchWithTimeout(`${API_BASE_URL}/api/scans`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageUri: scanData.imageUri,
          analysisResult: scanData.analysisResult,
          timestamp: scanData.timestamp || new Date().toISOString(),
        }),
        timeout: 8000,
      });
      if (!res.ok) throw new Error('Backend save failed');
    }

    // Always update local cache as fallback
    const existingHistory = await getScanHistoryLocalOnly();
    const updatedHistory = [scanData, ...existingHistory];
    if (updatedHistory.length > MAX_HISTORY_ITEMS) {
      updatedHistory.splice(MAX_HISTORY_ITEMS);
    }
    await AsyncStorage.setItem(SCAN_HISTORY_KEY, JSON.stringify(updatedHistory));
    return true;
  } catch (error) {
    console.error('Error saving scan result:', error);
    throw error;
  }
}

// Local-only helper
async function getScanHistoryLocalOnly() {
  try {
    const historyData = await AsyncStorage.getItem(SCAN_HISTORY_KEY);
    return historyData ? JSON.parse(historyData) : [];
  } catch (error) {
    console.error('Error getting scan history:', error);
    return [];
  }
}

// Get scan history (backend with fallback to local)
export async function getScanHistory() {
  try {
    if (await backendAvailable()) {
      const res = await fetchWithTimeout(`${API_BASE_URL}/api/scans`, { method: 'GET', timeout: 6000 });
      if (res.ok) {
        const scans = await res.json();
        // Refresh local cache
        await AsyncStorage.setItem(SCAN_HISTORY_KEY, JSON.stringify(scans));
        return scans;
      }
    }
  } catch (_) {
    // fall back
  }
  return getScanHistoryLocalOnly();
}

// Clear all scan history
export async function clearScanHistory() {
  try {
    await AsyncStorage.removeItem(SCAN_HISTORY_KEY);
    return true;
  } catch (error) {
    console.error('Error clearing scan history:', error);
    throw error;
  }
}

// Get scan statistics
export async function getScanStatistics() {
  try {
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
        case 'Healthy':
          acc.healthyCount++;
          break;
        case 'Mild Infection':
          acc.mildInfectionCount++;
          break;
        case 'Severe':
          acc.severeCount++;
          break;
      }
      
      return acc;
    }, {
      totalScans: 0,
      healthyCount: 0,
      mildInfectionCount: 0,
      severeCount: 0,
      confidenceSum: 0
    });
    
    return {
      ...stats,
      averageConfidence: Math.round(stats.confidenceSum / stats.totalScans),
      lastScanDate: history[0]?.timestamp || null
    };
  } catch (error) {
    console.error('Error getting scan statistics:', error);
    return {
      totalScans: 0,
      healthyCount: 0,
      mildInfectionCount: 0,
      severeCount: 0,
      averageConfidence: 0,
      lastScanDate: null
    };
  }
}

// Export scan data (for sharing or backup)
export async function exportScanData() {
  try {
    const history = await getScanHistory();
    const statistics = await getScanStatistics();
    
    return {
      exportDate: new Date().toISOString(),
      statistics,
      scanHistory: history,
      version: '1.0.0'
    };
  } catch (error) {
    console.error('Error exporting scan data:', error);
    throw error;
  }
}

// Import scan data (for restore)
export async function importScanData(data) {
  try {
    if (!data || !data.scanHistory) {
      throw new Error('Invalid data format');
    }
    
    // Validate data structure
    const isValid = data.scanHistory.every(scan => 
      scan.imageUri && 
      scan.analysisResult && 
      scan.timestamp
    );
    
    if (!isValid) {
      throw new Error('Invalid scan data structure');
    }
    
    await AsyncStorage.setItem(SCAN_HISTORY_KEY, JSON.stringify(data.scanHistory));
    return true;
  } catch (error) {
    console.error('Error importing scan data:', error);
    throw error;
  }
}

// Get recent scans (last N days)
export async function getRecentScans(days = 7) {
  try {
    const history = await getScanHistory();
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - days);
    
    return history.filter(scan => 
      new Date(scan.timestamp) >= cutoffDate
    );
  } catch (error) {
    console.error('Error getting recent scans:', error);
    return [];
  }
}

// Search scans by severity
export async function searchScansBySeverity(severity) {
  try {
    const history = await getScanHistory();
    return history.filter(scan => 
      scan.analysisResult.severity === severity
    );
  } catch (error) {
    console.error('Error searching scans by severity:', error);
    return [];
  }
}

// Delete specific scan
export async function deleteScan(scanIndex) {
  try {
    const history = await getScanHistory();
    
    if (scanIndex >= 0 && scanIndex < history.length) {
      // Try backend delete by id if available
      const item = history[scanIndex];
      if (item && item.id && (await backendAvailable())) {
        try {
          await fetchWithTimeout(`${API_BASE_URL}/api/scans/${item.id}`, { method: 'DELETE', timeout: 6000 });
        } catch (_) {
          // ignore and proceed with local update
        }
      }
      history.splice(scanIndex, 1);
      await AsyncStorage.setItem(SCAN_HISTORY_KEY, JSON.stringify(history));
      return true;
    }
    
    return false;
  } catch (error) {
    console.error('Error deleting scan:', error);
    throw error;
  }
}

// Direct delete by backend id
export async function deleteScanById(id) {
  try {
    if (await backendAvailable()) {
      const res = await fetchWithTimeout(`${API_BASE_URL}/api/scans/${id}`, { method: 'DELETE', timeout: 6000 });
      if (!res.ok) throw new Error('Backend delete failed');
    }
    // also update local cache if present
    const history = await getScanHistoryLocalOnly();
    const idx = history.findIndex((h) => h.id === id);
    if (idx >= 0) {
      history.splice(idx, 1);
      await AsyncStorage.setItem(SCAN_HISTORY_KEY, JSON.stringify(history));
    }
    return true;
  } catch (error) {
    console.error('Error deleting scan by id:', error);
    throw error;
  }
}
