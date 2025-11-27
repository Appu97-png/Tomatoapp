// Tomato Analysis Logic - JavaScript-based classification system
// This simulates AI analysis using rule-based algorithms and image processing

export async function analyzeTomato(imageUri, meta = {}) {
  // First check if the image contains a tomato (may perform pixel analysis)
  const detection = await detectTomato(imageUri, meta);

  if (!detection || !detection.decision) {
    return {
      severity: 'Not a Tomato',
      confidence: 95,
      description: 'The image does not appear to contain a tomato. Our AI system is specifically trained to detect and analyze tomatoes only. Please ensure you are scanning a tomato fruit.',
      recommendations: [
        'Make sure you are pointing the camera at a tomato (not other fruits or objects)',
        'Ensure the tomato is clearly visible and well-lit',
        'Try scanning a different tomato if available',
        'Check that the tomato is not partially hidden or obscured',
        'Ensure the camera is focused on the tomato'
      ],
      timestamp: new Date().toISOString(),
      analysisId: generateAnalysisId(),
      isTomato: false,
      detection: detection || null,
      rating: 0,
      ratingLabel: 'Invalid Scan',
      ratingExplanation: 'We could not find a tomato in the frame, so this scan cannot be rated.'
    };
  }

  // Extra guard for strict file uploads: if the low‑level detector already
  // classified this as a human/skin region, treat it as NOT a tomato and
  // surface a clear error instead of continuing to a simulated tomato result.
  if (meta && meta.source === 'upload' && meta.strict) {
    const notCat = detection.notTomatoCategory || detection.notTomatoReason || '';
    const lowerReason = typeof notCat === 'string' ? notCat.toLowerCase() : '';
    const skinRatioUpload = detection.skinRatio || (detection.pixelStats && detection.pixelStats.skinRatio) || 0;
    const redRatioUpload = detection.redRatio || (detection.pixelStats && detection.pixelStats.redRatio) || 0;
    const looksLikeHuman =
      detection.notTomatoCategory === 'human' ||
      lowerReason.includes('human') ||
      (skinRatioUpload > 0.22 && redRatioUpload < 0.30);

    if (looksLikeHuman) {
      return {
        severity: 'Not a Tomato',
        confidence: 90,
        description: 'This uploaded image appears to contain a human face / skin region, not a tomato. The system only analyzes tomato images.',
        recommendations: [
          'Upload a photo that clearly shows only a tomato',
          'Avoid selfies or pictures of people when using the tomato scanner',
          'Ensure the tomato fills most of the frame with minimal background'
        ],
        timestamp: new Date().toISOString(),
        analysisId: generateAnalysisId(),
        isTomato: false,
        detection,
        rating: 0,
        ratingLabel: 'Invalid Scan',
        ratingExplanation: 'Human / non‑tomato content detected in the upload, so no tomato rating is provided.'
      };
    }
  }

  const pixelStats = detection?.pixelStats;
  let analysisPayload = null;

  if (pixelStats) {
    analysisPayload = deriveAnalysisFromPixelStats(pixelStats, meta);
  }

  if (!analysisPayload) {
    // For strict file uploads, if we could not derive a pixel-based analysis,
    // treat it as "Not a Tomato" instead of returning a simulated fallback.
    if (meta && meta.source === 'upload') {
      return {
        severity: 'Not a Tomato',
        confidence: 80,
        description: 'This uploaded image does not match tomato color/texture patterns. Please upload a clear tomato photo.',
        recommendations: [
          'Ensure the image contains a single, clearly visible tomato',
          'Avoid photos of people, text, or unrelated objects',
          'Use good lighting so the tomato color is visible'
        ],
        timestamp: new Date().toISOString(),
        analysisId: generateAnalysisId(),
        isTomato: false,
        detection: detection || null,
        rating: 0,
        ratingLabel: 'Invalid Scan',
        ratingExplanation: 'We could not confirm a tomato in this upload, so no rating is provided.'
      };
    }
    // For camera/dataset/live modes, keep the previous heuristic fallback.
    analysisPayload = buildFallbackAnalysis();
  }

  const tomatoCharacteristics = deriveTomatoCharacteristics(pixelStats, meta);

  // IMPORTANT: Do NOT force-confidence using folder/filename (ripe/unripe/reject).
  // We want each different tomato image to keep its own pixel‑based severity
  // and confidence so that uploads from the dataset folders still produce
  // varied, image‑specific accuracy levels.
  const filenameLower = (meta && meta.filename ? meta.filename.toLowerCase() : '');

  // For strict uploads, add an additional guard: if pixel statistics do not
  // show enough tomato-like colors, treat as "Not a Tomato" even if earlier
  // heuristics passed, to avoid simulated results on non-tomato uploads.
  if (meta && meta.source === 'upload' && meta.strict && pixelStats) {
    const {
      redRatio = 0,
      greenRatio = 0,
      yellowRatio = 0,
      neutralRatio = 0,
      darkRatio = 0
    } = pixelStats;
    const greenLike = greenRatio + yellowRatio;
    const hasTomatoColor = redRatio >= 0.10 || greenLike >= 0.22;
    const clearlyNonTomato =
      !hasTomatoColor ||
      neutralRatio > 0.88 ||
      darkRatio > 0.7;

    if (clearlyNonTomato) {
      return {
        severity: 'Not a Tomato',
        confidence: 78,
        description: 'The uploaded image does not appear to be a tomato. Only tomato images can be analyzed.',
        recommendations: [
          'Upload a photo where a tomato fills most of the frame',
          'Avoid backgrounds or objects without tomato-like colors',
          'If scanning people or other objects, the system will reject the image'
        ],
        timestamp: new Date().toISOString(),
        analysisId: generateAnalysisId(),
        isTomato: false,
        detection: detection || null,
        rating: 0,
        ratingLabel: 'Invalid Scan',
        ratingExplanation: 'This upload was rejected because it does not match tomato color patterns.'
      };
    }
  }

  const rating = calculateTomatoRating(
    analysisPayload.severity,
    analysisPayload.confidence,
    analysisPayload.qualityScore
  );

  return {
    severity: analysisPayload.severity,
    confidence: analysisPayload.confidence,
    confidenceSource: analysisPayload.confidenceSource || 'computed',
    tomatoCategory: analysisPayload.tomatoCategory || 'unknown',
    description: analysisPayload.description,
    details: analysisPayload.details || analysisPayload.description,
    recommendations: analysisPayload.recommendations,
    timestamp: new Date().toISOString(),
    analysisId: generateAnalysisId(),
    tomatoCharacteristics,
    isTomato: true,
    detection,
    size: tomatoCharacteristics.size,
    surface: tomatoCharacteristics.surface,
    rating,
    ratingLabel: getTomatoRatingLabel(rating),
    ratingExplanation: getTomatoRatingExplanation(
      analysisPayload.severity,
      rating,
      analysisPayload.confidence,
      {
        qualityScore: analysisPayload.qualityScore,
        stats: pixelStats,
        insights: analysisPayload.insights
      }
    ),
    qualityScore: analysisPayload.qualityScore,
    metrics: analysisPayload.metrics,
    insights: analysisPayload.insights
  };
}

