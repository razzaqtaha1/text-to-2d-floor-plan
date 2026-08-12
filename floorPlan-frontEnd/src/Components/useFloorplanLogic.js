import { startTransition, useState, useEffect, useCallback } from "react";
import {
  generateFloorplanLLM,
  generateFloorplanModal,
  digitizeFloorplanImage,
  getMyFloorplans,
  manualSaveFloorplan,
} from "../API/api";

const DICTIONARY = [
  "architectural", "apartment", "bedroom", "bedrooms", "bathroom", "bathrooms",
  "kitchen", "living", "room", "modern", "minimalist", "luxury", "penthouse",
  "studio", "layout", "floorplan", "balcony", "garage", "garden", "with", "and",
];

const MAX_COORD_VALUE = 10000;

const isFiniteNumber = (val) => typeof val === 'number' && Number.isFinite(val);

const isValidPolygon = (polygon) => {
  if (!Array.isArray(polygon)) return false;
  if (polygon.length < 3 || polygon.length > 50) return false;
  return polygon.every(
    (pt) => Array.isArray(pt) && pt.length >= 2 && isFiniteNumber(pt[0]) && isFiniteNumber(pt[1])
  );
};

const centerLayoutData = (roomsArray) => {
  if (!roomsArray || !Array.isArray(roomsArray) || roomsArray.length === 0) return roomsArray;

  let minX = Infinity, minY = Infinity;
  const validRooms = [];

  roomsArray.forEach((r) => {
    if (!r || !r.polygon || !isValidPolygon(r.polygon)) return;
    validRooms.push(r);
    r.polygon.forEach(([x, y]) => {
      if (isFiniteNumber(x) && x < minX) minX = x;
      if (isFiniteNumber(y) && y < minY) minY = y;
    });
  });

  if (!isFiniteNumber(minX) || !isFiniteNumber(minY)) return validRooms;

  const offsetX = 50 - minX;
  const offsetY = 50 - minY;

  return validRooms.map((r) => ({
    ...r,
    room_name: typeof r.room_name === 'string' ? r.room_name.slice(0, 60) : "Room",
    polygon: r.polygon.map(([x, y]) => [
      Math.max(-MAX_COORD_VALUE, Math.min(MAX_COORD_VALUE, x + offsetX)),
      Math.max(-MAX_COORD_VALUE, Math.min(MAX_COORD_VALUE, y + offsetY)),
    ]),
  }));
};

const PX_PER_METER = 26.5;
const SQ_METER_TO_SQ_FT = 10.7639;

export const calculateTotalArea = (layout) => {
  if (!layout || !Array.isArray(layout) || layout.length === 0) return 0;
  let totalSqMeters = 0;
  layout.forEach((room) => {
    if (!room.polygon || !isValidPolygon(room.polygon)) return;
    let area = 0;
    for (let i = 0; i < room.polygon.length; i++) {
      const [x1, y1] = room.polygon[i];
      const [x2, y2] = room.polygon[(i + 1) % room.polygon.length];
      if (!isFiniteNumber(x1) || !isFiniteNumber(y1) || !isFiniteNumber(x2) || !isFiniteNumber(y2)) continue;
      area += x1 * y2 - x2 * y1;
    }
    totalSqMeters += Math.abs(area) / 2 / (PX_PER_METER * PX_PER_METER);
  });
  return Math.round(totalSqMeters * SQ_METER_TO_SQ_FT);
};

const safeGenerateId = (type) => `auto-${type}-${crypto.randomUUID()}`;

