import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { submitAppReview, getPublicReviews, getCurrentUser } from '../API/api';
import './LandingPage.css';
import { useAuth } from '../AuthContext';
const MAX_REVIEW_LEN = 1000;
const LandingPage = () => {
  const [activeModel, setActiveModel] = useState('rias');
  const [topReviews, setTopReviews] = useState([]);
  const [sessionActive, setSessionActive] = useState(false);
  const [userInitial, setUserInitial] = useState("");
  const [userName, setUserName] = useState("");
  const [reviewModalOpen, setReviewModalOpen] = useState(false);
  const [reviewText, setReviewText] = useState("");
  const [reviewRating, setReviewRating] = useState(5);
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);
  const [uiError, setUiError] = useState(null);
  const [uiSuccess, setUiSuccess] = useState(null);
  useEffect(() => {
    const fetchReviews = async () => {
      try {
        const data = await getPublicReviews();
        setTopReviews(Array.isArray(data) ? data : []);
      } catch (_) {
        setTopReviews([]);
      }
    };
    fetchReviews();
    const fetchUserSession = async () => {
      try {
        const user = await getCurrentUser();
        setSessionActive(true);
        const fullName = user.full_name || (user.email ? user.email.split('@')[0] : "User");
        setUserName(fullName);
        setUserInitial(fullName.charAt(0).toUpperCase());
      } catch (_) {
        setSessionActive(false);
      }
    };
    fetchUserSession();
  }, []);
  useEffect(() => {
    if (uiError || uiSuccess) {
      const timer = setTimeout(() => {
        setUiError(null);
        setUiSuccess(null);
      }, 3000);
      return () => clearTimeout(timer);
    }
  }, [uiError, uiSuccess]);
  const handleSubmitReview = async () => {
    if (!reviewText.trim()) {
      setUiError("Please write a short review before submitting.");
      return;
    }
    setIsSubmittingReview(true);
    try {
      await submitAppReview(reviewRating, reviewText.slice(0, MAX_REVIEW_LEN));
      setUiSuccess("Review submitted! Thank you!");
      setReviewModalOpen(false);
      setReviewText("");
      setReviewRating(5);
      const data = await getPublicReviews();
      setTopReviews(Array.isArray(data) ? data : []);
    } catch (err) {
      const msg = typeof err?.message === 'string' ? err.message : "Failed to submit review.";
      setUiError(msg.slice(0, 200));
    } finally {
      setIsSubmittingReview(false);
    }
  };
  return (
    <div className="landing-container">
      {(uiError || uiSuccess) && (
        <div style={{
          position: 'fixed',
          top: 12,
          left: '50%',
          transform: 'translateX(-50%)',
          zIndex: 9999,
          backgroundColor: uiError ? '#ffebee' : '#e8f5e9',
          color: uiError ? '#c62828' : '#2e7d32',
          border: `1px solid ${uiError ? '#ef9a9a' : '#a5d6a7'}`,
          borderRadius: '6px',
          padding: '8px 16px',
          fontSize: '13px',
          fontWeight: 'bold',
          boxShadow: '0 2px 8px rgba(0,0,0,0.12)',
        }}>
          {uiError || uiSuccess}
        </div>
      )}
      <nav className="navbar">
        <div className="logo"><i className="fa-solid fa-pen-ruler"></i> Text to 2D Floorplan AI</div>
        <div className="nav-links">
          <a href="#demo">Model Demos</a>
          <a href="#about-us">About Us</a>
          <a href="#pricing">Pricing</a>
          <a href="#reviews">Reviews</a>
        </div>
        <div className="nav-auth">
          {sessionActive ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
              <Link to="/Main" className="btn-secondary-large" style={{ padding: '0.5rem 1rem', fontSize: '0.9rem' }}>Go to Dashboard</Link>
              <div className="nav-avatar" title={userName}>{userInitial}</div>
            </div>
          ) : (
            <>
              <Link to="/login" className="nav-login-btn">Sign In</Link>
              <Link to="/Sign" className="nav-signup-btn glow-effect">Sign Up Free</Link>
            </>
          )}
        </div>
      </nav>
      <header className="hero-section">
        <div className="hero-content">
          <div className="badge pulse-border">✨ Next-Gen Text-to-Design</div>
          <h1 className="gradient-text">Design Floor Plans With Just Your Words</h1>
          <p>The AI-powered architecture tool that turns simple text descriptions into professional, precise floor plans in seconds.</p>
          <div className="hero-actions">
            <Link to={sessionActive ? "/Main" : "/Sign"} className="btn-primary-large glow-effect">Start Designing</Link>
            <a href="#demo" className="btn-secondary-large"><i className="fa-regular fa-circle-play"></i> Watch Demo</a>
          </div>
        </div>
      </header>
      <section id="demo" className="models-section">
        <div className="section-header">
          <h2>Meet Our Generative Models</h2>
          <p>Choose the AI model that fits your architectural style.</p>
        </div>
        <div className="model-toggle">
          <button className={activeModel === 'rias' ? 'active' : ''} onClick={() => setActiveModel('rias')}>Model Rias (V1)</button>
          <button className={activeModel === 'Hina' ? 'active' : ''} onClick={() => setActiveModel('Hina')}>Model Hina (V2)</button>
        </div>
        <div className="model-showcase fade-in">
          <div className="model-info">
            <h3>{activeModel === 'rias' ? "Rias: Creative Architect (Beta)" : "Hina: Standard Drafter (Under Development)"}</h3>
            <p>
              {activeModel === 'rias'
              ? "AI-powered layout engine optimized for Pakistani residential architecture and for others Worldwide. Generate complete floor plans from a single text prompt."
                : "Diffusion Model based for Apartment Layouts — currently in development."}
            </p>
            {activeModel === 'rias' && (
              <ul className="model-features">
                <li><i className="fa-solid fa-house"></i> Supports <strong>5 Marla</strong> & <strong>10 Marla</strong> Pakistani residential plots</li>
                <li><i className="fa-solid fa-pen-ruler"></i> Generate, edit & modify floor plans with text prompts</li>
                <li><i className="fa-solid fa-cube"></i> View your designs in interactive 3D</li>
                <li><i className="fa-solid fa-couch"></i> Auto-furnish rooms with drag & drop furniture</li>
                <li><i className="fa-solid fa-cloud-arrow-up"></i> Save & load plans from the cloud</li>
                <li><i className="fa-solid fa-image"></i> Digitize hand-drawn sketches into editable plans</li>
              </ul>
            )}
            <div className="prompt-example">
              <strong>Sample Prompt: </strong>
                <span>{activeModel === 'rias' ? '"Architectural floorplan of a 10 marla house with 4 bedrooms."' : '"Architectural floorplan of an apartment with 2 bedrooms."'}</span>
            </div>
          </div>
          <div className="video-container glass-panel">
            <video
              key={activeModel}
              autoPlay
              loop
              muted
              playsInline
              className="demo-video"
            >
              <source src={activeModel === 'rias' ? '/Model_Rias.mp4' : '/Model_hina.mp4'} type="video/mp4" />
              Your browser does not support the video tag.
            </video>
            <div className="video-gradient-overlay" />
          </div>
        </div>
      </section>
      <section id="about-us" className="about-section">
        <div className="about-content">
          <h2>About Text to 2D Floorplan AI</h2>
          <p>
            We are pushing the boundaries of architectural design using advanced generative AI.
            By utilizing custom-trained diffusion models, our goal is to bridge the gap between
            imagination and technical drafting. Render your vision with precision and speed. Built by Asjad and Taha 
          </p>
        </div>
      </section>
      <section id="pricing" className="pricing-section">
        <div className="section-header">
          <h2>Simple, Transparent Pricing</h2>
        </div>
        <div className="pricing-grid">
          <div className="price-card glass-panel">
            <h3>Basic</h3>
            <div className="price">$0<span>/mo</span></div>
            <ul className="feature-list">
              <li><i className="fa-solid fa-check"></i> 10 Free Generations</li>
              <li><i className="fa-solid fa-check"></i> Limited Access</li>
            </ul>
            <Link to={sessionActive ? "/Main" : "/Sign"} className="btn-secondary-large full-width">Current Plan</Link>
          </div>
          <div className="price-card glass-panel pro-tier">
            <div className="popular-badge">Coming Soon</div>
            <h3>Pro</h3>
            <div className="price">$3<span>/mo</span></div>
            <ul className="feature-list">
              <li><i className="fa-solid fa-check"></i> Unlimited Generations</li>
              <li><i className="fa-solid fa-check"></i> Unlimited Access</li>
            </ul>
            <button className="btn-primary-large full-width glow-effect">Upgrade to Pro</button>
          </div>
        </div>
      </section>
      <section id="reviews" className="reviews-section">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', maxWidth: '1100px', margin: '0 auto 3rem' }}>
          <h2 style={{ marginBottom: 0 }}>Reviews</h2>
          {sessionActive && (
            <button onClick={() => setReviewModalOpen(true)} className="btn-primary-large glow-effect" style={{ padding: '0.6rem 1.2rem', fontSize: '1rem', width: 'fit-content', whiteSpace: 'nowrap' }}>
              <i className="fa-solid fa-star" style={{marginRight: '8px'}}></i> Leave a Review
            </button>
          )}
        </div>
        {topReviews.length === 0 ? (
          <p style={{ color: '#94a3b8' }}>Be the first to leave a review!</p>
        ) : (
          <div className="review-grid">
            {topReviews.map((review) => {
              const safeText = typeof review.review_text === 'string' ? review.review_text : "";
              const safeName = typeof review.user_name === 'string' ? review.user_name : "User";
              const safeInitial = typeof review.user_initial === 'string' ? review.user_initial.charAt(0).toUpperCase() : "?";
              const safeRating = typeof review.rating === 'number' ? Math.max(0, Math.min(5, review.rating)) : 0;
              return (
                <div key={review.id} className="review-card glass-panel">
                  <div className="stars">
                    {[...Array(safeRating)].map((_, i) => <span key={i}>★</span>)}
                  </div>
                  <p>"{safeText}"</p>
                  <div className="reviewer">
                    <div className="r-avatar">{safeInitial}</div>
                    <div>
                      <h4>{safeName}</h4>
                      <span>Verified User</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
      <footer className="landing-footer">
        <div className="footer-cta">
          <h2 className="gradient-text">Ready to visualize your ideas?</h2>
          <Link to={sessionActive ? "/Main" : "/Sign"} className="btn-primary-large glow-effect" style={{marginTop: "1.5rem", display: "inline-block"}}>
            {sessionActive ? "Enter Workspace" : "Create Your Free Account"}
          </Link>
        </div>
        <div className="footer-bottom">
          <p>&copy; 2026 Text to 2D Floorplan AI. All rights reserved. By Project Sylphie</p>
        </div>
      </footer>
      {reviewModalOpen && (
        <div className="landing-modal-overlay">
          <div className="landing-modal">
            <h3>Share Your Experience</h3>
            <div className="modal-stars">
              {[1, 2, 3, 4, 5].map((star) => (
                <span key={star} onClick={() => setReviewRating(star)}>{star <= reviewRating ? '★' : '☆'}</span>
              ))}
            </div>
            <textarea
              value={reviewText}
              onChange={(e) => setReviewText(e.target.value.slice(0, MAX_REVIEW_LEN))}
              placeholder="What do you think of the models?..."
            />
            <div className="modal-actions">
              <button className="btn-cancel" onClick={() => setReviewModalOpen(false)}>Cancel</button>
              <button className="btn-submit" onClick={handleSubmitReview} disabled={isSubmittingReview}>
                {isSubmittingReview ? "Submitting..." : "Post Review"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
export default LandingPage;