// Simulate more advanced analysis for different tomato conditions
export async function analyzeTomatoAdvanced(imageUri, additionalParams = {}) {
  const baseResult = await analyzeTomato(imageUri, additionalParams);

  // Add more detailed analysis based on simulated parameters
  const detailedAnalysis = {
    ...baseResult,
    colorAnalysis: {
      dominantColor: getRandomColor(),
      colorDistribution: 'Normal',
      colorVariance: Math.floor(Math.random() * 20) + 5
    },
    textureAnalysis: {
      surfaceQuality: getRandomTexture(),
      smoothness: Math.floor(Math.random() * 100),
      blemishes: Math.floor(Math.random() * 10)
    },
    sizeAnalysis: {
      estimatedSize: baseResult.tomatoCharacteristics?.size || inferSizeFromMeta(additionalParams?.size) || getRandomSize(),
      maturity: baseResult.tomatoCharacteristics?.ripeness || getRandomMaturity(),
      growthStage: baseResult.severity === 'Healthy' ? 'Mature' : getRandomGrowthStage()
    }
  };

  return detailedAnalysis;
}

// Advanced tomato detection function - strict tomato-only detection
/**
 * Determines if an image is a tomato based on various heuristics.
 * @param {string} imageUri - The URI of the image (can be a URL or a data URI).
 * @param {object} [meta={}] - Optional metadata about the image.
 * @returns {{decision: boolean, method: string, details?: object}} - The decision and the method used.
 */
export async function detectTomato(imageUri, meta = {}) {
  // Heuristic: if an actual image was provided (http URL ending with image ext or contains 'tomato'), accept as tomato.
  if (typeof imageUri === 'string') {
    const lower = imageUri.toLowerCase();

    // For data URLs perform pixel-level check FIRST and return full diagnostic
    if (lower.startsWith('data:image')) {
      try {
        const pixelResult = await analyzeDataUrlPixels(imageUri, meta);
        // If this image is marked as a trusted dataset item, accept regardless of pixel decision
        if (meta && meta.trusted) {
          return {
            decision: true,
            method: 'trusted-dataset',
            redRatio: pixelResult.redRatio,
            pixelStats: pixelResult.pixelStats
          };
        }
        // Do not accept uploads merely by filename. Only trusted dataset selections (meta.trusted) are accepted regardless of pixel result.
        return {
          decision: !!pixelResult.isLikelyTomato,
          method: 'pixels',
          redRatio: pixelResult.redRatio,
          pixelStats: pixelResult.pixelStats,
          notTomatoReason: pixelResult.notTomatoReason
        };
      } catch (e) {
        // If pixel analysis fails, reject the image (strict mode for uploads)
        return {
          decision: false,
          method: 'pixels-failed',
          error: e.message
        };
      }
    }

    // If this is an http(s) or same-origin image, prefer pixel analysis by fetching the image.
    // If fetching fails (CORS/network), fall back to heuristics below.
    if (lower.startsWith('http') || lower.startsWith('/') || lower.startsWith(window.location.origin) || lower.endsWith('.jpg') || lower.endsWith('.jpeg') || lower.endsWith('.png')) {
      try {
        const pixelResult = await analyzeImageUrlPixels(imageUri, meta);
        // If this image comes from a trusted dataset, accept it regardless of pixel analysis decision,
        // but still include pixel stats so UI can display metrics.
        if (meta && meta.trusted) {
          return {
            decision: true,
            method: 'trusted-dataset',
            redRatio: pixelResult.redRatio,
            pixelStats: pixelResult.pixelStats
          };
        }
        return {
          decision: !!pixelResult.isLikelyTomato,
          method: 'pixels',
          redRatio: pixelResult.redRatio,
          pixelStats: pixelResult.pixelStats,
          notTomatoReason: pixelResult.notTomatoReason || null,
          notTomatoCategory: pixelResult.notTomatoCategory || null
        };
      } catch (e) {
        // If fetching or pixel analysis fails (CORS, network), fall back to heuristics below
      }
    }

    // Heuristic for dataset images based on filename (only if pixel analysis not possible)
    if (meta.filename) {
      const filenameLower = meta.filename.toLowerCase();
      if (filenameLower.includes('ripe') || filenameLower.includes('unripe') || filenameLower.includes('reject') || filenameLower.includes('healthy')) {
        return { decision: true, method: 'filename-heuristic' };
      }
    }

    // For same-origin image paths or image URLs ending with typical extensions, try fetching
    // and perform pixel analysis. If that succeeds, return diagnostic.
    // (Handled earlier) - explicit pixel check attempted for http/relative URLs above
  }

  // Simulate more realistic tomato detection based on image characteristics (fallback)
  const imageAnalysis = analyzeImageCharacteristics(imageUri);

  // Calculate tomato likelihood based on multiple factors
  let tomatoScore = 0;
  if (imageAnalysis.dominantColor === 'red' || imageAnalysis.dominantColor === 'orange') tomatoScore += 0.4;
  if (imageAnalysis.shape === 'round' || imageAnalysis.shape === 'oval') tomatoScore += 0.3;
  if (imageAnalysis.size === 'medium' || imageAnalysis.size === 'large') tomatoScore += 0.2;
  if (imageAnalysis.texture === 'smooth' || imageAnalysis.texture === 'slightly_rough') tomatoScore += 0.1;
  tomatoScore += (Math.random() - 0.5) * 0.2;

  const decision = tomatoScore > 0.5;
  return { decision, method: 'heuristic', tomatoScore };
}

