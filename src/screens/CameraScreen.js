async function startCamera() {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: true });
    const videoElement = document.getElementById('camera-video');
    videoElement.srcObject = stream;
  } catch (err) {
    console.error("Camera error:", err);
    alert("Unable to access camera. Please check permissions or try uploading an image instead.");
  }
}
