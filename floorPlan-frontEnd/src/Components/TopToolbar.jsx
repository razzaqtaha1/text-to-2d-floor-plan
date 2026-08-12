import React, { startTransition, useRef } from "react";
import ModelMenu from "./ModelMenu";
import "./TopToolbar.css";

const TopBar = ({
  promptText,
  setPromptText,
  suggestion,
  handleTextChange,
  handleKeyDown,
  handleGenerate,
  handleVoiceInput,
  handleImageUpload,
  handleSaveToCloud,
  isListening,
  aiEngine,
  setAiEngine,
  showModelMenu,
  setShowModelMenu,
  hinaDisabled,
  viewMode,
  setViewMode,
}) => {
  const fileInputRef = useRef(null);
  const changeViewMode = (nextMode) => {
    startTransition(() => {
      setViewMode(nextMode);
    });
  };

  return (
    <div className="topbar-container">
      <div className="topbar-wrapper">

        <div className="topbar-input-container">
          {suggestion && !suggestion.includes("...") && (
            <div className="topbar-suggestion">
              {suggestion}
            </div>
          )}

          <input
            type="text"
            placeholder="Modify layout (e.g., 'Add a bath on left of bedroom')..."
            value={promptText}
            onChange={handleTextChange}
            onKeyDown={handleKeyDown}
            className="bottom-bar-input"
            maxLength={100}
            style={{ opacity: suggestion && suggestion.includes("...") ? 0 : 1 }}
            disabled={!!(suggestion && suggestion.includes("..."))}
          />
          
          {suggestion && suggestion.includes("...") && (
            <div style={{ position: 'absolute', left: 15, fontWeight: 500, color: '#1e3a8a', display: 'flex', alignItems: 'center', pointerEvents: 'none', zIndex: 5 }}>
               <i className="fa-solid fa-circle-notch fa-spin" style={{marginRight: '8px'}}></i>
               {suggestion}
            </div>
          )}
        </div>

        <div className="topbar-actions">

          <ModelMenu
            aiEngine={aiEngine}
            setAiEngine={setAiEngine}
            showModelMenu={showModelMenu}
            setShowModelMenu={setShowModelMenu}
            compact={true}
            hinaDisabled={hinaDisabled}
          />

          <input
            type="file"
            ref={fileInputRef}
            accept="image/*"
            style={{ display: "none" }}
            onChange={handleImageUpload}
          />

          <button
            onClick={() => fileInputRef.current?.click()}
            title="Upload Sketch"
            className="bottom-bar-btn btn-default"
          >
            <i className="fa-solid fa-upload"></i>
          </button>

          <button
            onClick={handleVoiceInput}
            title="Voice Input"
            className={`bottom-bar-btn ${isListening ? "btn-listening" : "btn-default"}`}
          >
            <i className="fa-solid fa-microphone"></i>
          </button>

          <button
            onClick={handleGenerate}
            title="Generate or Update"
            className="bottom-bar-btn btn-primary"
          >
            <i className="fa-solid fa-arrow-up"></i>
          </button>

          <div className="topbar-divider"></div>

          <button
            onClick={handleSaveToCloud}
            title="Save to Cloud"
            className="bottom-bar-btn btn-success"
          >
            <i className="fa-solid fa-floppy-disk"></i>
          </button>

          <button
            onClick={() => changeViewMode(viewMode === "preview" ? "edit" : "preview")}
            title="Toggle Mode"
            className={`bottom-bar-btn ${viewMode === "edit" ? "btn-active" : "btn-default"}`}
          >
            <i className={viewMode === "preview" ? "fa-solid fa-pen-ruler" : "fa-regular fa-image"}></i>
          </button>

          <button
            onClick={() => changeViewMode(viewMode === "3d" ? "edit" : "3d")}
            title="3D View"
            className={`bottom-bar-btn ${viewMode === "3d" ? "btn-active" : "btn-default"}`}
          >
            <i className="fa-solid fa-cube"></i>
          </button>

        </div>
      </div>
    </div>
  );
};

export default TopBar;