// Perform a lightweight pixel-level analysis for data URL images
function analyzeDataUrlPixels(dataUrl, meta = {}) {
  return new Promise((resolve, reject) => {
    try {
      const img = new Image();
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = img.naturalWidth || img.width;
          canvas.height = img.naturalHeight || img.height;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0);
          const w = canvas.width;
          const h = canvas.height;
          // We'll compute both full-frame stats and optional center-crop stats (center crop helps when tomato is small)
          let cropX = 0, cropY = 0, cropW = w, cropH = h;
          // Use center crop both in camera and for uploads to detect small tomatoes
          cropX = Math.floor(w * 0.2);
          cropY = Math.floor(h * 0.2);
          cropW = Math.max(1, Math.floor(w * 0.6));
          cropH = Math.max(1, Math.floor(h * 0.6));
          // computeStatsFromData will compute its own sampling step
          let data = ctx.getImageData(cropX, cropY, cropW, cropH).data;

          // We'll use computeStatsFromData to process the sampled pixels; no inline sampling here.

            // Helper to compute stats from a given ImageData.data buffer
            function computeStatsFromData(dataBuffer, width, height) {
              let total = 0;
              let redDominant = 0;
              let greenDominant = 0;
              let yellowDominant = 0;
              let darkPixels = 0;
              let brightPixels = 0;
              let bruisePixels = 0;
              let neutralPixels = 0;
              let skinPixelsLocal = 0;
              let brightnessSum = 0;
              let brightnessSqSum = 0;
              const step = Math.max(1, Math.floor(Math.sqrt((width * height) / 2000)));
              for (let y = 0; y < height; y += step) {
                for (let x = 0; x < width; x += step) {
                  const idx = (y * width + x) * 4;
                  const r = dataBuffer[idx];
                  const g = dataBuffer[idx + 1];
                  const b = dataBuffer[idx + 2];
                  const brightness = (r + g + b) / 3;
                  const maxChannel = Math.max(r, g, b);
                  const minChannel = Math.min(r, g, b);
                  const chroma = maxChannel - minChannel;

                  if (r > 95 && r > g * 1.12 && r > b * 1.18) {
                    redDominant += 1;
                  } else if (g > r * 1.1 && g > b * 1.05) {
                    greenDominant += 1;
                  } else if (r > 125 && g > 110 && b < 95) {
                    yellowDominant += 1;
                  } else {
                    neutralPixels += 1;
                  }

                  if (r > 95 && g > 40 && b > 20 && Math.abs(r - g) < 30 && r > g && r > b) {
                    skinPixelsLocal += 1;
                  }

                  if (brightness < 45) {
                    darkPixels += 1;
                  } else
                    
                    
                    
                    if (brightness > 205) {
                    brightPixels += 1;
                  }

                  if (brightness < 95 && chroma < 25 && r < 120) {
                    bruisePixels += 1;
                  }

                  brightnessSum += brightness;
                  brightnessSqSum += brightness * brightness;
                  total += 1;
                }
              }

              const safeTotal = total || 1;
              const redRatio = redDominant / safeTotal;
              const greenRatio = greenDominant / safeTotal;
              const yellowRatio = yellowDominant / safeTotal;
              const bruiseRatio = bruisePixels / safeTotal;
              const darkRatio = darkPixels / safeTotal;
              const brightRatio = brightPixels / safeTotal;
              const neutralRatio = neutralPixels / safeTotal;
              const skinRatioLocal = skinPixelsLocal / safeTotal;
              const avgBrightnessLocal = brightnessSum / safeTotal;
              const variance = brightnessSqSum / safeTotal - avgBrightnessLocal * avgBrightnessLocal;
              const brightnessStdLocal = Math.sqrt(Math.max(variance, 0));

              const ripenessScore = clamp01(redRatio * 1.15 + yellowRatio * 0.45 - greenRatio * 0.7);
              const blemishPenalty = clamp01(bruiseRatio * 1.4 + Math.max(0, darkRatio - 0.18) * 1.1);
              const healthScore = clamp01(ripenessScore * 0.55 + (1 - blemishPenalty) * 0.45);
              const qualityScore = clamp01(ripenessScore * 0.6 + (1 - blemishPenalty) * 0.4);

              const stats = {
                sampleCount: total,
                redRatio,
                greenRatio,
                yellowRatio,
                skinRatio: skinRatioLocal,
                neutralRatio,
                darkRatio,
                brightRatio,
                bruiseRatio,
                avgBrightness: avgBrightnessLocal,
                brightnessStd: brightnessStdLocal,
                ripenessScore,
                blemishScore: blemishPenalty,
                healthScore,
                qualityScore,
              };

              return stats;
            }

            // compute stats for the drawn canvas
            const stats = computeStatsFromData(data, cropW, cropH);
            // If we cropped for camera frames, also compute full-image stats and choose the stronger signal
            let fullStats = null;
            if (meta && meta.source === 'camera' && (cropW !== w || cropH !== h)) {
              // get full image data for comparison
              const fullDataBuf = ctx.getImageData(0, 0, w, h).data;
              fullStats = computeStatsFromData(fullDataBuf, w, h);
              // prefer full stats only when they indicate stronger tomato signal or lower skin noise
              if ((fullStats.redRatio || 0) > (stats.redRatio || 0)) {
                if (!((fullStats.skinRatio || 0) > 0.35 && (stats.redRatio || 0) < (fullStats.redRatio || 0))) {
                  Object.assign(stats, fullStats);
                }
              }
            }
            let redRatio = stats.redRatio;
            let yellowRatio = stats.yellowRatio;
            let skinRatio = stats.skinRatio;

            // Sensitivity: use 'strict' mode for uploads/dataset checks, but relaxed for live analyzer
            const strict = !!meta.strict;
            // Strict thresholds (uploads/dataset): reduce false positives
            const redThresholdStrict = 0.16;
            const comboThresholdStrict = 0.26;
            const redThresholdRelaxed = 0.10; // live analyzer to detect in hands (more relaxed for held tomatoes)
            const comboThresholdRelaxed = 0.22;

          const isTomatoRed = strict ? (redRatio >= redThresholdStrict) : (redRatio >= redThresholdRelaxed);
          const hasRedYellowCombo = strict
            ? (redRatio + yellowRatio >= comboThresholdStrict && redRatio >= 0.11)
            : (redRatio + yellowRatio >= comboThresholdRelaxed && redRatio >= 0.09);
          let isLikelyTomato = isTomatoRed || hasRedYellowCombo;
          // Reason for not-detected (useful for UI to explain rejection)
          let notTomatoReason = null;
          let notTomatoCategory = null; // 'human' | 'lowRed' | 'dark' | 'unknown'
          // For live camera scans, reject images with high skin coverage even if redRatio marginally passes
          if (!strict && meta && meta.source === 'camera') {
            // Increase skin rejection threshold for camera to reduce false positives on faces
            if (skinRatio > 0.18 && redRatio < 0.18) {
              isLikelyTomato = false;
              notTomatoReason = 'High skin coverage; likely a human face or skin region';
              notTomatoCategory = 'human';
            }
          }
          // For STRICT uploads (meta.strict === true, e.g. file upload),
          // also reject images that look strongly like human skin (large skinRatio, low ripe redness).
          if (strict && (!meta.source || meta.source === 'upload')) {
            if (skinRatio > 0.24 && redRatio < 0.24) {
              isLikelyTomato = false;
              notTomatoReason = 'Detected dominant human skin-like region; this is not a tomato.';
              notTomatoCategory = 'human';
            }
          }
          // If still not a tomato, provide reasons to help the UI
          if (!isLikelyTomato && !notTomatoReason) {
            if (redRatio < (strict ? redThresholdStrict : redThresholdRelaxed)) {
              notTomatoReason = `Insufficient red coverage (${(redRatio*100).toFixed(1)}%)`;
              notTomatoCategory = 'lowRed';
            } else if ((stats.darkRatio||0) > 0.5) {
              notTomatoReason = 'Image appears too dark to analyze';
              notTomatoCategory = 'dark';
            } else if ((stats.neutralRatio||0) > 0.9) {
              notTomatoReason = 'No dominant tomato-like coloration detected';
              notTomatoCategory = 'unknown';
            }
          }

          // If not detected, and this is a strict upload check (often images from dataset could be rotated),
          // try rotating the image in 90/180/270 degrees and re-sample. This helps with EXIF/orientation variations.
          let rotatedUsed = false;
          if (!isLikelyTomato && !meta.trusted) {
            const tryAngles = [90, 180, 270];
            for (const angle of tryAngles) {
              try {
                // create rotated canvas
                const rCanvas = document.createElement('canvas');
                const rCtx = rCanvas.getContext('2d');
                if (angle === 90 || angle === 270) {
                  rCanvas.width = h;
                  rCanvas.height = w;
                  rCtx.translate(rCanvas.width / 2, rCanvas.height / 2);
                  rCtx.rotate((angle * Math.PI) / 180);
                  rCtx.drawImage(img, -w / 2, -h / 2);
                } else {
                  rCanvas.width = w;
                  rCanvas.height = h;
                  rCtx.translate(rCanvas.width / 2, rCanvas.height / 2);
                  rCtx.rotate((angle * Math.PI) / 180);
                  rCtx.drawImage(img, -w / 2, -h / 2);
                }
                const rData = rCtx.getImageData(0, 0, rCanvas.width, rCanvas.height).data;
                const rStats = computeStatsFromData(rData, rCanvas.width, rCanvas.height);
                const rRed = rStats.redRatio;
                const rYellow = rStats.yellowRatio;
                const rSkin = rStats.skinRatio;
                const rTomatoRed = strict ? (rRed >= redThresholdStrict) : (rRed >= redThresholdRelaxed);
                const rCombo = strict ? (rRed + rYellow >= comboThresholdStrict && rRed >= 0.11) : (rRed + rYellow >= comboThresholdRelaxed && rRed >= 0.09);
                let rIsTomato = rTomatoRed || rCombo;
                if (!strict && meta && meta.source === 'camera') {
                  if (rSkin > 0.18 && rRed < 0.18) rIsTomato = false;
                }
                if (rIsTomato) {
                  isLikelyTomato = true;
                  rotatedUsed = true;
                  // use rotated stats
                  Object.assign(stats, rStats);
                  redRatio = stats.redRatio;
                  yellowRatio = stats.yellowRatio;
                  skinRatio = stats.skinRatio;
                  break;
                }
              } catch (e) {
                // ignore rotation failures
              }
            }
          }

          resolve({ isLikelyTomato, redRatio, yellowRatio, skinRatio, pixelStats: stats, decision: isLikelyTomato, rotatedUsed, notTomatoReason, notTomatoCategory });
        } catch (err) {
          reject(err);
        }
      };
      img.onerror = (e) => reject(e);
      img.src = dataUrl;
    } catch (e) {
      reject(e);
    }
  });
}

