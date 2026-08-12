import React, { startTransition, useEffect, useState } from "react";
import "./MainPage.css";
import { useFloorplanLogic, calculateTotalArea } from "./useFloorplanLogic";
import { useAuth } from "../AuthContext";
import HistorySidebar from "./HistorySidebar";
import EmptyState from "./EmptyState";
import LoadingScreen from "./LoadingScreen";
import TopToolBar from "./TopToolbar";
import BlueprintCanvas from "./BlueprintCanvas";

const MainPage = () => {
  const { isAuthenticated, loading } = useAuth();
  const [showCurtain, setShowCurtain] = useState(false);
  const [authChecked, setAuthChecked] = useState(false);
  const [renderedLayoutData, setRenderedLayoutData] = useState(null);
  const [showPlanOverlay, setShowPlanOverlay] = useState(false);

  useEffect(() => {
    if (!loading && !isAuthenticated) {
      // Don't redirect - just show auth required
      return;
    }
    if (!loading && isAuthenticated) {
      setAuthChecked(true);
    }
  }, [loading, isAuthenticated]);

  useEffect(() => {
    const handlePageShow = (event) => {
      if (event.persisted || document.visibilityState === 'visible') {
        // Don't redirect - just let auth context handle it
      }
    };
    window.addEventListener('pageshow', handlePageShow);
    return () => {
      window.removeEventListener('pageshow', handlePageShow);
    };
  }, []);

  const {
    layoutData, setLayoutData, generatedImages, furniture, setFurniture,
    viewMode, setViewMode, isLoading, promptText, setPromptText,
    suggestion, isListening, aiEngine, setAiEngine,
    showModelMenu, setShowModelMenu, hinaDisabled, historyList, fetchHistory,
    handleSaveToCloud, handleVoiceInput, handleTextChange, handleKeyDown,
    handleImageUpload, handleGenerate, uiError, uiSuccess,
  } = useFloorplanLogic();

  useEffect(() => {
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "auto";
      document.documentElement.style.overflow = "auto";
    };
  }, []);

  useEffect(() => {
    if (!authChecked) return;
    if (typeof fetchHistory === 'function') {
      fetchHistory();
    }
  }, [authChecked]);

  useEffect(() => {
    if (!layoutData) {
      setShowPlanOverlay(false);
      setRenderedLayoutData(null);
      return;
    }

    setShowPlanOverlay(isLoading);
    setRenderedLayoutData(layoutData);

    let secondFrame = 0;
    let revealTimer = 0;
    const firstFrame = window.requestAnimationFrame(() => {
      secondFrame = window.requestAnimationFrame(() => {
        revealTimer = window.setTimeout(() => {
          setShowPlanOverlay(false);
        }, 140);
      });
    });

    return () => {
      window.cancelAnimationFrame(firstFrame);
      if (secondFrame) window.cancelAnimationFrame(secondFrame);
      if (revealTimer) window.clearTimeout(revealTimer);
    };
  }, [layoutData, isLoading]);

  const promptProps = {
    promptText, setPromptText, suggestion, handleTextChange,
    handleKeyDown, handleGenerate, handleVoiceInput, handleImageUpload,
    isListening, aiEngine, setAiEngine, showModelMenu, setShowModelMenu, hinaDisabled,
  };

  const transitionTo = (actionCallback) => {
    if (showCurtain) return;
    setShowCurtain(true);
    setTimeout(() => {
      actionCallback();
      setTimeout(() => {
        setShowCurtain(false);
      }, 50);
    }, 200);
  };

  const handleLoadPlan = (planData) => {
    transitionTo(() => {
      startTransition(() => {
        setLayoutData(Array.isArray(planData) ? planData : null);
        setFurniture([]);
        setViewMode("preview");
      });
    });
  };

  const handleNewChat = () => {
    transitionTo(() => {
      startTransition(() => {
        setRenderedLayoutData(null);
        setLayoutData(null);
        setFurniture([]);
        setPromptText("");
        setViewMode("preview");
      });
    });
  };

  return (
    <div className="main-page-container">
      {(uiError || uiSuccess) && (
        <div style={{
          position: 'fixed',
          top: 12,
          left: '50%',
          transform: 'translateX(-50%)',
          zIndex: 10000,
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

      <HistorySidebar
        history={historyList}
        onLoadPlan={handleLoadPlan}
        onHistoryChange={fetchHistory}
        onNewChat={handleNewChat}
      />

      <div className="main-content-wrapper" style={{ position: "relative", backgroundColor: "#f1f5f9" }}>
        <div className={`content-transition ${showCurtain ? 'is-fading' : ''}`}>
          {!renderedLayoutData && isLoading ? (
            <div className="fade-in-mount">
              <LoadingScreen />
            </div>
          ) : !renderedLayoutData ? (
            <div className="fade-in-mount">
              <EmptyState {...promptProps} />
            </div>
          ) : (
            <div className="fade-in-mount plan-surface">
              <TopToolBar
                {...promptProps}
                handleSaveToCloud={handleSaveToCloud}
                viewMode={viewMode}
                setViewMode={setViewMode}
              />
              <div style={{ 
                display: "flex", 
                flex: 1, 
                opacity: isLoading ? 0.4 : 1, 
                pointerEvents: isLoading ? "none" : "auto", 
                transition: "opacity 0.3s ease-in-out" 
              }}>
                <BlueprintCanvas
                  layoutData={renderedLayoutData}
                  setLayoutData={setLayoutData}
                  furniture={furniture}
                  setFurniture={setFurniture}
                  viewMode={viewMode}
                  generatedImages={generatedImages}
                  promptText={promptText}
                  calculateTotalArea={calculateTotalArea}
                />
              </div>
              <div className={`plan-loading-overlay ${showPlanOverlay ? 'is-visible' : ''}`}>
                <LoadingScreen />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default MainPage;
