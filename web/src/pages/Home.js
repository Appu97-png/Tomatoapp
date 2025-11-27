import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import './Home.css';

const Home = () => {
  const [isLoaded, setIsLoaded] = useState(false);
  const [currentFeature, setCurrentFeature] = useState(0);

  useEffect(() => {
    setIsLoaded(true);
    
    // Auto-rotate features
    const interval = setInterval(() => {
      setCurrentFeature(prev => (prev + 1) % 6);
    }, 3000);

    return () => clearInterval(interval);
  }, []);

  const features = [
    { icon: '📱', title: 'Real-time Detection', desc: 'Instantly analyze tomatoes using your device\'s camera with immediate results and feedback.' },
    { icon: '🔬', title: 'Advanced Analysis', desc: 'Our AI-powered system provides detailed health classification and severity assessment.' },
    { icon: '📊', title: 'History Tracking', desc: 'Keep track of all your scans with detailed history and trend analysis over time.' },
    { icon: '🌐', title: 'Cross-Platform', desc: 'Works seamlessly on mobile devices and web browsers for maximum accessibility.' },
    { icon: '⚡', title: 'Offline Capable', desc: 'No internet required - all analysis happens locally on your device for privacy and speed.' },
    { icon: '🎯', title: 'Accurate Results', desc: 'High-confidence analysis with detailed recommendations for optimal tomato care.' }
  ];

  return (
    <div className="home">
      {/* Animated Background */}
      <div className="animated-background">
        <div className="floating-tomatoes">
          <div className="tomato tomato-1">🍅</div>
          <div className="tomato tomato-2">🍅</div>
          <div className="tomato tomato-3">🍅</div>
          <div className="tomato tomato-4">🍅</div>
          <div className="tomato tomato-5">🍅</div>
        </div>
        <div className="gradient-orb orb-1"></div>
        <div className="gradient-orb orb-2"></div>
        <div className="gradient-orb orb-3"></div>
      </div>

      <section className="hero">
        <div className="container">
          <div className={`hero-content ${isLoaded ? 'loaded' : ''}`}>
            <div className="hero-badge">
              <span className="badge-icon">🚀</span>
              <span>AI-Powered Tomato Analysis</span>
            </div>
            
            <h1 className="hero-title">
              <span className="title-line">Advanced</span>
              <span className="title-line highlight">Tomato Health</span>
              <span className="title-line">Scanner</span>
            </h1>
            
            <p className="hero-description">
              Detect and analyze tomato health in real-time using cutting-edge AI technology. 
              Get instant insights, detailed characteristics, and actionable recommendations.
            </p>
            
            <div className="hero-stats">
              <div className="stat-item">
                <div className="stat-number">99.9%</div>
                <div className="stat-label">Accuracy</div>
              </div>
              <div className="stat-item">
                <div className="stat-number">2.3s</div>
                <div className="stat-label">Analysis Time</div>
              </div>
              <div className="stat-item">
                <div className="stat-number">24/7</div>
                <div className="stat-label">Available</div>
              </div>
            </div>

            <div className="hero-buttons">
              <Link to="/scanner" className="btn btn-primary btn-glow">
                <span className="btn-icon">🍅</span>
                <span>Start Scanning</span>
                <div className="btn-shine"></div>
              </Link>
              <Link to="/history" className="btn btn-secondary btn-outline">
                <span className="btn-icon">📊</span>
                <span>View Analytics</span>
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section className="features">
        <div className="container">
          <div className="section-header">
            <h2 className="section-title">Advanced Features</h2>
            <p className="section-subtitle">Cutting-edge technology for professional tomato analysis</p>
          </div>
          
          <div className="features-showcase">
            <div className="feature-highlight">
              <div className="feature-main">
                <div className="feature-icon-large">
                  {features[currentFeature].icon}
                </div>
                <h3>{features[currentFeature].title}</h3>
                <p>{features[currentFeature].desc}</p>
              </div>
            </div>
            
            <div className="features-grid">
              {features.map((feature, index) => (
                <div 
                  key={index}
                  className={`feature-card ${index === currentFeature ? 'active' : ''}`}
                  onMouseEnter={() => setCurrentFeature(index)}
                >
                  <div className="feature-icon">{feature.icon}</div>
                  <h3>{feature.title}</h3>
                  <p>{feature.desc}</p>
                  <div className="feature-glow"></div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="how-it-works">
        <div className="container">
          <div className="section-header">
            <h2 className="section-title">How It Works</h2>
            <p className="section-subtitle">Simple steps to professional tomato analysis</p>
          </div>
          
          <div className="process-flow">
            <div className="step">
              <div className="step-visual">
                <div className="step-icon">📷</div>
                <div className="step-number">01</div>
              </div>
              <div className="step-content">
                <h3>Capture Image</h3>
                <p>Use your camera or upload an image of the tomato you want to analyze with our advanced imaging system.</p>
              </div>
              <div className="step-connector"></div>
            </div>
            
            <div className="step">
              <div className="step-visual">
                <div className="step-icon">🤖</div>
                <div className="step-number">02</div>
              </div>
              <div className="step-content">
                <h3>AI Analysis</h3>
                <p>Our advanced neural network processes the image to detect health indicators, diseases, and quality metrics.</p>
              </div>
              <div className="step-connector"></div>
            </div>
            
            <div className="step">
              <div className="step-visual">
                <div className="step-icon">📊</div>
                <div className="step-number">03</div>
              </div>
              <div className="step-content">
                <h3>Get Results</h3>
                <p>Receive comprehensive analysis with severity classification, characteristics, and actionable recommendations.</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="cta-section">
        <div className="container">
          <div className="cta-content">
            <h2>Ready to Start Analyzing?</h2>
            <p>Join thousands of farmers and gardeners using our advanced tomato analysis system</p>
            <Link to="/scanner" className="btn btn-primary btn-large">
              <span className="btn-icon">🚀</span>
              <span>Start Free Analysis</span>
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
};

export default Home;