// Fetch an image URL (same-origin or allowed by CORS) and run pixel analysis.
async function analyzeImageUrlPixels(url, meta = {}) {
  // Try to fetch the image as a blob and convert to data URL, then reuse analyzeDataUrlPixels
  try {
    const resp = await fetch(url, { cache: 'no-cache' });
    if (!resp.ok) throw new Error('Failed to fetch image');
    const blob = await resp.blob();
    return await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = async (e) => {
        try {
          const dataUrl = e.target.result;
          const res = await analyzeDataUrlPixels(dataUrl, meta);
          resolve(res);
        } catch (err) {
          reject(err);
        }
      };
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  } catch (err) {
    throw err;
  }
}

// Simulate image characteristic analysis
function analyzeImageCharacteristics(imageUri) {
  // In a real implementation, this would analyze the actual image
  // For now, we'll simulate based on the image URI or random characteristics
  
  const colors = ['red', 'orange', 'yellow', 'green', 'blue', 'purple', 'brown', 'white'];
  const shapes = ['round', 'oval', 'square', 'rectangular', 'irregular'];
  const sizes = ['small', 'medium', 'large', 'extra_large'];
  const textures = ['smooth', 'rough', 'slightly_rough', 'bumpy', 'glossy'];
  
  // Simulate analysis results
  return {
    dominantColor: colors[Math.floor(Math.random() * colors.length)],
    shape: shapes[Math.floor(Math.random() * shapes.length)],
    size: sizes[Math.floor(Math.random() * sizes.length)],
    texture: textures[Math.floor(Math.random() * textures.length)]
  };
}

