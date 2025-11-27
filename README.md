y# Tomato Detection & Severity Analysis App
## Backend (Express + SQLite3)

Location: `backend/`

### Setup

1. Install deps
   - In `backend/`: `npm install`
2. Run dev server
   - `npm run dev`
3. Environment
   - Optional `.env` values:
     - `PORT=4000`

### API

- `GET /health`
- `GET /api/scans` - list scans (most recent first)
- `POST /api/scans` - create scan
  Example body:
  ```json
  {
    "imageUri": "file:///path/to/image.jpg",
    "analysisResult": {
      "severity": "Healthy",
      "confidence": 95,
      "description": "...",
      "recommendations": ["..."],
      "isTomato": true
    },
    "timestamp": "2025-09-15T12:00:00.000Z"
  }
  ```
- `DELETE /api/scans/:id` - delete by id
- `GET /api/scans/stats/summary` - aggregate stats
- `GET /api/scans/export` - export all scans JSON
- `POST /api/scans/import` - import from `{ scanHistory: [...] }`

### Frontend integration

Replace local storage calls in `src/utils/storage.js` with fetch calls to the backend if you want server persistence. For example, saving a result:

```js
await fetch(`${BASE_URL}/api/scans`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ imageUri, analysisResult, timestamp: new Date().toISOString() })
});
```


A cross-platform application for detecting and analyzing tomato health in real-time. Works on both mobile devices (React Native/Expo) and web browsers (React.js).

## Features

- **Real-Time Tomato Detection**: Scan tomatoes using mobile cameras or web webcams
- **Severity Classification**: Classifies tomatoes into categories (Healthy, Mild Infection, Severe)
- **Cross-Platform**: Fully functional on mobile and web
- **User-Friendly Interface**: Clear feedback using visual indicators and severity levels
- **Image Upload Support**: Users can upload images for analysis
- **History Tracking**: Store past scans to monitor trends and track crop health over time
- **Offline Capable**: No internet required - all analysis happens locally

## Tech Stack

### Mobile App
- React Native with Expo Go
- Expo Camera for camera access
- React Navigation for navigation
- AsyncStorage for local data storage

### Web App
- React.js
- React Router for navigation
- Web Camera API (getUserMedia)
- Local Storage for data persistence

### Analysis Engine
- JavaScript-based rule engine
- Simulated AI analysis (easily replaceable with real ML models)
- Image processing utilities

## Project Structure

```
TomatoApp/
├── src/                    # Mobile app source code
│   ├── screens/           # React Native screens
│   └── utils/             # Utility functions
├── web/                   # Web application
│   ├── src/
│   │   ├── components/    # React components
│   │   ├── pages/         # Page components
│   │   └── utils/         # Utility functions
│   └── public/            # Static assets
├── assets/                # App icons and images
├── App.js                 # Main mobile app entry point
├── app.json              # Expo configuration
└── package.json          # Dependencies and scripts
```

## Installation & Setup

### Prerequisites
- Node.js (v16 or higher)
- npm or yarn
- Expo CLI (`npm install -g @expo/cli`)
- For mobile development: Expo Go app on your device

### Installation

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd TomatoApp
   ```

2. **Install dependencies**
   ```bash
   npm run install-all
   ```

### Running the Applications

#### Mobile App (React Native/Expo)
```bash
# Start the Expo development server
npm start

# Run on specific platforms
npm run android    # Android
npm run ios        # iOS
npm run web        # Web (Expo web)
```

#### Web App (React.js)
```bash
# Start the React development server
npm run web-react

# Build for production
npm run build-web
```

## Usage

### Mobile App
1. Open the app on your mobile device using Expo Go
2. Grant camera permissions when prompted
3. Tap "Scan Tomato" to start the camera
4. Position a tomato in the frame and capture
5. View analysis results and recommendations
6. Save results to history for future reference

### Web App
1. Open the web application in your browser
2. Click "Start Scanning" on the home page
3. Choose between camera capture or image upload
4. Grant camera permissions if using live capture
5. View detailed analysis results
6. Access scan history and statistics

## Analysis Features

The app provides comprehensive tomato health analysis including:

- **Health Classification**: Healthy, Mild Infection, or Severe
- **Confidence Levels**: Percentage confidence in the analysis
- **Detailed Descriptions**: Explanation of findings
- **Actionable Recommendations**: Specific steps to address issues
- **Visual Indicators**: Color-coded severity levels

## Customization

### Adding Real AI/ML Models
The current implementation uses simulated analysis. To integrate real AI models:

1. Replace the `analyzeTomato` function in `src/utils/tomatoAnalysis.js`
2. Implement actual image processing and classification
3. Update the analysis result structure as needed

### Styling
- Mobile: Modify styles in individual screen files
- Web: Update CSS files in `web/src/` directory

### Features
- Add new analysis parameters
- Implement cloud storage
- Add user authentication
- Integrate with IoT sensors

## Browser Compatibility

The web app works on modern browsers that support:
- getUserMedia API (camera access)
- Local Storage
- ES6+ JavaScript features

## Mobile Compatibility

The mobile app works on:
- iOS 11.0+
- Android 6.0+
- Expo Go app

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Test on both mobile and web platforms
5. Submit a pull request

## License

This project is licensed under the MIT License - see the LICENSE file for details.

## Future Enhancements

- [ ] Cloud-based storage for multi-device access
- [ ] Push notifications for disease alerts
- [ ] Advanced AI integration for more precise detection
- [ ] Multi-language support
- [ ] Integration with farm IoT sensors
- [ ] Batch processing capabilities
- [ ] Export/import functionality
- [ ] User accounts and data sync

## Support

For support and questions, please open an issue in the repository or contact the development team.

---

**Note**: This application is designed for educational and demonstration purposes. For production use in agricultural settings, consider integrating with professional-grade AI models and consulting with agricultural experts.
"# Tomato-App" 
