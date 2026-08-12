import React from "react";
import "./ModelMenu.css"; 

// --- MODEL MENU COMPONENT ---
// A reusable dropdown UI that allows users to toggle between the generative AI engines.
// Follows the "Controlled Component" pattern by taking its state and setters directly from the parent.
const ModelMenu = ({ 
  aiEngine, 
  setAiEngine, 
  showModelMenu, 
  setShowModelMenu, 
  compact = false, // Default parameter ensures it won't break if 'compact' is omitted
  hinaDisabled = false, // Killswitch: when true, Hina is locked & shows "under development"
}) => {
  
  // DYNAMIC STYLING LOGIC
  // Allows this exact same component to be used in large layouts (EmptyState) 
  // and small, tight layouts (TopToolbar) without duplicating any code.
  const sizeClass = compact ? "compact" : "standard";

  // Determine the display label for the current engine
  const getEngineLabel = () => {
    if (aiEngine === "modal" && hinaDisabled) {
      return compact ? "Hina ⛔" : "Hina (under development)";
    }
    if (compact) {
      return aiEngine === "llm" ? "Rias" : "Hina";
    }
    return `Model ${aiEngine === "llm" ? "Rias" : "Hina"}`;
  };

  return (
    <div className="model-menu-container">
      {/* --- MENU TOGGLE BUTTON --- */}
      <button
        // Reverses the boolean state to open/close the menu
        onClick={() => setShowModelMenu(!showModelMenu)}
        className={`model-menu-toggle ${sizeClass}`}
      >
        {getEngineLabel()}
      </button>

      {/* --- DROPDOWN CONTENT --- */}
      {/* Only renders into the DOM if showModelMenu is true, saving memory */}
      {showModelMenu && (
        <div className={`model-menu-dropdown ${sizeClass}`}>
          
          {/* OPTION 1: Model Rias (LLM / Standard Drafting) */}
          <button
            onClick={() => { 
              setAiEngine("llm"); // Updates global application state
              setShowModelMenu(false); // Auto-closes the dropdown on selection
            }}
            className={`model-menu-option ${sizeClass} ${aiEngine === "llm" ? "active" : ""}`}
          >
            Model_Rias {!compact && "(Layout&Editing)"}
          </button>
          
          {/* OPTION 2: Model Hina (Modal / Diffusion Drafting) */}
          {/* When killswitch is active, this option is disabled and shows "under development" */}
          <button
            onClick={() => { 
              if (hinaDisabled) return; // Don't allow selection when disabled
              setAiEngine("modal"); 
              setShowModelMenu(false); 
            }}
            disabled={hinaDisabled}
            className={`model-menu-option option-divider ${sizeClass} ${aiEngine === "modal" ? "active" : ""} ${hinaDisabled ? "disabled" : ""}`}
          >
            {hinaDisabled
              ? (compact ? "Hina ⛔" : "Hina (under development)")
              : <>Model_Hina {!compact && "(Designs&Editing)"}</>
            }
          </button>
          
        </div>
      )}
    </div>
  );
};

export default ModelMenu;