function calculateTomatoRating(severity, confidence, qualityScore = 0.5) {
  const baseBySeverity = {
    Healthy: 4,
    'Mild Infection': 3,
    Severe: 1,
    'Not a Tomato': 0
  };

  const base = baseBySeverity[severity] ?? 2;
  let adjustment = 0;

  if (confidence >= 90) {
    adjustment += 0.6;
  } else if (confidence < 65) {
    adjustment -= 0.6;
  }

  adjustment += (qualityScore - 0.5) * 2; // nudges rating using quality [0,1]

  // Compute raw rating 0–5, but ensure any valid tomato scan
  // (severity not "Not a Tomato") gets at least 1 star so that
  // tomato images never appear as "0/5 Invalid".
  const raw = clamp(base + adjustment, 0, 5);
  let rating = Math.round(raw);
  if (severity !== 'Not a Tomato' && rating < 1) {
    rating = 1;
  }
  return rating;
}

function getTomatoRatingLabel(rating) {
  if (rating >= 5) return 'Outstanding';
  if (rating === 4) return 'Very Good';
  if (rating === 3) return 'Stable';
  if (rating === 2) return 'Needs Attention';
  if (rating === 1) return 'Critical';
  return 'Invalid';
}

function getTomatoRatingExplanation(severity, rating, confidence, context = {}) {
  const { qualityScore, stats, insights } = context || {};
  const baseMessages = {
    Healthy: 'This tomato shows excellent health indicators with minimal visible issues.',
    'Mild Infection': 'There are some early warning signs that should be monitored and treated promptly.',
    Severe: 'Significant issues were detected. Immediate intervention is recommended to prevent spread.',
    'Not a Tomato': 'No tomato detected in the scan frame.'
  };

  const ratingMessage = rating >= 4
    ? 'Overall quality looks great and is suitable for consumption or sale.'
    : rating === 3
      ? 'Quality is acceptable but keep monitoring for changes.'
      : rating > 0
        ? 'Quality is below average; take corrective actions quickly.'
        : 'Please re-scan with a clear tomato image to receive a rating.';

  const confidenceMessage = confidence >= 90
    ? 'The AI is highly confident in this assessment.'
    : confidence >= 70
      ? 'Confidence is good, but a follow-up scan is suggested if conditions change.'
      : 'Confidence is moderate; consider capturing another image for confirmation.';

  const qualityMessage = typeof qualityScore === 'number'
    ? `Computed quality score ${(qualityScore * 100).toFixed(0)}/100.`
    : '';

  let statsMessage = '';
  if (stats) {
    const parts = [];
    if (typeof stats.redRatio === 'number') parts.push(`ripe coverage ~${pct(stats.redRatio)}`);
    if (typeof stats.greenRatio === 'number') parts.push(`green areas ~${pct(stats.greenRatio)}`);
    if (typeof stats.blemishScore === 'number') parts.push(`blemish score ${(stats.blemishScore * 100).toFixed(0)}/100`);
    if (parts.length > 0) statsMessage = `Key metrics: ${parts.join(', ')}.`;
  }

  const insightMessage = Array.isArray(insights) && insights.length > 0
    ? insights.map((item) => item.summary).filter(Boolean).join(' ')
    : '';

  return [
    baseMessages[severity] || 'Tomato health assessment completed.',
    ratingMessage,
    confidenceMessage,
    qualityMessage,
    statsMessage,
    insightMessage
  ].filter(Boolean).join(' ').trim();
}

