import React, { useEffect, useMemo, useState } from "react";
import FloorplanEditor from "./FloorPlanEditor";
import FloorPlan3D from "./FloorPlan3D";

// =========================================================
// SECURITY CONSTANTS
// =========================================================

// ~5MB base64 ceiling. A real floorplan image should never exceed this.
// Prevents a malicious API response from freezing the browser tab.
const MAX_BASE64_BYTES = 5 * 1024 * 1024;

// Only allow characters that are valid in a base64 string.
// Rejects any attempt to inject a data: URI with a non-image MIME type.
const BASE64_PATTERN = /^[A-Za-z0-9+/]+=*$/;

/**
 * Validates a base64 string before injecting it into a data: URI src.
 *
 * Why: If `generatedImages` ever contains attacker-controlled data (e.g. from
 * a compromised API response), a crafted string could smuggle a non-image
 * MIME type (e.g. data:text/html,...) that executes scripts in some contexts.
 *
 * This guard ensures:
 * 1. The string is within a safe size bound (DoS prevention).
 * 2. The string contains only valid base64 characters (XSS prevention).
 *
 * @param {string} str - The raw base64 string from the API response.
 * @returns {string|null} - The validated string, or null if invalid.
 */
function validateBase64Image(str) {
  if (!str || typeof str !== "string") return null;

  // Guard 1: Length cap (each base64 char ≈ 0.75 bytes)
  if (str.length > MAX_BASE64_BYTES * (4 / 3)) return null;

  // Guard 2: Only valid base64 characters — rejects any embedded MIME types
  if (!BASE64_PATTERN.test(str)) return null;

  return str;
}

/**
 * Sanitizes a string before passing it as a prop to a child component.
 * Strips angle brackets and other characters that could cause downstream issues
 * if FloorplanEditor ever renders the label via innerHTML or a non-React path.
 *
 * @param {string} str
 * @returns {string}
 */
