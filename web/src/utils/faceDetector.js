let faceModel = null;
let loading = null;

// Lazy-load the model (TensorFlow + BlazeFace) in the browser.
export async function ensureFaceModelLoaded() {
  if (faceModel) return faceModel;
  if (loading) return loading;
  loading = (async () => {
    try {
      // dynamic imports so the model is not bundled in the main chunk
      const tf = await import('@tensorflow/tfjs');
      // Use the wasm backend if available or default webgl
      try { await (tf && tf.setBackend && tf.setBackend('webgl')); } catch(e){}
      const blazeface = await import('@tensorflow-models/blazeface');
      faceModel = await blazeface.load();
      return faceModel;
    } catch (e) {
      console.warn('Face model load failed:', e);
      faceModel = null;
      return null;
    }
  })();
  return loading;
}

export async function detectFacesInCanvas(canvas, { maxFaces = 2, threshold = 0.5 } = {}) {
  // return array of predictions or [] on failure
  try {
    const model = await ensureFaceModelLoaded();
    if (!model) return [];
    // BlazeFace expects HTMLCanvasElement or Tensor
    const predictions = await model.estimateFaces(canvas, false);
    // Filter by high-confidence predictions
    const filtered = predictions.filter(p => (typeof p.probability === 'number' ? p.probability : (p.probabilities && p.probabilities[0])) >= threshold);
    return filtered;
  } catch (e) {
    console.warn('detectFacesInCanvas failed', e);
    return [];
  }
}

export async function detectFacesInDataUrl(dataUrl, opts = {}) {
  // create an image then canvas and call detectFacesInCanvas
  try {
    const img = document.createElement('img');
    img.crossOrigin = 'anonymous';
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = reject;
      img.src = dataUrl;
    });
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth || img.width;
    canvas.height = img.naturalHeight || img.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const preds = await detectFacesInCanvas(canvas, opts);
    return preds;
  } catch (e) {
    console.warn('detectFacesInDataUrl failed', e);
    return [];
  }
}