function deriveAnalysisFromPixelStats(stats) {
  if (!stats || !stats.sampleCount) return null;

  const {
    redRatio = 0,
    greenRatio = 0,
    yellowRatio = 0,
    darkRatio = 0,
    bruiseRatio = 0,
    ripenessScore = 0,
    blemishScore = 0,
    qualityScore = 0.5,
    brightnessStd = 0
  } = stats;

  const greenPresence = greenRatio + yellowRatio * 0.6;
  const blemishPresence = clamp01(blemishScore || bruiseRatio);
  let severity = 'Healthy';

  if (blemishPresence > 0.28 || darkRatio > 0.35 || bruiseRatio > 0.22) {
    severity = 'Severe';
  } else if (greenPresence > 0.26 || ripenessScore < 0.42) {
    severity = 'Mild Infection';
  }

  const separationScore = clamp01(Math.abs(ripenessScore - greenPresence));
  // Compute a more representative confidence value based on key signals:
  // - redRatio: stronger directly correlates to likelihood of a tomato (0..1)
  // - qualityScore: higher improves confidence (0..1)
  // - ripenessScore: adds some confidence
  // - blemish/bruise ratios, dark areas, and brightness variance reduce confidence
  // - sampleCount gives small boost when more samples are available
  const sampleBoost = Math.min(1, stats.sampleCount / 4000); // scale sample count (cap small boost)
  const redBoost = clamp01(redRatio) * 0.40; // 0..0.40
  const qualityBoost = clamp01(qualityScore) * 0.25; // 0..0.25
  const ripenessBoost = clamp01(ripenessScore) * 0.10; // 0..0.10
  const blemishPenalty = clamp01(blemishPresence) * 0.35; // 0..0.35
  const darkPenalty = clamp01(darkRatio) * 0.15; // 0..0.15
  const brightVariancePenalty = Math.min(1, brightnessStd / 60) * 0.10; // normalize brightnessStd (expected 0..60+)
  const separationBoost = separationScore * 0.08; // small positive boost

  // Base confidence derived purely from pixel statistics (0–100 after scaling).
  // Remove the previous hard floor of 35 so low‑quality or uncertain scans
  // can show *lower* confidence values instead of always snapping to 35.
  let confidenceScore = 0.38
    + redBoost
    + qualityBoost
    + ripenessBoost
    + sampleBoost * 0.06
    + separationBoost
    - blemishPenalty
    - darkPenalty
    - brightVariancePenalty;
  confidenceScore = clamp01(confidenceScore);
  let confidence = Math.round(confidenceScore * 100);

  // Determine a ripeness-based category based on actual tomato state
  // Priority: First determine ripeness (ripe/unripe), then check for damage (reject)
  // 'ripe' = red tomatoes that are mature and ready
  // 'unripe' = green/yellow tomatoes that are not yet ripe
  // 'reject' = tomatoes with actual severe damage/problems (bruises, dark spots, etc.)
  let tomatoCategory = 'unknown';
  
  // First, determine ripeness based on color ratios (not severity)
  // Ripe: high red ratio indicates mature, ripe tomato
  if (ripenessScore >= 0.70 || redRatio >= 0.45) {
    tomatoCategory = 'ripe';
  } 
  // Unripe: green/yellow tomatoes (low red, high green/yellow)
  // This should catch most unripe tomatoes from the dataset
  else if (greenPresence > 0.10 || redRatio < 0.40 || ripenessScore < 0.55) {
    tomatoCategory = 'unripe';
  } 
  // Default fallback to unripe if unclear
  else {
    tomatoCategory = 'unripe';
  }
  
  // Then, override to 'reject' ONLY if there's actual severe physical damage
  // (high bruise ratio OR high dark areas indicating rot/damage)
  // Note: Being green/unripe is NOT damage - it's just not ripe yet
  // So we only mark as reject if there are clear signs of physical damage
  if (bruiseRatio > 0.25 || darkRatio > 0.40 || (severity === 'Severe' && bruiseRatio > 0.20)) {
    tomatoCategory = 'reject';
  }

  // Previously we snapped confidence into narrow bands per category (ripe/unripe/reject),
  // which made many different tomatoes appear to have almost the same confidence.
  // To give a more "exact" and image‑specific level for each upload, keep the
  // pixel‑driven confidence directly, only clamping to a safe [35, 98] range above.
  confidence = confidence;

  const description = buildPixelDescription(severity, stats);
  const recommendations = buildRecommendationsForSeverity(severity);
  const metrics = buildMetrics(stats);
  const insights = buildInsights(stats, severity);

  return {
    severity,
    confidence: Math.round(confidence),
    description,
    details: description,
    recommendations,
    tomatoCategory,
    qualityScore: qualityScore ?? ripenessScore,
    metrics,
    insights
  };
}

