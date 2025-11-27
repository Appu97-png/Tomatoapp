import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { getScanHistory, clearScanHistory, getScanStatistics } from '../utils/storage';
import { deleteScanById } from '../utils/storage';
import './History.css';

const History = () => {
  const [scanHistory, setScanHistory] = useState([]);
  const [statistics, setStatistics] = useState(null);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    loadHistory();
  }, []);

  const loadHistory = async () => {
    try {
      const [history, stats] = await Promise.all([
        getScanHistory(),
        getScanStatistics()
      ]);
      setScanHistory(history);
      setStatistics(stats);
    } catch (error) {
      console.error('Error loading history:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleClearHistory = () => {
    if (window.confirm('Are you sure you want to clear all scan history? This action cannot be undone.')) {
      clearScanHistory().then(() => {
        setScanHistory([]);
        setStatistics({
          totalScans: 0,
          healthyCount: 0,
          mildInfectionCount: 0,
          severeCount: 0,
          averageConfidence: 0,
          lastScanDate: null
        });
      }).catch(error => {
        console.error('Error clearing history:', error);
      });
    }
  };

  const getSeverityClass = (severity) => {
    switch (severity) {
      case 'Healthy':
        return 'severity-healthy';
      case 'Mild Infection':
        return 'severity-mild';
      case 'Severe':
        return 'severity-severe';
      default:
        return 'severity-healthy';
    }
  };

  const getSeverityIcon = (severity) => {
    switch (severity) {
      case 'Healthy':
        return '✅';
      case 'Mild Infection':
        return '⚠️';
      case 'Severe':
        return '🚨';
      default:
        return '❓';
    }
  };

  const renderRating = (rating) => {
    if (typeof rating !== 'number') return null;
    const clamped = Math.max(0, Math.min(5, Math.round(rating)));
    return (
      <div className="history-rating" aria-label={`Rating ${clamped} out of 5`}>
        <div className="history-rating-stars" aria-hidden="true">
          {Array.from({ length: 5 }).map((_, index) => (
            <span key={index} className={`history-rating-star ${index < clamped ? 'filled' : ''}`}>
              ★
            </span>
          ))}
        </div>
        <span className="history-rating-value">{clamped}/5</span>
      </div>
    );
  };

  const formatDate = (timestamp) => {
    const date = new Date(timestamp);
    return date.toLocaleDateString() + ' ' + date.toLocaleTimeString();
  };

  const handleItemClick = (item) => {
    navigate('/results', {
      state: {
        imageUri: item.imageUri,
        analysisResult: item.analysisResult
      }
    });
  };

  if (loading) {
    return (
      <div className="history-container">
        <div className="container">
          <div className="loading">
            <div className="loading-spinner"></div>
            <p>Loading history...</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="history-container">
      <div className="container">
        <div className="history-header">
          <h1>Scan History</h1>
          {scanHistory.length > 0 && (
            <button 
              className="btn btn-secondary"
              onClick={handleClearHistory}
            >
              🗑️ Clear History
            </button>
          )}
        </div>

        {statistics && statistics.totalScans > 0 && (
          <div className="statistics-section">
            <h2>Statistics</h2>
            <div className="stats-grid">
              <div className="stat-card">
                <div className="stat-number">{statistics.totalScans}</div>
                <div className="stat-label">Total Scans</div>
              </div>
              <div className="stat-card">
                <div className="stat-number">{statistics.healthyCount}</div>
                <div className="stat-label">Healthy</div>
              </div>
              <div className="stat-card">
                <div className="stat-number">{statistics.mildInfectionCount}</div>
                <div className="stat-label">Mild Issues</div>
              </div>
              <div className="stat-card">
                <div className="stat-number">{statistics.severeCount}</div>
                <div className="stat-label">Severe Issues</div>
              </div>
              <div className="stat-card">
                <div className="stat-number">{statistics.averageConfidence}%</div>
                <div className="stat-label">Avg Confidence</div>
              </div>
            </div>
          </div>
        )}

        {scanHistory.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon">📊</div>
            <h2>No scans yet</h2>
            <p>Start scanning tomatoes to see your history here</p>
            <button 
              className="btn btn-primary"
              onClick={() => navigate('/scanner')}
            >
              🍅 Start Scanning
            </button>
          </div>
        ) : (
          <div className="history-list">
            <h2>Recent Scans</h2>
            <div className="history-grid">
              {scanHistory.map((item, index) => (
                <div 
                  key={index} 
                  className="history-item"
                  onClick={() => handleItemClick(item)}
                >
                  <div className="history-image-container">
                    <img 
                      src={item.imageUri} 
                      alt="Scan result" 
                      className="history-image"
                    />
                  </div>
                  
                  <div className="history-content">
                    <div className="history-header-item">
                      <div className="history-badges">
                        <span className={`severity-badge ${getSeverityClass(item.analysisResult.severity)}`}>
                          <span className="severity-icon">{getSeverityIcon(item.analysisResult.severity)}</span>
                          <span className="severity-text">{item.analysisResult.severity}</span>
                        </span>
                        {renderRating(item.analysisResult.rating)}
                      </div>
                      <span className="confidence-text">{item.analysisResult.confidence}%</span>
                    </div>
                    
                    <div className="history-timestamp">
                      {formatDate(item.timestamp)}
                    </div>
                    
                    <div className="history-description">
                      {item.analysisResult.description.substring(0, 100)}...
                    </div>
                  </div>
                  
                  <div className="history-arrow">
                    <button
                      className="btn btn-secondary"
                      style={{ padding: '6px 10px', borderRadius: 12 }}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (window.confirm('Delete this scan?')) {
                          if (item.id) {
                            deleteScanById(item.id).then(loadHistory);
                          } else {
                            // fallback: index delete
                            // reload full list filtered by index
                            const updated = [...scanHistory];
                            updated.splice(index, 1);
                            // no direct API; just refresh from backend
                            loadHistory();
                          }
                        }
                      }}
                    >
                      🗑️ Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default History;
