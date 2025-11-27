import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { saveScanResult } from '../utils/storage';
import './Results.css';

const Results = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const [saved, setSaved] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  
  const { imageUri, analysisResult } = location.state || {};

  const formatPercent = (value) => {
    if (typeof value !== 'number' || Number.isNaN(value)) return '—';
    const clamped = Math.max(0, Math.min(1, value));
    return `${Math.round(clamped * 100)}%`;
  };

  const formatScore = (value) => {
    if (typeof value !== 'number' || Number.isNaN(value)) return '—';
    return `${Math.round(Math.max(0, Math.min(1, value)) * 100)}/100`;
  };

  useEffect(() => {
    setIsLoaded(true);
    // Animate details after a short delay
    setTimeout(() => setShowDetails(true), 500);
  }, []);

  useEffect(() => {
    if (!imageUri || !analysisResult) {
      navigate('/scanner');
    }
  }, [imageUri, analysisResult, navigate]);

  // Auto-save this result once on first render with data
  useEffect(() => {
    let cancelled = false;
    const doSave = async () => {
      if (!imageUri || !analysisResult) return;
      try {
        await saveScanResult({
          imageUri,
          analysisResult,
          timestamp: new Date().toISOString(),
        });
        if (!cancelled) setSaved(true);
        // Hide saved toast after a moment
        setTimeout(() => { if (!cancelled) setSaved(false); }, 2000);
      } catch (e) {
        // If backend fails, local cache still updated inside util
      }
    };
    doSave();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [imageUri, analysisResult]);

  const getSeverityClass = (severity) => {
    switch (severity) {
      case 'Healthy':
        return 'severity-healthy';
      case 'Mild Infection':
        return 'severity-mild';
      case 'Severe':
        return 'severity-severe';
      case 'Not a Tomato':
        return 'severity-not-tomato';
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
      case 'Not a Tomato':
        return '❌';
      default:
        return '❓';
    }
  };

  const handleSaveResult = async () => {
    try {
      await saveScanResult({
        imageUri,
        analysisResult,
        timestamp: new Date().toISOString(),
      });
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (error) {
      console.error('Error saving result:', error);
    }
  };

  if (!imageUri || !analysisResult) {
    return null;
  }

  const colorRatios = analysisResult.metrics?.colorRatios || {};
  const qualityMetrics = analysisResult.metrics?.quality || {};
  const lightingMetrics = analysisResult.metrics?.lighting || {};

  return (
    <div className="results-container">
      <div className="results-background">
        <div className="results-orb orb-1"></div>
        <div className="results-orb orb-2"></div>
        <div className="results-orb orb-3"></div>
      </div>
      
      <div className="container">
        <div className={`results-header ${isLoaded ? 'loaded' : ''}`}>
          <div className="results-badge">
            <span className="badge-icon">📊</span>
            <span>Analysis Complete</span>
          </div>
          <h1 className="results-title">Tomato Analysis Results</h1>
        </div>
        
        <div className={`results-content ${showDetails ? 'show-details' : ''}`}>
          <div className="result-image-container">
            <div className="image-wrapper">
              <img 
                src={imageUri} 
                alt="Analyzed tomato" 
                className="result-image"
              />
              <div className="image-glow"></div>
            </div>
          </div>

          <div className="result-details">
            <div className={`severity-badge ${getSeverityClass(analysisResult.severity)}`}>
              <span className="severity-icon">{getSeverityIcon(analysisResult.severity)}</span>
              <span className="severity-text">{analysisResult.severity}</span>
            </div>
            {analysisResult.tomatoCategory && (
              <div className="category-chip" style={{ marginTop: 8 }}>
                <strong>Category:</strong> {analysisResult.tomatoCategory}
              </div>
            )}

            {typeof analysisResult.rating === 'number' && (
              <div className="rating-section">
                <div className="rating-header">
                  <span className="rating-label">Tomato Quality Rating</span>
                  <span className="rating-value">{analysisResult.rating}/5</span>
                </div>
                <div className="rating-stars" aria-label={`Rating ${analysisResult.rating} out of 5`}>
                  {Array.from({ length: 5 }).map((_, index) => (
                    <span
                      key={index}
                      className={`rating-star ${index < analysisResult.rating ? 'filled' : ''}`}
                    >
                      ★
                    </span>
                  ))}
                </div>
                {(analysisResult.ratingLabel || analysisResult.ratingExplanation) && (
                  <div className="rating-details">
                    {analysisResult.ratingLabel && (
                      <span className="rating-chip">{analysisResult.ratingLabel}</span>
                    )}
                    {analysisResult.ratingExplanation && (
                      <p className="rating-explanation">{analysisResult.ratingExplanation}</p>
                    )}
                  </div>
                )}
              </div>
            )}

            <div className="confidence-section">
              <div className="confidence-header">
                <span className="confidence-label">AI Confidence Level:</span>
                <span className="confidence-value">{analysisResult.confidence}%</span>
              </div>
              <div className="confidence-meter">
                <div 
                  className="confidence-fill"
                  style={{ width: `${analysisResult.confidence}%` }}
                ></div>
                <div className="confidence-glow"></div>
              </div>
              <div className="confidence-indicator">
                <div className="indicator-dot"></div>
                <span>High Accuracy Analysis</span>
              </div>
              {analysisResult.confidenceSource && (
                <div style={{ marginTop: 8, fontSize: 12 }}>
                  <em>Confidence source: {analysisResult.confidenceSource}</em>
                </div>
              )}
              {analysisResult.detection && analysisResult.detection.method && (
                <div style={{ marginTop: 6, fontSize: 12 }}>
                  <em>Detection method: {analysisResult.detection.method}</em>
                </div>
              )}
            </div>

            <div className="description-section">
              <h3>Analysis Details</h3>
              <p className="description-text">{analysisResult.description}</p>
            </div>

            {analysisResult.tomatoCharacteristics && analysisResult.isTomato && (
              <div className="tomato-characteristics-section">
                <h3>Tomato Characteristics</h3>
                <div className="characteristics-grid">
                  <div className="characteristic-item">
                    <span className="characteristic-label">Color:</span>
                    <span className="characteristic-value">{analysisResult.tomatoCharacteristics.color}</span>
                  </div>
                  <div className="characteristic-item">
                    <span className="characteristic-label">Size:</span>
                    <span className="characteristic-value">{analysisResult.tomatoCharacteristics.size}</span>
                  </div>
                  <div className="characteristic-item">
                    <span className="characteristic-label">Shape:</span>
                    <span className="characteristic-value">{analysisResult.tomatoCharacteristics.shape}</span>
                  </div>
                  <div className="characteristic-item">
                    <span className="characteristic-label">Surface:</span>
                    <span className="characteristic-value">{analysisResult.tomatoCharacteristics.surface}</span>
                  </div>
                  <div className="characteristic-item">
                    <span className="characteristic-label">Ripeness:</span>
                    <span className="characteristic-value">{analysisResult.tomatoCharacteristics.ripeness}</span>
                  </div>
                </div>
              </div>
            )}

            {analysisResult.metrics && (
              <div className="metrics-section">
                <h3>Color & Quality Metrics</h3>
                <div className="metrics-grid">
                  <div className="metric-card">
                    <span className="metric-label">Ripe Coverage</span>
                    <span className="metric-value">{formatPercent(colorRatios.red)}</span>
                  </div>
                  <div className="metric-card">
                    <span className="metric-label">Unripe Coverage</span>
                    <span className="metric-value">{formatPercent((colorRatios.green || 0) + (colorRatios.yellow || 0))}</span>
                  </div>
                  <div className="metric-card">
                    <span className="metric-label">Dark Areas</span>
                    <span className="metric-value">{formatPercent(colorRatios.dark)}</span>
                  </div>
                  <div className="metric-card">
                    <span className="metric-label">Blemish Score</span>
                    <span className="metric-value">{formatScore(qualityMetrics.blemishScore)}</span>
                  </div>
                  <div className="metric-card">
                    <span className="metric-label">Health Score</span>
                    <span className="metric-value">{formatScore(qualityMetrics.healthScore)}</span>
                  </div>
                  <div className="metric-card">
                    <span className="metric-label">Quality Score</span>
                    <span className="metric-value">{formatScore(qualityMetrics.qualityScore)}</span>
                  </div>
                  <div className="metric-card">
                    <span className="metric-label">Avg Brightness</span>
                    <span className="metric-value">{lightingMetrics.avgBrightness ? `${Math.round(lightingMetrics.avgBrightness)}/255` : '—'}</span>
                  </div>
                  <div className="metric-card">
                    <span className="metric-label">Brightness Variance</span>
                    <span className="metric-value">{lightingMetrics.brightnessStd ? `${Math.round(lightingMetrics.brightnessStd)}` : '—'}</span>
                  </div>
                </div>

                {Array.isArray(analysisResult.insights) && analysisResult.insights.length > 0 && (
                  <div className="insights-section">
                    <h4>Scan Insights</h4>
                    <ul className="insights-list">
                      {analysisResult.insights.map((insight, index) => (
                        <li key={index}>
                          <strong>{insight.label}:</strong>{' '}
                          {insight.summary || insight.value}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {analysisResult.recommendations && analysisResult.recommendations.length > 0 && (
              <div className="recommendations-section">
                <h3>Recommendations</h3>
                <div className="recommendations">
                  {analysisResult.recommendations.map((recommendation, index) => (
                    <div key={index} className="recommendation-item">
                      <span className="recommendation-icon">→</span>
                      <span className="recommendation-text">{recommendation}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="actions-section">
              <button 
                className={`btn ${saved ? 'btn-success' : 'btn-secondary'}`}
                onClick={handleSaveResult}
                disabled={saved}
              >
                {saved ? '✅ Saved!' : '💾 Save Result'}
              </button>
              
              <button 
                className="btn btn-primary"
                onClick={() => navigate('/scanner')}
              >
                🔄 Scan Another
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Results;