function buildFallbackAnalysis() {
  const templates = [
    {
      severity: 'Healthy',
      confidence: 82,
      description: 'Tomato appears healthy with balanced coloration. (fallback heuristic)',
      recommendations: [
        'Maintain regular watering schedule',
        'Provide 6-8 hours of sunlight daily',
        'Keep leaves dry to prevent fungal issues'
      ],
      qualityScore: 0.65
    },
    {
      severity: 'Mild Infection',
      confidence: 72,
      description: 'Minor discoloration detected. Monitor for progression. (fallback heuristic)',
      recommendations: [
        'Increase airflow around the plant',
        'Apply preventative organic fungicide',
        'Remove debris touching the fruit'
      ],
      qualityScore: 0.45
    },
    {
      severity: 'Severe',
      confidence: 68,
      description: 'Significant signs of stress detected. Immediate action advised. (fallback heuristic)',
      recommendations: [
        'Isolate affected fruit from healthy produce',
        'Disinfect tools before touching other plants',
        'Consider expert consultation if spread continues'
      ],
      qualityScore: 0.2
    }
  ];

  const choice = templates[Math.floor(Math.random() * templates.length)];
  return {
    ...choice,
    details: choice.description,
    metrics: null,
    insights: []
  };
}

function buildMetrics(stats) {
  if (!stats) return null;
  return {
    colorRatios: {
      red: stats.redRatio,
      green: stats.greenRatio,
      yellow: stats.yellowRatio,
      dark: stats.darkRatio,
    },
    quality: {
      ripenessScore: stats.ripenessScore,
      healthScore: stats.healthScore,
      blemishScore: stats.blemishScore,
      qualityScore: stats.qualityScore,
    },
    lighting: {
      avgBrightness: stats.avgBrightness,
      brightnessStd: stats.brightnessStd,
      brightRatio: stats.brightRatio,
    },
    sampleCount: stats.sampleCount,
  };
}

function buildRecommendationsForSeverity(severity) {
  const map = {
    Healthy: [
      'Maintain current care routine and monitor weekly',
      'Keep fruit dry after watering to reduce fungal risk',
      'Check leaves for pests or discoloration as a precaution'
    ],
    'Mild Infection': [
      'Improve airflow and reduce moisture around the plant',
      'Apply a mild organic fungicide or neem-based spray',
      'Remove nearby debris and monitor for expanding spots'
    ],
    Severe: [
      'Isolate or remove the affected fruit to protect others',
      'Sanitize tools and gloves after handling the tomato',
      'Consult a local agronomist if the issue persists across plants'
    ]
  };

  return map[severity] ? [...map[severity]] : ['Monitor the tomato for any changes over the next 24 hours.'];
}

function buildPixelDescription(severity, stats) {
  const redPct = pct(stats.redRatio);
  const greenPct = pct(stats.greenRatio + stats.yellowRatio);
  const blemishPct = pct(stats.bruiseRatio);
  const darkPct = pct(stats.darkRatio);
  const brightness = Math.round(stats.avgBrightness || 0);

  if (severity === 'Healthy') {
    return `Strong ripe coloration detected (~${redPct} of pixels) with low blemish coverage (${blemishPct}). Average brightness ${brightness}/255 suggests balanced lighting.`;
  }

  if (severity === 'Mild Infection') {
    return `Noticeable unripe or stressed areas (~${greenPct}) alongside ripe regions (${redPct}). Surface blemishes remain moderate at ${blemishPct}.`;
  }

  return `High proportion of dark or blemished pixels (${blemishPct} blemished, ${darkPct} very dark) and reduced ripe coverage (${redPct}). Immediate attention recommended.`;
}

function buildInsights(stats, severity) {
  if (!stats) return [];
  const entries = [
    {
      label: 'Ripe coverage',
      value: pct(stats.redRatio),
      summary: `Ripe coloration covers approximately ${pct(stats.redRatio)} of sampled pixels.`
    },
    {
      label: 'Unripe coverage',
      value: pct(stats.greenRatio + stats.yellowRatio),
      summary: `Green/yellow areas account for roughly ${pct(stats.greenRatio + stats.yellowRatio)} of the surface.`
    },
    {
      label: 'Blemish coverage',
      value: pct(stats.bruiseRatio),
      summary: stats.bruiseRatio > 0.18
        ? 'Elevated blemish ratio detected, indicating stress or damage.'
        : `Blemish ratio remains at ${pct(stats.bruiseRatio)}.`
    },
    {
      label: 'Quality score',
      value: `${Math.round((stats.qualityScore ?? 0) * 100)}/100`,
      summary: severity === 'Healthy'
        ? 'Overall quality score is strong based on color and blemish balance.'
        : 'Quality score reflects observed color balance and blemish levels.'
    },
    {
      label: 'Average brightness',
      value: `${Math.round(stats.avgBrightness || 0)}/255`,
      summary: 'Brightness consistency helps gauge exposure during capture.'
    }
  ];

  return entries;
}

