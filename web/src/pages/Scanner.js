import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { analyzeTomato } from '../utils/tomatoAnalysis';
import { detectFacesInCanvas, detectFacesInDataUrl, ensureFaceModelLoaded } from '../utils/faceDetector';
import './Scanner.css';

const Scanner = () => {
  const navigate = useNavigate();
  const [selectedOption, setSelectedOption] = useState('camera');
  const [stream, setStream] = useState(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [error, setError] = useState(null);
  const [lastDetection, setLastDetection] = useState(null);
  const [isLoaded, setIsLoaded] = useState(false);
  const [scanProgress, setScanProgress] = useState(0);
  const [videoSize, setVideoSize] = useState({ w: 0, h: 0 });
  const [imageInfo, setImageInfo] = useState({ w: 0, h: 0, previewUrl: null });
  const [liveAnalyze, setLiveAnalyze] = useState(false);
  const [liveResult, setLiveResult] = useState(null);
  const [liveError, setLiveError] = useState(null);
  const liveTimerRef = useRef(null);
  const liveBusyRef = useRef(false);
  const liveBufferRef = useRef({ confidences: [], redRatios: [], severities: [] });
  const videoRef = useRef(null);
  const fileInputRef = useRef(null);
  const [datasetModalOpen, setDatasetModalOpen] = useState(false);
  const [datasetFolder, setDatasetFolder] = useState('/Three%20Classes/');
  // Face detection thresholds
  const FACE_AREA_THRESHOLD = 0.03; // proportion of frame area
  const FACE_PROBABILITY_THRESHOLD = 0.6; // confidence prob required

  useEffect(() => {
    setIsLoaded(true);
  }, [navigate, imageInfo.previewUrl]);

  const startCamera = async () => {
    try {
      setError(null);
      // pre-load face model lazily in background
      ensureFaceModelLoaded().catch(() => {});
      const mediaStream = await navigator.mediaDevices.getUserMedia({
        video: { 
          facingMode: 'environment', // Use back camera on mobile
          width: { ideal: 1280 },
          height: { ideal: 720 }
        }
      });
      
      setStream(mediaStream);
      if (videoRef.current) {
        // Attach metadata handler before setting srcObject to reliably catch dimensions
        videoRef.current.onloadedmetadata = () => {
          try {
            setVideoSize({ w: videoRef.current.videoWidth, h: videoRef.current.videoHeight });
          } catch (e) {}
        };
        videoRef.current.srcObject = mediaStream;
        // Some browsers require an explicit play() call
        try {
          await videoRef.current.play();
        } catch (e) {
          // ignore play errors; video may autoplay depending on permissions
        }
      }
    } catch (err) {
      console.error('Error accessing camera:', err);
      setError('Unable to access camera. Please check permissions or try uploading an image instead.');
    }
  };

  // Quick approximate red ratio sampler for the live canvas to decide if a probable tomato exists
  function computeApproxRedRatioFromCtx(ctx, totalW, totalH) {
    try {
      const cropW = Math.max(1, Math.floor(totalW * 0.6));
      const cropH = Math.max(1, Math.floor(totalH * 0.6));
      const sx = Math.floor((totalW - cropW) / 2);
      const sy = Math.floor((totalH - cropH) / 2);
      const imgData = ctx.getImageData(sx, sy, cropW, cropH).data;
      const step = Math.max(1, Math.floor(Math.sqrt((cropW * cropH) / 400))); // aim ~400 samples
      let total = 0;
      let redDominant = 0;
      for (let y = 0; y < cropH; y += step) {
        for (let x = 0; x < cropW; x += step) {
          const idx = (y * cropW + x) * 4;
          const r = imgData[idx];
          const g = imgData[idx + 1];
          const b = imgData[idx + 2];
          if (r > 95 && r > g * 1.12 && r > b * 1.18) {
            redDominant += 1;
          }
          total += 1;
        }
      }
      const safeTotal = total || 1;
      return redDominant / safeTotal;
    } catch (e) {
      return 0;
    }
  }

  const stopCamera = () => {
    if (stream) {
      stream.getTracks().forEach(track => track.stop());
      setStream(null);
    }
    if (liveTimerRef.current) {
      clearInterval(liveTimerRef.current);
      liveTimerRef.current = null;
    }
    setLiveResult(null);
    // stop live analyze when camera stops
    setLiveAnalyze(false);
  };

  const capturePhoto = async () => {
    if (!videoRef.current) return;

    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    
    canvas.width = videoRef.current.videoWidth;
    canvas.height = videoRef.current.videoHeight;
    
    context.drawImage(videoRef.current, 0, 0);
    
    const imageDataUrl = canvas.toDataURL('image/jpeg', 0.8);
    await analyzeImage(imageDataUrl, { source: 'camera', size: { w: canvas.width, h: canvas.height }, strict: false });
  };

  const handleFileUpload = (event) => {
    const file = event.target.files[0];
    if (file) {
      if (!file.type.startsWith('image/')) {
        setError('Please upload a valid image file.');
        return;
      }
      const inputEl = event.target;
      const reader = new FileReader();
      reader.onload = (e) => {
        const img = new Image();
        img.onload = async () => {
          setImageInfo({ w: img.naturalWidth, h: img.naturalHeight, previewUrl: e.target.result });
          setSelectedOption('upload');
          // For file uploads, prefer strict pixel-based detection (do not treat filename as trusted),
          // but if the filename suggests it is from the curated dataset (ripe/unripe/reject/healthy), allow trusting it.
          // Do not treat uploaded files as trusted dataset even if filename suggests so; only dataset gallery actions are trusted
          const meta = {
            source: 'upload', filename: file.name, size: { w: img.naturalWidth, h: img.naturalHeight }, strict: true, trusted: false
          };
          // We do not auto-trust uploads based on filename; dataset selections via the gallery iframe will set meta.trusted
          // If not trusted, check for a human face in the upload; if a face is detected, reject the upload
          if (!meta.trusted) {
            try {
              const preds = await detectFacesInDataUrl(e.target.result, { threshold: 0.60 });
              if (preds && preds.length) {
                // compute max area normalized to image size
                let maxArea = 0;
                try {
                  const imgCanvas = document.createElement('canvas');
                  const imgEl = new Image();
                  imgEl.src = e.target.result;
                  await new Promise((r) => { imgEl.onload = r; });
                  imgCanvas.width = imgEl.naturalWidth || imgEl.width;
                  imgCanvas.height = imgEl.naturalHeight || imgEl.height;
                  const w = imgCanvas.width, h = imgCanvas.height;
                  for (const p of preds) {
                    const tl = Array.isArray(p.topLeft) ? p.topLeft : (p.topLeft && p.topLeft[0]) ? p.topLeft : null;
                    const br = Array.isArray(p.bottomRight) ? p.bottomRight : (p.bottomRight && p.bottomRight[0]) ? p.bottomRight : null;
                    if (tl && br) {
                      const pw = Math.abs(br[0] - tl[0]);
                      const ph = Math.abs(br[1] - tl[1]);
                      if (pw > 0 && ph > 0) {
                        maxArea = Math.max(maxArea, (pw * ph) / (w * h));
                      }
                    }
                  }
                } catch (errFace) {
                  // fallback ignoring detailed area analysis
                }
                // Reject face only if it covers a reasonably large portion of the image
                if (maxArea > FACE_AREA_THRESHOLD) {
                  setError('❌ ERROR: This appears to contain a human face; please upload a clear tomato image, not people.');
                  return;
                }
              }
            } catch (e) {
              // If face detection fails, fall back to pixel analysis as before
              console.warn('Face check failed during upload:', e);
            }
          }
          // Use analyzeImage with skipNavigation so we can inspect the result and apply a relaxed fallback if needed
          const strictResult = await analyzeImage(e.target.result, meta, true);
          if (strictResult && strictResult.isTomato) {
            // Display results via navigation now that we know it's a tomato
            await analyzeImage(e.target.result, meta, false);
            return;
          }
          // If strict analysis failed but redRatio is near the relaxed threshold, attempt relaxed mode only for this upload
          try {
            const redRatio = (strictResult && strictResult.detection && (strictResult.detection.redRatio || (strictResult.detection.pixelStats && strictResult.detection.pixelStats.redRatio))) || 0;
            if (redRatio >= 0.08) { // a small margin around the relaxed threshold of 0.10
              const relaxedMeta = { ...meta, strict: false };
              const relaxedResult = await analyzeImage(e.target.result, relaxedMeta, true);
              if (relaxedResult && relaxedResult.isTomato) {
                // Annotate and navigate with relaxed detection info
                relaxedResult.confidenceSource = 'relaxed-fallback';
                await analyzeImage(e.target.result, relaxedMeta, false);
                return;
              }
            }
          } catch (e) {
            // ignore fallback failures
          }
          // No tomato detected after fallbacks: show the original error
          if (strictResult) {
            const reason = (strictResult.detection && strictResult.detection.notTomatoReason) || strictResult.notTomatoReason || 'Image not recognized as a tomato.';
            setError(`❌ ERROR: ${reason}`);
          }
        };
        img.src = e.target.result;
      };
      reader.readAsDataURL(file);
      // reset input so the same file can be selected again if needed
      inputEl.value = '';
    }
  };

  const analyzeImage = useCallback(async (imageDataUrl, meta = {}, skipNavigation = false) => {
    setIsAnalyzing(true);
    setError(null);
    setScanProgress(0);

    try {
      // Simulate analysis progress
      const progressInterval = setInterval(() => {
        setScanProgress(prev => {
          if (prev >= 90) {
            clearInterval(progressInterval);
            return 90;
          }
          return prev + Math.random() * 15;
        });
      }, 200);

      // Simulate analysis delay
      await new Promise(resolve => setTimeout(resolve, 2000));
      
      setScanProgress(100);
      
      const analysisResult = await analyzeTomato(imageDataUrl, meta);
      // stop progress interval if still running
      try { clearInterval(progressInterval); } catch(e) {}
      // Basic verification: ensure tomato-only constraint
      if (!analysisResult.isTomato) {
        setLastDetection(analysisResult.detection || null);
        // Append a friendly reason if available
        const detectionObj = (analysisResult && analysisResult.detection) || null;
        const notTomatoReason = (detectionObj && detectionObj.notTomatoReason) || (analysisResult && analysisResult.notTomatoReason) || null;
        setError(`❌ ERROR: This image does not contain a tomato. ${notTomatoReason ? `Reason: ${notTomatoReason}. ` : ''}Please scan ONLY tomato images. Non-tomato images, human faces, or other objects cannot be analyzed.`);
        // expose simple testing hooks
        try { window.__LAST_DETECTION_CONFIDENCE = analysisResult.confidence || null } catch(e){}
          try {
            const det = (analysisResult && analysisResult.detection) || null;
            window.__LAST_DETECTION_RED_RATIO = det ? (det.redRatio || (det.pixelStats && det.pixelStats.redRatio) || null) : null;
          } catch(e){}
          try {
            const det2 = (analysisResult && analysisResult.detection) || null;
            window.__LAST_DETECTION_SKIN_RATIO = det2 ? (det2.skinRatio || (det2.pixelStats && det2.pixelStats.skinRatio) || null) : null;
          } catch(e){}
        return analysisResult;
      }
      setLastDetection(null);
      try { window.__LAST_DETECTION_CONFIDENCE = analysisResult.confidence || null } catch(e){}
      try { window.__LAST_DETECTION_RED_RATIO = (analysisResult.detection && analysisResult.detection.redRatio) || (analysisResult.detection && analysisResult.detection.pixelStats && analysisResult.detection.pixelStats.redRatio) || null; } catch(e){}
      try { window.__LAST_DETECTION_SKIN_RATIO = (analysisResult.detection && analysisResult.detection.skinRatio) || (analysisResult.detection && analysisResult.detection.pixelStats && analysisResult.detection.pixelStats.skinRatio) || null; } catch(e){}
      
      // Navigate to results page instead of displaying on same page
      if (!skipNavigation) {
        navigate('/results', {
          state: {
            imageUri: imageInfo.previewUrl || imageDataUrl,
            analysisResult: analysisResult
          }
        });
      }
      return analysisResult;
    } catch (err) {
      console.error('Error analyzing image:', err);
      setError('Failed to analyze image. Please try again.');
    } finally {
      setIsAnalyzing(false);
      setScanProgress(0);
    }
  }, [imageInfo.previewUrl, navigate]);

    // Listen for image selection messages from the dataset gallery iframe
    useEffect(() => {
      const handler = (ev) => {
        try {
          // Only accept same-origin messages for security
          if (ev.origin !== window.location.origin) return;
          const data = ev.data || {};
          if (data && data.type === 'dataset-select' && data.url) {
            // close modal and analyze selected image
            setDatasetModalOpen(false);
            // Dataset images are curated; use relaxed mode and mark as trusted so they show analysis output
            const urlParts = (data.url || '').split('/');
            const filename = urlParts.length ? urlParts[urlParts.length - 1].split('?')[0].split('#')[0] : undefined;
            analyzeImage(data.url, { source: 'dataset', strict: false, trusted: true, filename }).catch(() => {});
          }
        } catch (e) {
          // ignore
        }
      };
      window.addEventListener('message', handler);
      // Expose helper for integration testing: allow the script to analyze a data URL directly as if it were a camera frame
      try {
        window.__analyzeDataUrlAsCamera = async (dataUrl) => {
          return await analyzeTomato(dataUrl, { source: 'camera', strict: false });
        };
        // Helper for testing: allow analyzing an arbitrary dataUrl as if it were a trusted dataset selection
        window.__analyzeDataUrlAsDataset = async (dataUrl, filename = 'ripe.jpg') => {
          return await analyzeTomato(dataUrl, { source: 'dataset', strict: false, trusted: true, filename });
        };
      } catch (e) {}
      return () => window.removeEventListener('message', handler);
    }, [analyzeImage]);

  // Live analyze loop
  useEffect(() => {
    if (!liveAnalyze || !videoRef.current) {
      // clear buffer when stopping live analysis
      try { liveBufferRef.current = { confidences: [], redRatios: [], severities: [] }; } catch(e){}
      if (liveTimerRef.current) {
        clearInterval(liveTimerRef.current);
        liveTimerRef.current = null;
      }
      return;
    }

    const tick = async () => {
      if (liveBusyRef.current) return; // avoid overlapping ticks
      liveBusyRef.current = true;
      try {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        canvas.width = videoRef.current.videoWidth;
        canvas.height = videoRef.current.videoHeight;
        if (!canvas.width || !canvas.height) return;
        ctx.drawImage(videoRef.current, 0, 0);
        // Run fast face detection early: if a face is detected on the live camera frame, reject the frame
        try {
          const approxRed = computeApproxRedRatioFromCtx(ctx, canvas.width, canvas.height);
          const detectedFaces = await detectFacesInCanvas(canvas, { threshold: 0.65 });
          if (detectedFaces && detectedFaces.length) {
            // compute bounding box area for each detection to ensure the face occupies significant frame area
            const areas = detectedFaces.map(p => {
              try {
                  const tl = Array.isArray(p.topLeft) ? p.topLeft : ((p.topLeft && p.topLeft[0]) ? p.topLeft : null);
                  const br = Array.isArray(p.bottomRight) ? p.bottomRight : ((p.bottomRight && p.bottomRight[0]) ? p.bottomRight : null);
                if (tl && br) {
                  const w = (br[0] - tl[0]);
                  const h = (br[1] - tl[1]);
                  if (w > 0 && h > 0) return (w * h) / (canvas.width * canvas.height);
                }
              } catch (e) {}
              return 0;
            });
            const maxArea = areas.length ? Math.max(...areas) : 0;
            const maxProb = detectedFaces.reduce((acc, p) => Math.max(acc, (p.probability && p.probability.length ? p.probability[0] : (p.probability || 0))), 0);
            // Only reject if a face occupies a substantial portion of the frame, confidence is high, and there is insufficient red signal
            if (maxArea > FACE_AREA_THRESHOLD && maxProb >= FACE_PROBABILITY_THRESHOLD && approxRed < 0.12) {
              setLiveError('Detected: Human face — please show a tomato only.');
              liveBusyRef.current = false;
              return;
            }
          }
        } catch (e) {
          // face detection failed or not available; fallback to pixel analysis
          // console.warn('Face detection failed or unavailable:', e);
        }
        const frame = canvas.toDataURL('image/jpeg', 0.6);
        const result = await analyzeTomato(frame, { source: 'camera', strict: false });
        // Use a small rolling buffer to smooth confidence displayed in live mode
        try {
          const buf = liveBufferRef.current;
          buf.confidences.push(result?.confidence ?? 0);
          if (buf.confidences.length > 3) buf.confidences.shift();
          const detectionRedRatio = (result && result.detection && result.detection.redRatio) || (result && result.detection && result.detection.pixelStats && result.detection.pixelStats.redRatio) || 0;
          buf.redRatios.push(detectionRedRatio);
          if (buf.redRatios.length > 3) buf.redRatios.shift();
          buf.severities.push(result?.severity || 'Not a Tomato');
          if (buf.severities.length > 3) buf.severities.shift();

          const avgConfidence = buf.confidences.length ? Math.round(buf.confidences.reduce((a,b)=>a+b,0) / buf.confidences.length) : (result?.confidence ?? 0);
          const avgRedRatio = buf.redRatios.length ? (buf.redRatios.reduce((a,b)=>a+b,0) / buf.redRatios.length) : 0;
          // If the majority of recent frames agree on severity, use it; otherwise show detecting
          const severityCounts = buf.severities.reduce((acc, s)=>{ acc[s] = (acc[s]||0)+1; return acc; },{});
          let majoritySeverity = result?.severity || 'Detecting';
          if (Object.keys(severityCounts).length) {
            majoritySeverity = Object.keys(severityCounts).sort((a,b)=>severityCounts[b]-severityCounts[a])[0];
          }

          const notTomatoReason = (result && ((result.notTomatoReason) || (result.detection && (result.detection.notTomatoReason || null)))) || null;
          const notTomatoCategory = (result && ((result.notTomatoCategory) || (result.detection && (result.detection.notTomatoCategory || null)))) || null;
          if (notTomatoReason) {
            // Use a user-friendly label for certain categories
            let label = notTomatoReason;
            if (notTomatoCategory === 'human') {
              label = 'Detected object: Human face / skin region';
            } else if (notTomatoCategory === 'lowRed') {
              label = 'Detected: Non-tomato object (insufficient ripe color)';
            } else if (notTomatoCategory === 'dark') {
              label = 'Detected: Image too dark to analyze reliably';
            }
            setLiveError(label);
          } else {
            setLiveError(null);
          }
          if (result && result.isTomato) {
            setLiveResult({ 
              severity: majoritySeverity, 
              confidence: avgConfidence, 
              rating: result.rating,
              description: result.description,
              avgRedRatio,
              detectionMethod: result?.detection?.method || null,
              confidenceSource: result?.confidenceSource || null
            });
          } else {
            setLiveResult({ severity: 'Not a Tomato', confidence: 95, rating: 0, avgRedRatio, detectionMethod: result?.detection?.method || null, confidenceSource: result?.confidenceSource || null });
            // show an error banner for live if not a tomato
            if (notTomatoReason) setLiveError(notTomatoReason);
          }
        } catch(e) {
          setLiveResult({ severity: result?.severity || 'Not a Tomato', confidence: result?.confidence || 0, rating: result?.rating || 0 });
        }
      } catch (e) {
        // ignore transient errors
      } finally {
        liveBusyRef.current = false;
      }
    };

    // clear buffer when starting live analysis
    try { liveBufferRef.current = { confidences: [], redRatios: [], severities: [] }; } catch(e){}
    // start immediately then at interval
    tick();
    liveTimerRef.current = setInterval(tick, 1200);
    return () => {
      if (liveTimerRef.current) {
        clearInterval(liveTimerRef.current);
        liveTimerRef.current = null;
      }
    };
  }, [liveAnalyze, stream]);

  const handleOptionChange = (option) => {
    setSelectedOption(option);
    setError(null);
    setImageInfo({ w: 0, h: 0, previewUrl: null });

    if (option === 'camera') {
      startCamera();
    } else {
      stopCamera();
      if (option === 'upload') {
        // Directly trigger file input click to open file manager
        fileInputRef.current?.click();
      }
    }
  };

  return (
    <div className="scanner-container">
      <div className="scanner-background">
        <div className="scanner-orb orb-1"></div>
        <div className="scanner-orb orb-2"></div>
        <div className="scanner-orb orb-3"></div>
      </div>
      
      <div className="container">
        <div className={`scanner-header ${isLoaded ? 'loaded' : ''}`}>
          <div className="scanner-badge">
            <span className="badge-icon">🔬</span>
            <span>Advanced AI Scanner</span>
          </div>
          
          <h1 className="scanner-title">
            <span className="title-icon">🍅</span>
            <span>Tomato Health Scanner</span>
          </h1>
          
          <p className="scanner-description">
            Scan a tomato to analyze its health, characteristics, and get detailed insights.
            <br />
            <span className="tomato-only-note">🍅 This scanner is designed specifically for tomatoes only</span>
          </p>
        </div>

        <div className="scanner-options">
          <div 
            className={`scanner-option ${selectedOption === 'camera' ? 'active' : ''}`}
            onClick={() => handleOptionChange('camera')}
          >
            <div className="option-icon">📷</div>
            <h3>Use Camera</h3>
            <p>Take a photo of a tomato with your device's camera</p>
            <div className="option-note">🍅 Only tomatoes will be analyzed</div>
          </div>

          <div 
            className={`scanner-option ${selectedOption === 'upload' ? 'active' : ''}`}
            onClick={() => handleOptionChange('upload')}
          >
            <div className="option-icon">📁</div>
            <h3>Upload Image</h3>
            <p>Select a tomato image from your device</p>
            <div className="option-note">🍅 Only tomatoes will be analyzed</div>
          </div>
        </div>

        <div style={{ textAlign: 'center', marginTop: '16px' }}>
          <button 
            className="btn btn-secondary"
            onClick={() => setDatasetModalOpen(true)}
          >
            📊 Browse Dataset
          </button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleFileUpload}
          className="file-input"
          style={{ display: 'none' }}
        />

        {/* Dataset browser modal (iframe) */}
        {datasetModalOpen && (
          <div className="dataset-modal" role="dialog" aria-modal="true">
            <div className="dataset-modal-backdrop" onClick={() => setDatasetModalOpen(false)} />
            <div className="dataset-modal-content">
              <div className="dataset-modal-header">
                <h3>Browse bundled dataset</h3>
                <div>
                  <button className="btn" onClick={() => window.open('/Three%20Classes/gallery.html', '_blank')}>Open Gallery</button>
                  <button className="btn" style={{ marginLeft: 8 }} onClick={() => window.open('/Three%20Classes/', '_blank')}>Open Folder</button>
                  <button className="btn" style={{ marginLeft: 8 }} onClick={() => { fileInputRef.current?.click(); setDatasetModalOpen(false); }}>Upload from device</button>
                  <button className="btn" style={{ marginLeft: 8 }} onClick={() => setDatasetModalOpen(false)}>Close</button>
                </div>
              </div>

              <div style={{ fontSize: 13, color: '#444', marginBottom: 8 }}>
                Select a category to jump to that class folder:
              </div>

              <div className="dataset-category-buttons" style={{ marginBottom: 8 }}>
                {[
                  { key: 'Ripe', label: 'Ripe' },
                  { key: 'Unripe', label: 'Unripe' },
                  { key: 'Reject', label: 'Reject' }
                ].map(cat => (
                  <button
                    key={cat.key}
                    className={`dataset-cat-btn ${datasetFolder.includes(cat.key) ? 'active' : ''}`}
                    onClick={() => setDatasetFolder(`/Three%20Classes/${cat.key}/`)}
                    style={{ marginRight: 8 }}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              <div style={{ fontSize: 13, color: '#444', marginBottom: 8 }}>
                You can browse images below. To analyze an image: open it in a new tab and drag it into the app or save and upload it.
              </div>

              <iframe
                title="Dataset Browser"
                src={datasetFolder}
                style={{ width: '100%', height: 420, border: '1px solid #ddd', borderRadius: 6 }}
              />
            </div>
          </div>
        )}
        {liveError && selectedOption === 'camera' && (
          <div className="error">
            ❌ ERROR (Live): This frame does not contain a tomato. {liveError}
          </div>
        )}

        {error && (
          <div className="error">
              {error}
              {lastDetection && (
                <div style={{ marginTop: 8, fontSize: 12, color: '#f8d7da' }}>
                  <strong>Diagnostic:</strong>{' '}
                  {lastDetection.method === 'pixels' && (`redRatio=${(lastDetection.redRatio||0).toFixed(3)}`)}
                  {lastDetection.method === 'heuristic' && (`tomatoScore=${(lastDetection.tomatoScore||0).toFixed(3)}`)}
                  {lastDetection.method === 'url-heuristic' && ' (url heuristic)'}
                </div>
              )}
          </div>
        )}

        {selectedOption === 'camera' && stream && (
          <div className="camera-container">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              className="camera-video"
            />
            <div className="camera-overlay">
              <div className="scan-frame"></div>
              <div className="scan-instruction">Position a tomato in the frame</div>
              <div className="size-badge">{videoSize.w}×{videoSize.h}</div>
              {liveResult && (
                <div className="live-result">
                  <div><strong>{liveResult.severity}</strong></div>
                  <div>Confidence: {liveResult.confidence}%</div>
                  {typeof liveResult.rating === 'number' && (
                    <div>Rating: {liveResult.rating}/5 ⭐</div>
                  )}
                  {liveResult.description && (
                    <div style={{ fontSize: 11, marginTop: 4, color: '#fff' }}>{liveResult.description}</div>
                  )}
                  {typeof liveResult.avgRedRatio === 'number' && (
                    <div style={{ fontSize: 11, marginTop: 4, color: '#fff' }}>Ripe coverage approx: {Math.round(liveResult.avgRedRatio * 100)}%</div>
                  )}
                  {liveResult.confidenceSource && (
                    <div style={{ fontSize: 11, marginTop: 3, color: '#fff' }}><em>Confidence source: {liveResult.confidenceSource}</em></div>
                  )}
                  {liveResult.detectionMethod && (
                    <div style={{ fontSize: 11, marginTop: 3, color: '#fff' }}><em>Method: {liveResult.detectionMethod}</em></div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {selectedOption === 'camera' && stream && (
          <div className="camera-controls">
            <button 
              className="btn btn-primary"
              onClick={capturePhoto}
              disabled={isAnalyzing}
            >
              {isAnalyzing ? '⏳ Analyzing...' : '📸 Capture & Analyze'}
            </button>
            <button 
              className="btn btn-primary"
              style={{ marginLeft: 12 }}
              onClick={() => setLiveAnalyze(v => !v)}
              disabled={isAnalyzing}
            >
              {liveAnalyze ? '🛑 Stop Live' : '🔴 Live Analyze'}
            </button>
          </div>
        )}

        {isAnalyzing && (
          <div className="analyzing-overlay">
            <div className="analyzing-container">
              <div className="analyzing-header">
                <div className="analyzing-icon">🍅</div>
                <h3>AI Analysis in Progress</h3>
                <p>Processing your tomato image with advanced algorithms</p>
              </div>
              
              <div className="progress-section">
                <div className="progress-bar">
                  <div 
                    className="progress-fill"
                    style={{ width: `${scanProgress}%` }}
                  ></div>
                </div>
                <div className="progress-text">{Math.round(scanProgress)}% Complete</div>
              </div>
              
              <div className="analysis-steps">
                <div className="step-item">
                  <div className="step-icon">🔍</div>
                  <span>Image Processing</span>
                </div>
                <div className="step-item">
                  <div className="step-icon">🤖</div>
                  <span>AI Analysis</span>
                </div>
                <div className="step-item">
                  <div className="step-icon">📊</div>
                  <span>Generating Report</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {imageInfo.previewUrl && selectedOption === 'upload' && (
          <div className="camera-container" style={{ marginTop: 16 }}>
            <img src={imageInfo.previewUrl} alt="preview" className="camera-video" />
            <div className="camera-overlay">
              <div className="size-badge">{imageInfo.w}×{imageInfo.h}</div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default Scanner;
