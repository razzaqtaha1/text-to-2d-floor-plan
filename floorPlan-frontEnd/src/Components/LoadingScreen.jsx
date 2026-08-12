import React, { useState, useEffect } from "react";

const LoadingScreen = () => {
  // 1. Define the highly technical loading steps
  const loadingSteps = [
    "Text to 2D AI Generator is analyzing architectural constraints...",
    "Calculating spatial dimensions...",
    "Enforcing plot boundary rules...",
    "Generating structural polygons...",
    "Finalizing blueprint layout..."
  ];

  // 2. Set up the state to track which text to show
  const [currentStep, setCurrentStep] = useState(0);

  // 3. The timer logic
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentStep((prev) => {
        // Stop at the last message so it doesn't loop back to the start or break
        if (prev < loadingSteps.length - 1) {
          return prev + 1;
        }
        return prev;
      });
    }, 1500); // Changes every 1.5 seconds

    // Clean up the timer when the component unmounts
    return () => clearInterval(timer);
  }, []);

  return (
    <div
      style={{
        flex: 1,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        color: "#1e3a8a", // Your existing dark blue branding
      }}
    >
      <i
        className="fa-solid fa-spinner fa-spin"
        style={{ fontSize: "40px", marginBottom: "15px" }}
      ></i>
      <h2 style={{ fontFamily: "Poppins" }}>Drafting Blueprint...</h2>
      
      {/* 4. This is where the magic happens. The text updates automatically. */}
      <p style={{ color: "#555", fontFamily: "Poppins", textAlign: "center", maxWidth: "400px" }}>
        {loadingSteps[currentStep]}
      </p>
    </div>
  );
};

export default LoadingScreen;