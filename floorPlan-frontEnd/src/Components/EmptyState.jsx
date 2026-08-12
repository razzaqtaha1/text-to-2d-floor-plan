import React, { useRef } from "react";
import ModelMenu from "./ModelMenu";

// =========================================================
// SECURITY CONSTANTS
// =========================================================

// Mirrors the backend MAX_PROMPT_LEN (500) from main.py.
// Enforcing it here prevents oversized payloads from ever leaving the browser.
const MAX_PROMPT_LENGTH = 500;

// Client-side file guard. The backend does the authoritative magic-bytes check,
// but catching obvious bad files here saves a round-trip and gives instant feedback.
const ALLOWED_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB — matches backend limit

// =========================================================
// COMPONENT
// =========================================================

const EmptyState = ({
  promptText,
  setPromptText,
  suggestion,
  handleTextChange,
  handleKeyDown,
  handleGenerate,
  handleVoiceInput,
  handleImageUpload,
  isListening,
  aiEngine,
  setAiEngine,
  showModelMenu,
  setShowModelMenu,
  hinaDisabled,
  user,
}) => {

  // --- useRef instead of getElementById ---
  // document.getElementById("floorplanUpload") is fragile: it reaches outside React's
  // reconciliation and will silently break if the element is ever moved or conditionally
  // rendered. A ref is the correct, idiomatic React way to reference a DOM node.
  const fileInputRef = useRef(null);
  const [waitlistEmail, setWaitlistEmail] = React.useState("");
  const [waitlistMsg, setWaitlistMsg] = React.useState("");
  const [isJoining, setIsJoining] = React.useState(false);

  const getCSRFToken = () => {
    const match = document.cookie.match(new RegExp('(^| )csrf_token=([^;]+)'));
    return match ? match[2] : null;
  };

  const handleJoinWaitlist = async (e) => {
    e.preventDefault();
    if (!waitlistEmail.trim()) return;
    setIsJoining(true);
    try {
      const csrfToken = getCSRFToken();
      const res = await fetch(`${import.meta.env.VITE_API_URL || ''}/api/waitlist`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'X-CSRF-Token': csrfToken || ''
        },
        credentials: 'include',
        body: JSON.stringify({ email: waitlistEmail })
      });
      const data = await res.json();
      setWaitlistMsg(data.message || "Added to waitlist!");
    } catch {
      setWaitlistMsg("Something went wrong. Try again.");
    }
    setIsJoining(false);
  };

  const isQuotaExceeded = user && user.plan_type === "free" && (user.generations_used || 0) >= 10 && !user.is_admin;

  // --- Client-side file validation ---
  // accept="image/*" is a browser hint only — any file can be selected programmatically
  // or by a user who bypasses the OS picker. We validate before handing off to the
  // parent's handleImageUpload so nothing bad ever reaches the API call.
  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      alert("Only JPEG, PNG, and WebP images are accepted.");
      e.target.value = ""; // Reset so the same file can trigger onChange again
      return;
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      alert("File is too large. Maximum size is 5 MB.");
      e.target.value = "";
      return;
    }

    // File passed client-side checks — hand off to parent handler
    handleImageUpload(e);
  };

  return (
    <div
      style={{
        flex: 1,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: "20px",
        backgroundColor: "#f1f5f9",
      }}
    >
      <h1
        style={{
          fontSize: "2.2rem",
          fontWeight: 600,
          color: "#1e3a8a",
          marginBottom: "30px",
          textAlign: "center",
        }}
      >
        Ready For New Floor Plan Generation?
      </h1>

      {/* QUOTA CHECK - Show waitlist if new plan and quota exceeded */}
      {isQuotaExceeded ? (
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "20px", width: "100%", maxWidth: "600px" }}>
          <p style={{ color: "#64748b", textAlign: "center", fontSize: "16px", lineHeight: "1.6" }}>
            Thanks for using Floorplan AI! We are currently in beta. Pro accounts with unlimited new generations are coming soon.<br/>
            <strong style={{ color: "#1e3a8a" }}>(You can still edit your existing floorplans!)</strong>
          </p>
          <form onSubmit={handleJoinWaitlist} style={{ display: "flex", gap: "10px", width: "100%", maxWidth: "400px" }}>
            <input
              type="email"
              placeholder="Enter your email"
              value={waitlistEmail}
              onChange={(e) => setWaitlistEmail(e.target.value)}
              style={{
                flex: 1,
                padding: "12px 16px",
                borderRadius: "8px",
                border: "1px solid #cbd5e1",
                fontSize: "14px",
                fontFamily: "Poppins",
              }}
              required
            />
            <button
              type="submit"
              disabled={isJoining}
              style={{
                padding: "12px 20px",
                backgroundColor: "#1e3a8a",
                color: "white",
                border: "none",
                borderRadius: "8px",
                cursor: isJoining ? "not-allowed" : "pointer",
                fontSize: "14px",
                fontWeight: "500",
              }}
            >
              {isJoining ? "Joining..." : "Join Waitlist"}
            </button>
          </form>
          {waitlistMsg && <p style={{ color: "#10b981", fontSize: "14px" }}>{waitlistMsg}</p>}
        </div>
      ) : (
      <>
      {/* SEARCH BAR CONTAINER */}
      <div
        style={{
          position: "relative",
          width: "100%",
          maxWidth: "800px",
          display: "flex",
          alignItems: "center",
        }}
      >
        {/* AUTO-COMPLETE SUGGESTION LAYER */}
        {suggestion && (
          <div
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              display: "flex",
              alignItems: "center",
              padding: "18px 260px 18px 20px",
              pointerEvents: "none",
              fontSize: "16px",
              fontFamily: "Poppins",
              whiteSpace: "nowrap",
              overflow: "hidden",
              zIndex: 3,
            }}
          >
            <span style={{ color: "transparent" }}>{promptText}</span>
            <span style={{ color: "#94a3b8" }}>{suggestion.slice(promptText.length)}</span>
          </div>
        )}

        {/* PRIMARY TEXT INPUT */}
        <input
          type="text"
          placeholder="Type your prompt here (e.g., 'Architectural floorplan of 2 bedrooms')...."
          value={promptText}
          onChange={handleTextChange}
          onKeyDown={handleKeyDown}
          maxLength={MAX_PROMPT_LENGTH}
          style={{
            width: "100%",
            fontSize: "16px",
            padding: "18px 260px 18px 20px",
            border: "1px solid #cbd5e1",
            borderRadius: "30px",
            outline: "none",
            boxShadow: "0 4px 15px rgba(0,0,0,0.05)",
            backgroundColor: suggestion ? "transparent" : "white",
            zIndex: 4,
            position: "relative",
            fontFamily: "Poppins",
            color: "#1e293b",
          }}
        />

        {/* FLOATING ACTION BUTTONS */}
        <div
          style={{
            position: "absolute",
            right: "12px",
            display: "flex",
            gap: "8px",
            alignItems: "center",
            zIndex: 10,
          }}
        >
          {/* AI Model Selector */}
          <ModelMenu
            aiEngine={aiEngine}
            setAiEngine={setAiEngine}
            showModelMenu={showModelMenu}
            setShowModelMenu={setShowModelMenu}
            compact={false}
            hinaDisabled={hinaDisabled}
          />

          {/* HIDDEN FILE INPUT */}
          {/* Wired via ref — no DOM querying needed. handleFileChange validates
              type and size before passing to the parent handler. */}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg, image/png, image/webp"
            style={{ display: "none" }}
            onChange={handleFileChange}
          />

          {/* UPLOAD BUTTON */}
          {/* aria-label provides screen-reader context that the icon alone cannot. */}
          <button
            onClick={() => fileInputRef.current?.click()}
            aria-label="Upload a sketch"
            title="Upload a Sketch"
            className="bottom-bar-btn"
            style={{ backgroundColor: "#2b5c8f", color: "white" }}
          >
            <i className="fa-solid fa-upload" aria-hidden="true"></i>
          </button>

          {/* VOICE INPUT BUTTON */}
          {/* aria-label changes dynamically to reflect current listening state. */}
          <button
            onClick={handleVoiceInput}
            aria-label={isListening ? "Stop voice input" : "Start voice input"}
            title="Voice Input"
            className="bottom-bar-btn"
            style={{
              backgroundColor: isListening ? "#ff4d4d" : "transparent",
              color: isListening ? "white" : "#64748b",
            }}
          >
            <i className="fa-solid fa-microphone" aria-hidden="true"></i>
          </button>

          {/* GENERATE BUTTON */}
          <button
            onClick={handleGenerate}
            aria-label="Generate floorplan"
            title="Generate"
            className="bottom-bar-btn"
            style={{ backgroundColor: "#1e3a8a", color: "white" }}
          >
            <i className="fa-solid fa-wand-magic-sparkles" aria-hidden="true"></i>
          </button>
        </div>
      </div>
      </>
      )}
    </div>
  );
};

export default EmptyState;