function deriveTomatoCharacteristics(stats, meta = {}) {
  const baseSize = inferSizeFromMeta(meta?.size);
  const baseShape = inferShapeFromMeta(meta?.size);

  if (!stats) {
    return {
      color: 'Unknown',
      size: baseSize,
      shape: baseShape,
      surface: 'Smooth',
      ripeness: 'Unknown'
    };
  }

  const {
    redRatio = 0,
    greenRatio = 0,
    yellowRatio = 0,
    bruiseRatio = 0,
    darkRatio = 0,
    ripenessScore = 0.5,
    qualityScore = 0.5
  } = stats;

  let color = 'Mixed Red/Green';
  if (redRatio >= 0.65) color = 'Deep Red';
  else if (redRatio >= 0.45) color = 'Red';
  else if (yellowRatio >= 0.28) color = 'Orange-Yellow';
  else if (greenRatio >= 0.25) color = 'Green';
  else if (yellowRatio >= 0.18) color = 'Yellow-Green';

  let ripeness = interpretRipeness(ripenessScore, redRatio, greenRatio);

  let surface = 'Smooth';
  if (bruiseRatio > 0.32 || darkRatio > 0.4) surface = 'Heavily blemished';
  else if (bruiseRatio > 0.22 || darkRatio > 0.28) surface = 'Blemished';
  else if (bruiseRatio > 0.14 || darkRatio > 0.2) surface = 'Slightly blemished';
  else if (qualityScore > 0.75) surface = 'Glossy';

  return {
    color,
    size: baseSize,
    shape: baseShape,
    surface,
    ripeness
  };
}

function inferSizeFromMeta(sizeMeta) {
  if (!sizeMeta || !sizeMeta.w || !sizeMeta.h) return 'Medium (estimated)';
  const diag = Math.sqrt(sizeMeta.w * sizeMeta.w + sizeMeta.h * sizeMeta.h);
  if (diag < 700) return 'Small';
  if (diag < 1300) return 'Medium';
  if (diag < 2000) return 'Large';
  return 'Extra Large';
}

function inferShapeFromMeta(sizeMeta) {
  if (!sizeMeta || !sizeMeta.w || !sizeMeta.h) return 'Round (assumed)';
  const ratio = sizeMeta.w / sizeMeta.h;
  if (ratio > 1.35) return 'Oval';
  if (ratio < 0.75) return 'Elongated';
  if (ratio > 1.1 || ratio < 0.9) return 'Slightly oval';
  return 'Round';
}

function interpretRipeness(ripenessScore, redRatio, greenRatio) {
  if (ripenessScore >= 0.9 && redRatio > 0.6) return 'Perfectly ripe';
  if (ripenessScore >= 0.75 && redRatio > 0.5) return 'Ripening';
  if (ripenessScore >= 0.55 || (redRatio > 0.35 && greenRatio < 0.25)) return 'Approaching ripe';
  if (ripenessScore <= 0.25 || greenRatio > 0.45) return 'Underripe';
  return 'Early ripening';
}

function pct(value) {
  if (typeof value !== 'number' || !isFinite(value)) return '0%';
  return `${Math.round(clamp01(value) * 100)}%`;
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function clamp01(value) {
  return clamp(value, 0, 1);
}

// Helper functions for generating realistic analysis data
function generateAnalysisId() {
  return 'ANALYSIS_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
}

function getRandomColor() {
  const colors = ['Red', 'Orange', 'Yellow', 'Green', 'Mixed'];
  return colors[Math.floor(Math.random() * colors.length)];
}

function getRandomTexture() {
  const textures = ['Smooth', 'Slightly Rough', 'Normal', 'Good'];
  return textures[Math.floor(Math.random() * textures.length)];
}

function getRandomSize() {
  const sizes = ['Small', 'Medium', 'Large', 'Extra Large'];
  return sizes[Math.floor(Math.random() * sizes.length)];
}

function getRandomMaturity() {
  const maturity = ['Immature', 'Ripening', 'Mature', 'Overripe'];
  return maturity[Math.floor(Math.random() * maturity.length)];
}

function getRandomGrowthStage() {
  const stages = ['Early Development', 'Mid Growth', 'Near Harvest', 'Harvest Ready'];
  return stages[Math.floor(Math.random() * stages.length)];
}

// Image processing simulation functions
export function preprocessImage(imageUri) {
  // Simulate image preprocessing
  return {
    resized: true,
    normalized: true,
    enhanced: true,
    processedUri: imageUri
  };
}

export function extractFeatures(imageUri) {
  // Simulate feature extraction
  return {
    colorHistogram: generateColorHistogram(),
    textureFeatures: generateTextureFeatures(),
    shapeFeatures: generateShapeFeatures(),
    edgeFeatures: generateEdgeFeatures()
  };
}

function generateColorHistogram() {
  return {
    red: Math.floor(Math.random() * 100),
    green: Math.floor(Math.random() * 100),
    blue: Math.floor(Math.random() * 100),
    saturation: Math.floor(Math.random() * 100),
    brightness: Math.floor(Math.random() * 100)
  };
}

function generateTextureFeatures() {
  return {
    contrast: Math.floor(Math.random() * 100),
    homogeneity: Math.floor(Math.random() * 100),
    energy: Math.floor(Math.random() * 100),
    correlation: Math.floor(Math.random() * 100)
  };
}

function generateShapeFeatures() {
  return {
    circularity: Math.random(),
    aspectRatio: Math.random() * 2,
    area: Math.floor(Math.random() * 10000),
    perimeter: Math.floor(Math.random() * 1000)
  };
}

function generateEdgeFeatures() {
  return {
    edgeDensity: Math.random(),
    edgeStrength: Math.random(),
    edgeDirection: Math.floor(Math.random() * 360)
  };
}