export const useFloorplanLogic = () => {
  const [layoutData, setLayoutData] = useState(null);
  const [generatedImages, setGeneratedImages] = useState(null);
  const [furniture, setFurniture] = useState([]);
  const [viewMode, setViewMode] = useState("preview");
  const [isLoading, setIsLoading] = useState(false);

  const [promptText, setPromptText] = useState("");
  const [suggestion, setSuggestion] = useState("");
  const [isListening, setIsListening] = useState(false);

  const [aiEngine, setAiEngine] = useState("llm");
  const [showModelMenu, setShowModelMenu] = useState(false);
  const [hinaDisabled, setHinaDisabled] = useState(true); // Killswitch: default OFF until health check passes
  const [historyList, setHistoryList] = useState([]);
  const [uiError, setUiError] = useState(null);
  const [uiSuccess, setUiSuccess] = useState(null);

  const fetchHistory = useCallback(async () => {
    try {
      const response = await getMyFloorplans();
      if (response && Array.isArray(response.data)) {
        setHistoryList(response.data);
      }
    } catch (_) {
      setHistoryList([]);
    }
  }, []);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  // ── Killswitch: check if Hina (Modal) engine is online ──────────
  // Uses sessionStorage cache to avoid hitting Modal on every page load
  // (each request spins up a T4 GPU and costs money!)
  useEffect(() => {
    const checkHinaStatus = async () => {
      const modalUrl = import.meta.env.VITE_MODAL_URL || "";
      if (!modalUrl) {
        setHinaDisabled(true);
        return;
      }

      // Check cache first — only hit Modal once per browser session
      const cached = sessionStorage.getItem("hina_status");
      if (cached === "active") { setHinaDisabled(false); return; }
      if (cached === "disabled") { setHinaDisabled(true); return; }

      try {
        const res = await fetch(`${modalUrl}/health`, { method: "GET" });
        const data = await res.json();
        if (data.engine_active === true) {
          setHinaDisabled(false);
          sessionStorage.setItem("hina_status", "active");
        } else {
          setHinaDisabled(true);
          sessionStorage.setItem("hina_status", "disabled");
          setAiEngine((prev) => prev === "modal" ? "llm" : prev);
        }
      } catch {
        setHinaDisabled(true);
        sessionStorage.setItem("hina_status", "disabled");
        setAiEngine((prev) => prev === "modal" ? "llm" : prev);
      }
    };
    checkHinaStatus();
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

  const handleSaveToCloud = useCallback(async () => {
    if (!layoutData) {
      setUiError("Generate a floorplan first before saving!");
      return;
    }

    const planName = promptText
      ? promptText.substring(0, 40) + "..."
      : `Custom Plan ${new Date().toLocaleTimeString()}`;

    try {
      await manualSaveFloorplan(planName, layoutData);
      setUiSuccess("Blueprint saved to Cloud!");
      fetchHistory();
    } catch (error) {
      const msg = typeof error?.message === 'string' ? error.message.slice(0, 200) : "Failed to save.";
      setUiError(msg);
    }
  }, [layoutData, promptText, fetchHistory]);

  const handleVoiceInput = useCallback(async () => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setUiError("Voice input not supported in this browser.");
      return;
    }

    try {
      // First request microphone permission
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach(track => track.stop());
      
      const recognition = new SpeechRecognition();
      recognition.lang = "en-US";
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;

      recognition.onstart = () => { 
        setIsListening(true); 
        setSuggestion(""); 
      };
      recognition.onresult = (event) => {
        const transcript = event.results[0][0].transcript;
        const safeTranscript = transcript.replace(/[^\x20-\x7E]/g, '').slice(0, 500);
        setPromptText((prev) => {
          const prefix = prev.endsWith(" ") || prev === "" ? "" : " ";
          return (prev + prefix + safeTranscript).slice(0, 500);
        });
      };
      recognition.onerror = (event) => {
        console.error("Speech recognition error:", event.error);
        setIsListening(false);
        if (event.error === "not-allowed") {
          setUiError("Microphone access denied. Please allow microphone access in browser settings.");
        }
      };
      recognition.onend = () => setIsListening(false);
      recognition.start();
    } catch (err) {
      console.error("Microphone permission error:", err);
      setUiError("Microphone access denied. Please allow microphone access.");
      setIsListening(false);
    }
  }, []);

  const handleTextChange = useCallback((e) => {
    const val = e.target.value.slice(0, 500);
    setPromptText(val);
    if (val === "" || val.endsWith(" ")) { setSuggestion(""); return; }
    const words = val.split(" ");
    const currentWord = words[words.length - 1];
    const match = DICTIONARY.find((w) => w.startsWith(currentWord.toLowerCase()));
    setSuggestion(match ? val + match.slice(currentWord.length) : "");
  }, []);

  const handleKeyDown = useCallback((e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleGenerate();
    } else if (e.key === "Tab" && suggestion) {
      e.preventDefault();
      setPromptText(suggestion + " ");
      setSuggestion("");
    }
  }, [suggestion]);

  const handleImageUpload = useCallback(async (event) => {
    const file = event.target.files && event.target.files[0];
    if (!file) return;
    setIsLoading(true);
    setLayoutData(null);
    setFurniture([]);
    try {
      const data = await digitizeFloorplanImage(file);
      if (data && Array.isArray(data.layout)) {
        startTransition(() => {
          setLayoutData(centerLayoutData(data.layout));
          setViewMode("edit");
        });
        await fetchHistory();
      }
    } catch (error) {
      const msg = typeof error?.message === 'string' ? error.message.slice(0, 200) : "AI failed to read the image.";
      setUiError(msg);
    } finally {
      setIsLoading(false);
      if (event.target) event.target.value = null;
    }
  }, [fetchHistory]);

  const handleGenerate = useCallback(async () => {
    if (!promptText.trim()) {
      setUiError("Please type a prompt first!");
      return;
    }
    setIsLoading(true);
    setSuggestion("");

    const isEditingExistingPlan = layoutData !== null;

    try {
      if (aiEngine === "llm") {
        // Show "processing" status while waiting for async job
        setSuggestion("Creating your floorplan...");
        
        const responseData = await generateFloorplanLLM(promptText, isEditingExistingPlan ? layoutData : null, 5, (status) => {
          if (status === 'pending') {
            setSuggestion("AI is thinking...");
          } else if (status === 'completed') {
            setSuggestion("Finalizing...");
          }
        });
        const rawLayout = responseData?.layout || responseData;
        const newLayout = Array.isArray(rawLayout) ? centerLayoutData(rawLayout) : null;

        if (newLayout) {
          startTransition(() => {
            setLayoutData(newLayout);

            if (responseData.items && Array.isArray(responseData.items)) {
              const autoFurniture = responseData.items.slice(0, 50).map((item) => ({
                id: safeGenerateId(item.type),
                type: typeof item.type === 'string' ? item.type : 'table',
                x: isFiniteNumber(item.x) ? item.x : 0,
                y: isFiniteNumber(item.y) ? item.y : 0,
                rotation: isFiniteNumber(item.rotation) ? item.rotation : 0,
                width: item.type === "door" ? 25 : 40,
                height: item.type === "door" ? 25 : 8,
              }));
              if (isEditingExistingPlan) {
                setFurniture((prev) => [...prev, ...autoFurniture]);
              } else {
                setFurniture(autoFurniture);
              }
            } else if (!isEditingExistingPlan) {
              setFurniture([]);
            }

            setGeneratedImages(null);
            setViewMode("preview");
          });
        }

      } else {
        setLayoutData(null);
        setGeneratedImages(null);
        setFurniture([]);

        const modalData = await generateFloorplanModal(promptText);

        // ── Killswitch: catch "disabled" response from Modal ──────
        if (modalData?.status === "disabled") {
          setHinaDisabled(true);
          setAiEngine("llm");
          setUiError(modalData.message || "Hina engine is offline. Switched to Rias.");
          return;
        }
        if (modalData?.status === "error") {
          setUiError(modalData.message || "Generation failed.");
          return;
        }

        if (modalData?.layout && Array.isArray(modalData.layout)) {
          startTransition(() => {
            setLayoutData(centerLayoutData(modalData.layout));
          });
        }
        if (modalData?.images) {
          setGeneratedImages(modalData.images);
        }
        if (modalData?.items && Array.isArray(modalData.items)) {
          const autoFurniture = modalData.items.slice(0, 50).map((item) => ({
            id: safeGenerateId(item.type),
            type: typeof item.type === 'string' ? item.type : 'table',
            x: isFiniteNumber(item.x) ? item.x : 0,
            y: isFiniteNumber(item.y) ? item.y : 0,
            rotation: isFiniteNumber(item.rotation) ? item.rotation : 0,
            width: item.type === "door" ? 25 : 40,
            height: item.type === "door" ? 25 : 8,
          }));
          setFurniture(autoFurniture);
        }
        setViewMode("preview");
      }
      await fetchHistory();
    } catch (error) {
      const msg = typeof error?.message === 'string' ? error.message.slice(0, 200) : "Failed to generate floorplan.";
      setUiError(msg);
    } finally {
      setIsLoading(false);
      setPromptText("");
      setSuggestion("");
    }
  }, [promptText, layoutData, aiEngine, fetchHistory]);

  return {
    layoutData, setLayoutData, generatedImages, furniture, setFurniture,
    viewMode, setViewMode, isLoading, promptText, setPromptText,
    suggestion, setSuggestion, isListening, aiEngine, setAiEngine,
    showModelMenu, setShowModelMenu, hinaDisabled, historyList, fetchHistory,
    handleSaveToCloud, handleVoiceInput, handleTextChange, handleKeyDown,
    handleImageUpload, handleGenerate,
    uiError, uiSuccess,
  };
};