function sanitizePropString(str) {
  if (!str || typeof str !== "string") return "";
  return str.replace(/[<>"'`]/g, "");
}

// =========================================================
// COMPONENT
// =========================================================

const BlueprintCanvas = ({
  layoutData,
  setLayoutData,
  furniture,
  setFurniture,
  viewMode,
  generatedImages,
  promptText,
  calculateTotalArea,
}) => {

  // --- UI STATE ROUTER ---
  // We derive boolean flags from the single 'viewMode' string.
  const showEdit = viewMode === "edit";
  const showPreview = viewMode === "preview";
  const show3D = viewMode === "3d";

  // Sylphie (Colab) returns images, Rias (LLM) returns null.
  const showSylphieImages = showPreview && generatedImages !== null;
  const showRiasPreview = showPreview && generatedImages === null;
  const showEditor = showEdit || showRiasPreview;

  // --- SAFE DERIVED VALUES ---
  // Validate base64 strings once at the top. If invalid, they render as null
  // (image simply won't appear) instead of potentially executing injected content.
  const safeColorMap = validateBase64Image(generatedImages?.color_map);
  const safeFurnished = validateBase64Image(generatedImages?.furnished);

  // Sanitize the prompt excerpt used as a prop label.
  const safePlotLabel = promptText
    ? sanitizePropString(promptText.substring(0, 20))
    : "CUSTOM";
  const editorArea = useMemo(
    () => calculateTotalArea(layoutData),
    [calculateTotalArea, layoutData]
  );
  const [shouldMount3D, setShouldMount3D] = useState(show3D);

  useEffect(() => {
    if (show3D) {
      setShouldMount3D(true);
      return;
    }

    const idleId = window.setTimeout(() => {
      setShouldMount3D(true);
    }, 600);

    return () => window.clearTimeout(idleId);
  }, [show3D, layoutData]);

  // --- PANEL ARCHITECTURE (PERFORMANCE OPTIMIZATION) ---
  // All panels render simultaneously using CSS absolute positioning.
  // Opacity + pointer-events toggling avoids destroying/rebuilding the
  // heavy HTML5 Canvas on every view switch (preserves 60fps transitions).

  return (
    <div
      id="blueprint-container"
      style={{
        flex: 1,
        position: "relative",
        width: "100%",
        overflow: "hidden",
        backgroundColor: "#ffffff",
      }}
    >
      {/* 1. EDIT/PREVIEW PANEL: one canvas instance avoids double Konva render work. */}
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          width: "100%",
          height: "100%",
          opacity: showEditor ? 1 : 0,
          pointerEvents: showEditor ? "auto" : "none",
          zIndex: showEditor ? 10 : 1,
          transform: showEditor ? "translate3d(0, 0, 0)" : "translate3d(0, 8px, 0)",
          transition: "opacity 0.28s ease, transform 0.28s ease",
          display: "flex",
          flexDirection: "column",
          backgroundColor: showEdit ? "#ffffff" : "#f8fafc",
          willChange: "opacity, transform",
        }}
      >
        <FloorplanEditor
          layoutData={layoutData}
          setLayoutData={setLayoutData}
          furniture={furniture}
          setFurniture={setFurniture}
          readOnly={!showEdit}
          isEditing={showEdit}
          plotSizeDynamic={safePlotLabel}
          totalAreaSqFt={editorArea}
        />
      </div>

      {/* 2. 3D PANEL: Three.js rendering layer */}
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          width: "100%",
          height: "100%",
          opacity: show3D ? 1 : 0,
          pointerEvents: show3D ? "auto" : "none",
          zIndex: show3D ? 10 : 1,
          backgroundColor: "#ffffff",
          transform: show3D ? "translate3d(0, 0, 0)" : "translate3d(0, 8px, 0)",
          transition: "opacity 0.28s ease, transform 0.28s ease",
          willChange: "opacity, transform",
        }}
      >
        {shouldMount3D && <FloorPlan3D layoutData={layoutData} furnitureData={furniture} active={show3D} />}
      </div>

      {/* 3. SYLPHIE IMAGES PANEL: Renders validated Base64 Stable Diffusion outputs */}
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          width: "100%",
          height: "100%",
          opacity: showSylphieImages ? 1 : 0,
          pointerEvents: showSylphieImages ? "auto" : "none",
          zIndex: showSylphieImages ? 10 : 1,
          backgroundColor: "#f8fafc",
          display: "flex",
          flexDirection: "row",
          gap: "25px",
          justifyContent: "center",
          alignItems: "center",
          padding: "20px",
          transform: showSylphieImages ? "translate3d(0, 0, 0)" : "translate3d(0, 8px, 0)",
          transition: "opacity 0.28s ease, transform 0.28s ease",
          willChange: "opacity, transform",
        }}
      >
        {/* Only render if the base64 string passed validation */}
        {showSylphieImages && safeColorMap && (
          <div
            style={{
              flex: 1,
              height: "100%",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: "white",
              padding: "10px",
              borderRadius: "10px",
              boxShadow: "0 4px 8px rgba(0,0,0,0.1)",
            }}
          >
            <img
              src={`data:image/png;base64,${safeColorMap}`}
              style={{
                maxWidth: "100%",
                maxHeight: "100%",
                objectFit: "contain",
                borderRadius: "6px",
              }}
              alt="Zoned Map"
            />
          </div>
        )}

        {showSylphieImages && safeFurnished && (
          <div
            style={{
              flex: 1,
              height: "100%",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: "white",
              padding: "10px",
              borderRadius: "10px",
              boxShadow: "0 4px 8px rgba(0,0,0,0.1)",
            }}
          >
            <img
              src={`data:image/png;base64,${safeFurnished}`}
              style={{
                maxWidth: "100%",
                maxHeight: "100%",
                objectFit: "contain",
                borderRadius: "6px",
              }}
              alt="Furnished"
            />
          </div>
        )}
      </div>
    </div>
  );
};

export default BlueprintCanvas;
