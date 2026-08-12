import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Stage, Layer, Line, Circle, Text, Group, Rect, Transformer } from 'react-konva';
import { jsPDF } from 'jspdf';
import './FloorplanEditor.css';

const PX_PER_METER = 26.5;
const SQ_METER_TO_SQ_FT = 10.7639;
const SQ_FT_PER_MARLA = 225;
const PLOT_DIMENSIONS = { 5: { width: 25, height: 45 }, 10: { width: 35, height: 65 } };

const MAX_ROOMS = 50;
const MAX_FURNITURE = 200;
const MAX_POLYGON_POINTS = 50;
const MAX_NAME_LENGTH = 60;

const VALID_FURNITURE_TYPES = new Set([
  'bed', 'sofa', 'table', 'chair', 'wardrobe', 'tv', 'plant', 'rug',
  'stove', 'fridge', 'toilet', 'tub', 'sink', 'door', 'window', 'stairs'
]);

const FURNITURE_DEFAULTS = {
  bed: { width: 40, height: 55 },
  sofa: { width: 55, height: 25 },
  table: { width: 35, height: 35 },
  chair: { width: 16, height: 16 },
  wardrobe: { width: 55, height: 18 },
  tv: { width: 35, height: 10 },
  plant: { width: 18, height: 18 },
  rug: { width: 65, height: 45 },
  stove: { width: 22, height: 22 },
  fridge: { width: 22, height: 22 },
  toilet: { width: 18, height: 25 },
  tub: { width: 50, height: 22 },
  sink: { width: 22, height: 16 },
  door: { width: 25, height: 25 },
  window: { width: 40, height: 8 },
  stairs: { width: 30, height: 60 },
};

function isFiniteNumber(val) {
  return typeof val === 'number' && Number.isFinite(val);
}

function sanitiseName(name) {
  if (typeof name !== 'string') return 'ROOM';
  return name.replace(/[^\x20-\x7E]/g, '').slice(0, MAX_NAME_LENGTH).toUpperCase() || 'ROOM';
}

function isValidPolygon(polygon) {
  if (!Array.isArray(polygon)) return false;
  if (polygon.length < 3 || polygon.length > MAX_POLYGON_POINTS) return false;
  return polygon.every(
    (pt) =>
      Array.isArray(pt) &&
      pt.length === 2 &&
      isFiniteNumber(pt[0]) &&
      isFiniteNumber(pt[1])
  );
}

function sanitiseLayoutData(data) {
  if (!Array.isArray(data)) return [];
  const seen = new Set();
  return data
    .filter((r) => {
      if (!r || typeof r !== 'object') return false;
      if (seen.has(r)) return false;
      seen.add(r);
      if (typeof r.room_name !== 'string') return false;
      if (!isValidPolygon(r.polygon)) return false;
      return true;
    })
    .slice(0, MAX_ROOMS)
    .map((r) => ({
      room_name: sanitiseName(r.room_name),
      polygon: r.polygon.map(([x, y]) => [
        Math.max(-5000, Math.min(5000, x)),
        Math.max(-5000, Math.min(5000, y)),
      ]),
    }));
}

function isValidFurnitureItem(item) {
  if (!item || typeof item !== 'object') return false;
  const { id, type, x, y, width, height, rotation = 0 } = item;
  if (typeof id !== 'string' || !id.startsWith('furn-')) return false;
  if (!VALID_FURNITURE_TYPES.has(type)) return false;
  if (!isFiniteNumber(x) || !isFiniteNumber(y)) return false;
  if (!isFiniteNumber(width) || !isFiniteNumber(height)) return false;
  if (!isFiniteNumber(rotation)) return false;
  if (width <= 0 || height <= 0 || width > 500 || height > 500) return false;
  if (Math.abs(x) > 5000 || Math.abs(y) > 5000) return false;
  return true;
}

function sanitiseFurniture(data) {
  if (!Array.isArray(data)) return [];
  const seen = new Set();
  return data
    .filter((item) => {
      if (!isValidFurnitureItem(item)) return false;
      if (seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    })
    .slice(0, MAX_FURNITURE)
    .map(({ id, type, x, y, width, height, rotation = 0 }) => ({
      id,
      type,
      x: Math.max(-5000, Math.min(5000, x)),
      y: Math.max(-5000, Math.min(5000, y)),
      width: Math.max(1, Math.min(500, width)),
      height: Math.max(1, Math.min(500, height)),
      rotation: ((rotation % 360) + 360) % 360,
    }));
}

const BlueprintGrid = ({ width, height, isEditing }) => {
  if (!isEditing) return null;
  const gridSize = 30;
  const lines = [];
  for (let i = 0; i <= width / gridSize; i++) {
    const isMajor = i % 5 === 0;
    lines.push(<Line key={`v${i}`} points={[i * gridSize, 0, i * gridSize, height]} stroke="#e2e8f0" strokeWidth={isMajor ? 1.5 : 0.5} listening={false} />);
  }
  for (let j = 0; j <= height / gridSize; j++) {
    const isMajor = j % 5 === 0;
    lines.push(<Line key={`h${j}`} points={[0, j * gridSize, width, j * gridSize]} stroke="#e2e8f0" strokeWidth={isMajor ? 1.5 : 0.5} listening={false} />);
  }
  return <Group>{lines}</Group>;
};

const EdgeRulers = ({ width, height, isEditing }) => {
  if (!isEditing) return null;
  const ticks = [];
  const spacing = 50;
  ticks.push(<Rect key="top-bg" x={0} y={0} width={width} height={20} fill="#f8fafc" stroke="#cbd5e1" strokeWidth={1} listening={false} />);
  for (let i = 0; i < width / spacing; i++) {
    ticks.push(<Line key={`t-tick-${i}`} points={[i * spacing, 15, i * spacing, 20]} stroke="#64748b" strokeWidth={1} listening={false} />);
    if (i % 2 === 0 && i > 0) ticks.push(<Text key={`t-txt-${i}`} x={i * spacing - 5} y={3} text={`${i * 2}`} fontSize={9} fill="#475569" listening={false} />);
  }
  ticks.push(<Rect key="left-bg" x={0} y={0} width={20} height={height} fill="#f8fafc" stroke="#cbd5e1" strokeWidth={1} listening={false} />);
  for (let j = 0; j < height / spacing; j++) {
    ticks.push(<Line key={`l-tick-${j}`} points={[15, j * spacing, 20, j * spacing]} stroke="#64748b" strokeWidth={1} listening={false} />);
    if (j % 2 === 0 && j > 0) ticks.push(<Text key={`l-txt-${j}`} x={4} y={j * spacing - 4} text={`${j * 2}`} fontSize={9} fill="#475569" listening={false} />);
  }
  return <Group>{ticks}</Group>;
};

const FurnitureItem = ({ shapeProps, isSelected, onSelect, onChange, isBlueprint, layerX, layerY, displayScale, activeBnd, moveAllMode }) => {
  const shapeRef = useRef();
  const trRef = useRef();

  useEffect(() => {
    if (isSelected && !isBlueprint) {
      trRef.current.nodes([shapeRef.current]);
      trRef.current.getLayer().batchDraw();
    }
  }, [isSelected, isBlueprint]);

  const safeWidth = Math.max(1, shapeProps.width || 10);
  const safeHeight = Math.max(1, shapeProps.height || 10);

  const sColor = (defaultColor) => isBlueprint ? '#000000' : defaultColor;
  const fColor = (defaultColor) => isBlueprint ? '#ffffff' : defaultColor;
  const tColor = (defaultColor) => isBlueprint ? '#000000' : defaultColor;

  return (
    <React.Fragment>
      <Group
        onClick={onSelect} onTap={onSelect}
        ref={shapeRef} {...shapeProps}
        draggable={!isBlueprint && !moveAllMode}
        dragBoundFunc={(pos) => {
          if (!activeBnd || !displayScale) return pos;
          let dx = (pos.x - layerX) / displayScale;
          let dy = (pos.y - layerY) / displayScale;
          if (dx < activeBnd.x) dx = activeBnd.x;
          if (dx + safeWidth > activeBnd.x + activeBnd.w) dx = activeBnd.x + activeBnd.w - safeWidth;
          if (dy < activeBnd.y) dy = activeBnd.y;
          if (dy + safeHeight > activeBnd.y + activeBnd.h) dy = activeBnd.y + activeBnd.h - safeHeight;
          return { x: layerX + dx * displayScale, y: layerY + dy * displayScale };
        }}
        onDragEnd={(e) => onChange({ ...shapeProps, x: e.target.x(), y: e.target.y() })}
        onTransformEnd={(e) => {
          const node = shapeRef.current;
          const scaleX = node.scaleX(); const scaleY = node.scaleY();
          node.scaleX(1); node.scaleY(1);
          onChange({
            ...shapeProps,
            x: node.x(), y: node.y(), rotation: node.rotation(),
            width: Math.max(10, node.width() * scaleX), height: Math.max(10, node.height() * scaleY),
          });
        }}
      >
        {shapeProps.type === 'stairs' && (
          <Group>
            <Rect width={safeWidth} height={safeHeight} fill={fColor("#f5f5f5")} stroke={sColor("#9e9e9e")} strokeWidth={1.5} />
            {[1, 2, 3, 4, 5, 6, 7].map(i => (
              <Line key={i} points={[0, i * (safeHeight / 8), safeWidth, i * (safeHeight / 8)]} stroke={sColor("#9e9e9e")} strokeWidth={1} />
            ))}
            <Line points={[safeWidth / 2, safeHeight * 0.8, safeWidth / 2, safeHeight * 0.2]} stroke={sColor("#e74c3c")} strokeWidth={1.5} dash={isBlueprint ? [] : [4, 2]} />
            <Line points={[safeWidth / 2 - 4, safeHeight * 0.2 + 4, safeWidth / 2, safeHeight * 0.2, safeWidth / 2 + 4, safeHeight * 0.2 + 4]} stroke={sColor("#e74c3c")} strokeWidth={1.5} />
            <Text x={0} y={safeHeight - 12} text="UP" fontSize={9} fontStyle="bold" fill={tColor("#e74c3c")} width={safeWidth} align="center" />
          </Group>
        )}
        {shapeProps.type === 'bed' && (
          <>
            <Rect width={safeWidth} height={safeHeight} fill={fColor("#e1f5fe")} stroke={sColor("#0288d1")} strokeWidth={1.5} cornerRadius={4} />
            <Rect x={3} y={3} width={safeWidth - 6} height={12} fill={fColor("#b3e5fc")} stroke={sColor("#0288d1")} strokeWidth={1.5} cornerRadius={2} />
            <Text x={0} y={safeHeight / 2 - 5} text="BED" fontSize={9} fill={tColor("#0288d1")} width={safeWidth} align="center" />
          </>
        )}
        {shapeProps.type === 'sofa' && (
          <>
            <Rect width={safeWidth} height={safeHeight} fill={fColor("#fff3e0")} stroke={sColor("#f57c00")} strokeWidth={1.5} cornerRadius={3} />
            <Rect x={0} y={0} width={safeWidth} height={8} fill={fColor("#ffe0b2")} stroke={sColor("#f57c00")} strokeWidth={1.5} cornerRadius={2} />
            <Text x={0} y={safeHeight / 2 - 4} text="SOFA" fontSize={9} fill={tColor("#f57c00")} width={safeWidth} align="center" />
          </>
        )}
        {shapeProps.type === 'table' && (
          <>
            <Circle x={safeWidth / 2} y={safeWidth / 2} radius={safeWidth / 2} fill={fColor("#efebe9")} stroke={sColor("#5d4037")} strokeWidth={1.5} />
            <Text x={0} y={safeWidth / 2 - 4} text="TABLE" fontSize={8} fill={tColor("#5d4037")} width={safeWidth} align="center" />
          </>
        )}
        {shapeProps.type === 'chair' && (
          <>
            <Rect width={safeWidth} height={safeHeight} fill={fColor("#d7ccc8")} stroke={sColor("#795548")} strokeWidth={1.5} cornerRadius={3} />
            <Rect x={0} y={0} width={safeWidth} height={5} fill={sColor("#8d6e63")} cornerRadius={2} />
          </>
        )}
        {shapeProps.type === 'wardrobe' && (
          <>
            <Rect width={safeWidth} height={safeHeight} fill={fColor("#a1887f")} stroke={sColor("#4e342e")} strokeWidth={1.5} />
            <Line points={[safeWidth / 2, 0, safeWidth / 2, safeHeight]} stroke={sColor("#4e342e")} strokeWidth={1.5} />
          </>
        )}
        {shapeProps.type === 'tv' && (
          <>
            <Rect width={safeWidth} height={safeHeight} fill={isBlueprint ? "#fff" : "#424242"} stroke={isBlueprint ? "#000" : "transparent"} strokeWidth={1.5} cornerRadius={2} />
            <Rect x={1} y={1} width={safeWidth - 2} height={safeHeight - 2} fill={isBlueprint ? "#fff" : "#212121"} stroke={isBlueprint ? "#000" : "transparent"} />
            <Text x={0} y={safeHeight / 2 - 3} text="TV" fontSize={7} fill={tColor("#fff")} width={safeWidth} align="center" />
          </>
        )}
        {shapeProps.type === 'plant' && (
          <>
            <Circle x={safeWidth / 2} y={safeWidth / 2} radius={safeWidth / 2} fill={fColor("#81c784")} stroke={sColor("#388e3c")} strokeWidth={1.5} />
            <Circle x={safeWidth / 2} y={safeWidth / 2} radius={safeWidth / 4} fill={sColor("#4caf50")} />
          </>
        )}
        {shapeProps.type === 'rug' && (
          <Rect width={safeWidth} height={safeHeight} fill={isBlueprint ? "transparent" : "#f48fb1"} opacity={isBlueprint ? 1 : 0.4} stroke={sColor("#d81b60")} strokeWidth={1.5} dash={[4, 4]} cornerRadius={4} />
        )}
        {shapeProps.type === 'stove' && (
          <>
            <Rect width={safeWidth} height={safeHeight} fill={fColor("#eceff1")} stroke={sColor("#90a4ae")} strokeWidth={1.5} />
            <Circle x={6} y={6} radius={2.5} fill={sColor("#ff8a65")} />
            <Circle x={safeWidth - 6} y={6} radius={2.5} fill={sColor("#ff8a65")} />
            <Circle x={6} y={safeHeight - 6} radius={2.5} fill={sColor("#ff8a65")} />
            <Circle x={safeWidth - 6} y={safeHeight - 6} radius={2.5} fill={sColor("#ff8a65")} />
          </>
        )}
        {shapeProps.type === 'fridge' && (
          <>
            <Rect width={safeWidth} height={safeHeight} fill={fColor("#cfd8dc")} stroke={sColor("#78909c")} strokeWidth={1.5} />
            <Line points={[safeWidth - 4, 4, safeWidth - 4, safeHeight / 2]} stroke={sColor("#b0bec5")} strokeWidth={1.5} cornerRadius={2} />
          </>
        )}
        {shapeProps.type === 'toilet' && (
          <>
            <Rect width={safeWidth} height={10} fill={fColor("#f5f5f5")} stroke={sColor("#9e9e9e")} strokeWidth={1.5} cornerRadius={2} />
            <Circle x={safeWidth / 2} y={18} radius={9} fill={fColor("#ffffff")} stroke={sColor("#9e9e9e")} strokeWidth={1.5} />
          </>
        )}
        {shapeProps.type === 'tub' && (
          <>
            <Rect width={safeWidth} height={safeHeight} fill={fColor("#ffffff")} stroke={sColor("#81d4fa")} strokeWidth={1.5} cornerRadius={4} />
            <Rect x={3} y={3} width={safeWidth - 6} height={safeHeight - 6} fill={fColor("#e1f5fe")} stroke={sColor("#81d4fa")} strokeWidth={1} cornerRadius={6} />
          </>
        )}
        {shapeProps.type === 'sink' && (
          <>
            <Rect width={safeWidth} height={safeHeight} fill={fColor("#ffffff")} stroke={sColor("#90caf9")} strokeWidth={1.5} cornerRadius={2} />
            <Circle x={safeWidth / 2} y={safeHeight / 2} radius={6} fill={fColor("#e1f5fe")} stroke={sColor("#90caf9")} strokeWidth={1} />
          </>
        )}
        {shapeProps.type === 'door' && (
          <Group>
            {/* Transparent rect to ensure the entire bounding box catches mouse clicks/drags */}
            <Rect width={safeWidth} height={safeHeight} fill="transparent" />
            <Rect x={-2} y={safeHeight - 4} width={safeWidth + 4} height={8} fill={isBlueprint ? "#ffffff" : "#ffffff"} />
            <Line points={[0, safeHeight, 0, 0]} stroke={sColor("#000000")} strokeWidth={2} />
            <Line points={[0, 0, safeWidth * 0.7, safeHeight * 0.3, safeWidth, safeHeight]} tension={0.5} stroke={sColor("#888")} strokeWidth={1.5} dash={isBlueprint ? [] : [4, 4]} />
          </Group>
        )}
        {shapeProps.type === 'window' && (
          <Group>
            <Rect x={-2} y={-2} width={safeWidth + 4} height={10} fill={isBlueprint ? "#ffffff" : "#ffffff"} />
            <Rect width={safeWidth} height={6} fill={fColor("#e1f5fe")} stroke={sColor("#0288d1")} strokeWidth={1.5} cornerRadius={2} />
            <Line points={[0, 3, safeWidth, 3]} stroke={sColor("#0288d1")} strokeWidth={1} />
          </Group>
        )}
        {isSelected && !isBlueprint && (
          <Group x={safeWidth / 2} y={safeHeight / 2}>
            <Circle radius={12} fill="#007bff" opacity={0.8} />
            <Text text="+" fill="white" x={-4} y={-6} fontSize={14} fontStyle="bold" />
          </Group>
        )}
      </Group>

      {isSelected && !isBlueprint && (
        <Transformer 
          ref={trRef} 
          padding={8}
          rotationSnaps={[]}
          rotationSnapTolerance={0}
          boundBoxFunc={(oldBox, newBox) => {
            if (newBox.width < 10 || newBox.height < 10) return oldBox;
            return newBox;
          }} 
        />
      )}
    </React.Fragment>
  );
};

const FloorplanEditor = ({ layoutData, setLayoutData, furniture = [], setFurniture, readOnly = false, plotSizeDynamic = "CUSTOM", isEditing = true }) => {
  const [rooms, setRooms] = useState([]);
  const [selectedRoom, setSelectedRoom] = useState(null);
  const [selectedFurnitureId, setSelectedFurnitureId] = useState(null);
  const [showFurnitureMenu, setShowFurnitureMenu] = useState(true);
  const [showActionsMenu, setShowActionsMenu] = useState(true);
  const [isLayoutLocked, setIsLayoutLocked] = useState(false);
  const [plotLimit, setPlotLimit] = useState(0);
  const [totalAreaSqFt, setTotalAreaSqFt] = useState(0);
  const [moveAllMode, setMoveAllMode] = useState(false);
  const [uiError, setUiError] = useState(null);
  const isStatic = readOnly;

  const stageContainerRef = useRef(null);
  const stageRef = useRef(null);
  const exportStageRef = useRef(null);
  const [stageDims, setStageDims] = useState({ width: 700, height: 550 });

  useEffect(() => {
    const container = stageContainerRef.current;
    if (!container) return;
    let active = true;
    const resizeObserver = new ResizeObserver((entries) => {
      window.requestAnimationFrame(() => {
        if (!active || !entries || !entries.length) return;
        setStageDims({ width: entries[0].contentRect.width, height: entries[0].contentRect.height });
      });
    });
    resizeObserver.observe(container);
    return () => { active = false; resizeObserver.disconnect(); };
  }, []);

  let layoutMaxX = 700;
  let layoutMaxY = 550;
  rooms.forEach(r => {
    if (r.polygon) {
      r.polygon.forEach(([x, y]) => {
        if (x > layoutMaxX) layoutMaxX = x;
        if (y > layoutMaxY) layoutMaxY = y;
      });
    }
  });

  const CANVAS_W = Math.max(700, layoutMaxX + 50);
  const CANVAS_H = Math.max(550, layoutMaxY + 50);
  const baseScale = plotLimit === 5 ? 1.25 : 1.0;
  const scaleX = stageDims.width / CANVAS_W;
  const scaleY = stageDims.height / CANVAS_H;
  const responsiveScale = Math.min(scaleX, scaleY) * 0.95;
  const displayScale = baseScale * responsiveScale;
  const layerX = (stageDims.width - (CANVAS_W * displayScale)) / 2;
  const layerY = (stageDims.height - (CANVAS_H * displayScale)) / 2;

  const getBoundaryCoords = (limit) => {
    if (!limit) return { x: 0, y: 0, w: 0, h: 0 };
    const targetW = PLOT_DIMENSIONS[limit].width * (PX_PER_METER / 3.28);
    const targetH = PLOT_DIMENSIONS[limit].height * (PX_PER_METER / 3.28);
    return { x: (CANVAS_W - targetW) / 2, y: (CANVAS_H - targetH) / 2, w: targetW, h: targetH };
  };

  const bndCoords = plotLimit > 0 ? getBoundaryCoords(plotLimit) : null;
  const activeBnd = (plotLimit > 0 && bndCoords) ? bndCoords : { x: 0, y: 0, w: CANVAS_W, h: CANVAS_H };

  const safeLayoutData = useMemo(() => sanitiseLayoutData(layoutData), [layoutData]);
  const safeFurniture = useMemo(() => sanitiseFurniture(furniture), [furniture]);

  useEffect(() => {
    setRooms(safeLayoutData);
  }, [safeLayoutData]);

  const updateRooms = (newRoomsArray) => {
    const sanitized = Array.isArray(newRoomsArray) ? newRoomsArray : [];
    setRooms(sanitized);
    if (setLayoutData) setLayoutData(sanitized);
  };

  useEffect(() => {
    let totalSqMeters = 0;
    rooms.forEach(room => {
      let area = 0;
      for (let i = 0; i < room.polygon.length; i++) {
        const [x1, y1] = room.polygon[i];
        const [x2, y2] = room.polygon[(i + 1) % room.polygon.length];
        if (!isFiniteNumber(x1) || !isFiniteNumber(y1) || !isFiniteNumber(x2) || !isFiniteNumber(y2)) continue;
        area += (x1 * y2) - (x2 * y1);
      }
      totalSqMeters += (Math.abs(area) / 2) / (PX_PER_METER * PX_PER_METER);
    });
    setTotalAreaSqFt(Math.round(totalSqMeters * SQ_METER_TO_SQ_FT));
  }, [rooms]);

  const autoFitToPlot = (limit, currentRooms) => {
    if (!limit || currentRooms.length === 0) return currentRooms;
    const bnd = getBoundaryCoords(limit);
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    currentRooms.forEach(r => r.polygon.forEach(([x, y]) => {
      if (!isFiniteNumber(x) || !isFiniteNumber(y)) return;
      if (x < minX) minX = x; if (y < minY) minY = y;
      if (x > maxX) maxX = x; if (y > maxY) maxY = y;
    }));
    const curW = maxX - minX, curH = maxY - minY;
    if (!isFiniteNumber(curW) || !isFiniteNumber(curH) || curW === 0 || curH === 0) return currentRooms;
    const scale = Math.min((bnd.w - 30) / curW, (bnd.h - 30) / curH, 1);
    if (!isFiniteNumber(scale) || scale <= 0) return currentRooms;
    return currentRooms.map(r => ({
      ...Object.assign(Object.create(null), r),
      polygon: r.polygon.map(([x, y]) => [
        Math.max(-5000, Math.min(5000, ((x - minX) * scale) + bnd.x + 15)),
        Math.max(-5000, Math.min(5000, ((y - minY) * scale) + bnd.y + 15)),
      ])
    }));
  };

  const handleMoveAllDragEnd = (e) => {
    if (e.target.name() !== 'entire-layout-group') return;
    const dx = e.target.x();
    const dy = e.target.y();
    e.target.position({ x: 0, y: 0 });
    updateRooms(rooms.map(r => ({
      ...Object.assign(Object.create(null), r),
      polygon: r.polygon.map(pt => [
        Math.max(-5000, Math.min(5000, pt[0] + dx)),
        Math.max(-5000, Math.min(5000, pt[1] + dy)),
      ])
    })));
    if (safeFurniture.length > 0) {
      setFurniture(safeFurniture.map(f => ({
        ...f,
        x: Math.max(-5000, Math.min(5000, f.x + dx)),
        y: Math.max(-5000, Math.min(5000, f.y + dy)),
      })));
    }
  };

  const handlePlotLimitChange = (e) => {
    const newLimit = Number(e.target.value);
    if (!isFiniteNumber(newLimit) || newLimit < 0 || newLimit > 100) return;
    setPlotLimit(newLimit);
    if (newLimit > 0) updateRooms(autoFitToPlot(newLimit, rooms));
  };

  const handleRename = (v) => {
    if (selectedRoom === null || selectedRoom >= rooms.length) return;
    const safe = sanitiseName(v);
    updateRooms(rooms.map((r, i) =>
      i === selectedRoom
        ? { ...Object.assign(Object.create(null), r), room_name: safe }
        : r
    ));
  };

  const handleLineDblClick = (roomIndex, e) => {
    if (isLayoutLocked || isStatic || moveAllMode) return;
    e.cancelBubble = true;
    const stagePos = e.target.getStage().getPointerPosition();
    const x = (stagePos.x - layerX) / displayScale;
    const y = (stagePos.y - layerY) / displayScale;

    const room = rooms[roomIndex];
    if (!room || !room.polygon) return;
    let minDist = Infinity, insertIdx = -1;
    for (let i = 0; i < room.polygon.length; i++) {
      const p1 = room.polygon[i], p2 = room.polygon[(i + 1) % room.polygon.length];
      if (!isFiniteNumber(p1[0]) || !isFiniteNumber(p1[1]) || !isFiniteNumber(p2[0]) || !isFiniteNumber(p2[1])) continue;
      const l2 = (p1[0] - p2[0]) ** 2 + (p1[1] - p2[1]) ** 2;
      let t = Math.max(0, Math.min(1, l2 > 0 ? ((x - p1[0]) * (p2[0] - p1[0]) + (y - p1[1]) * (p2[1] - p1[1])) / l2 : 0));
      const dist = Math.hypot(x - (p1[0] + t * (p2[0] - p1[0])), y - (p1[1] + t * (p2[1] - p1[1])));
      if (dist < minDist) { minDist = dist; insertIdx = i + 1; }
    }
    if (insertIdx !== -1 && room.polygon.length < MAX_POLYGON_POINTS) {
      const newPoly = [...room.polygon]; newPoly.splice(insertIdx, 0, [Math.max(-5000, Math.min(5000, x)), Math.max(-5000, Math.min(5000, y))]);
      updateRooms(rooms.map((r, i) => i === roomIndex ? { ...Object.assign(Object.create(null), r), polygon: newPoly } : r));
    }
  };

  const handlePointDblClick = (roomIndex, pointIndex, e) => {
    if (isLayoutLocked || isStatic || moveAllMode) return;
    e.cancelBubble = true;
    const room = rooms[roomIndex];
    if (!room || !room.polygon) return;
    if (room.polygon.length <= 3) {
      setUiError('A room must have at least 3 corner points.');
      setTimeout(() => setUiError(null), 3000);
      return;
    }
    const newPoly = [...room.polygon]; newPoly.splice(pointIndex, 1);
    updateRooms(rooms.map((r, i) => i === roomIndex ? { ...Object.assign(Object.create(null), r), polygon: newPoly } : r));
  };

  const handlePointDragMove = (roomIndex, pointIndex, e) => {
    if (moveAllMode) return;
    e.cancelBubble = true;
    let newX = e.target.x();
    let newY = e.target.y();

    if (e.evt && e.evt.shiftKey) {
      const polygon = rooms[roomIndex].polygon;
      const prevIdx = pointIndex === 0 ? polygon.length - 1 : pointIndex - 1;
      const prevPt = polygon[prevIdx];
      if (!isFiniteNumber(prevPt[0]) || !isFiniteNumber(prevPt[1])) return;
      const dx = newX - prevPt[0];
      const dy = newY - prevPt[1];
      const angle = Math.atan2(dy, dx);
      const snapIncrement = Math.PI / 12;
      const snappedAngle = Math.round(angle / snapIncrement) * snapIncrement;
      const distance = Math.hypot(dx, dy);
      newX = prevPt[0] + distance * Math.cos(snappedAngle);
      newY = prevPt[1] + distance * Math.sin(snappedAngle);
    } else {
      for (let rIdx = 0; rIdx < rooms.length; rIdx++) {
        if (rIdx === roomIndex) continue;
        for (let ptIdx = 0; ptIdx < rooms[rIdx].polygon.length; ptIdx++) {
          const [tX, tY] = rooms[rIdx].polygon[ptIdx];
          if (!isFiniteNumber(tX) || !isFiniteNumber(tY)) continue;
          if (Math.hypot(tX - newX, tY - newY) < 15) { newX = tX; newY = tY; break; }
        }
      }
    }

    const padding = 3;
    newX = Math.max(activeBnd.x + padding, Math.min(activeBnd.x + activeBnd.w - padding, newX));
    newY = Math.max(activeBnd.y + padding, Math.min(activeBnd.y + activeBnd.h - padding, newY));

    if (!isFiniteNumber(newX) || !isFiniteNumber(newY)) return;

    e.target.x(newX);
    e.target.y(newY);
    updateRooms(rooms.map((r, i) => i === roomIndex ? { ...Object.assign(Object.create(null), r), polygon: r.polygon.map((p, pI) => pI === pointIndex ? [newX, newY] : p) } : r));
  };

  const handleRoomDragEnd = (roomIndex, e) => {
    if (e.target.name() !== 'room-group' || moveAllMode) return;
    const dx = e.target.x(), dy = e.target.y();
    if (!isFiniteNumber(dx) || !isFiniteNumber(dy)) { e.target.position({ x: 0, y: 0 }); return; }
    e.target.position({ x: 0, y: 0 });
    updateRooms(rooms.map((r, i) => i === roomIndex ? {
      ...Object.assign(Object.create(null), r),
      polygon: r.polygon.map(pt => [
        Math.max(-5000, Math.min(5000, pt[0] + dx)),
        Math.max(-5000, Math.min(5000, pt[1] + dy)),
      ])
    } : r));
  };

  const handleAddFurniture = (type) => {
    if (!VALID_FURNITURE_TYPES.has(type)) return;
    const defaults = FURNITURE_DEFAULTS[type];
    if (!defaults) return;
    const newItem = {
      id: `furn-${crypto.randomUUID()}`,
      type,
      x: CANVAS_W / 2 - 20,
      y: CANVAS_H / 2 - 20,
      rotation: 0,
      width: defaults.width,
      height: defaults.height,
    };
    const newFurniture = [...safeFurniture, newItem].slice(0, MAX_FURNITURE);
    setFurniture(newFurniture);
    setSelectedFurnitureId(newItem.id);
    setSelectedRoom(null);
  };

  const checkDeselect = (e) => {
    if (e.target === e.target.getStage()) { setSelectedRoom(null); setSelectedFurnitureId(null); }
  };

  const dataURLtoBlob = (dataurl) => {
  const arr = dataurl.split(',');
  const mime = arr[0].match(/:(.*?);/)[1];
  const bstr = atob(arr[1]);
  let n = bstr.length;
  const u8arr = new Uint8Array(n);
  while (n--) u8arr[n] = bstr.charCodeAt(n);
  return new Blob([u8arr], { type: mime });
};

const handleExport = async (format) => {
    if (!exportStageRef.current) return;
    try {
      // Use lower pixel ratio for PDF (faster), higher for PNG/JPG
      const pixelRatio = format === 'pdf' ? 1.5 : 3;
      const uri = exportStageRef.current.toDataURL({
        pixelRatio,
        mimeType: 'image/png',
        backgroundColor: '#ffffff',
      });
      const defaultFileName = `Blueprint_${new Date().toISOString().split('T')[0]}.${format}`;
      let blob;

      if (format === 'pdf') {
        // Scale down image for faster PDF generation
        const img = new Image();
        await new Promise((resolve) => { img.onload = resolve; img.src = uri; });
        const scale = Math.min(1, 1200 / img.width);
        const scaledWidth = img.width * scale;
        const scaledHeight = img.height * scale;
        
        const pdf = new jsPDF({
          orientation: scaledWidth > scaledHeight ? 'landscape' : 'portrait',
          unit: 'px',
          format: [scaledWidth, scaledHeight],
        });
        pdf.addImage(uri, 'PNG', 0, 0, scaledWidth, scaledHeight);
        blob = pdf.output('blob');
      } else {
        // Convert data URL to blob without fetch (avoids CSP issues)
        blob = dataURLtoBlob(uri);
      }

      if (window.showSaveFilePicker) {
        try {
          const mimeMap = { png: 'image/png', jpg: 'image/jpeg', pdf: 'application/pdf' };
          const handle = await window.showSaveFilePicker({
            suggestedName: defaultFileName,
            types: [{ description: 'Architectural Document', accept: { [mimeMap[format]]: [`.${format}`] } }],
          });
          const writable = await handle.createWritable();
          await writable.write(blob);
          await writable.close();
          return;
        } catch (err) {
          if (err.name === 'AbortError') return;
        }
      }

      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.download = defaultFileName;
      link.href = objectUrl;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(objectUrl);
    } catch (err) {
      console.error('Export failed:', err);
      setUiError('Export failed. Please try again.');
      setTimeout(() => setUiError(null), 3000);
    }
  };

  const maxAllowedSqFt = plotLimit > 0 ? (PLOT_DIMENSIONS[plotLimit].width * PLOT_DIMENSIONS[plotLimit].height) : Infinity;
  const isOverLimit = plotLimit > 0 && totalAreaSqFt > maxAllowedSqFt;
  const getBtnStyle = (bg, color) => ({ padding: '6px 4px', backgroundColor: bg, color: color, border: `1px solid ${color}`, borderRadius: '4px', cursor: 'pointer', fontWeight: 'bold', fontSize: '11px', width: '100%', textAlign: 'center', transition: '0.2s' });

  return (
    <div className="editor-wrapper">
      <div className="editor-workspace">

        {uiError && (
          <div style={{ position: 'absolute', top: 12, left: '50%', transform: 'translateX(-50%)', zIndex: 9999, backgroundColor: '#ffebee', color: '#c62828', border: '1px solid #ef9a9a', borderRadius: '6px', padding: '8px 16px', fontSize: '13px', fontWeight: 'bold', pointerEvents: 'none', boxShadow: '0 2px 8px rgba(0,0,0,0.12)' }}>
            {uiError}
          </div>
        )}

        {!readOnly && (
          <div className="editor-panel">
            <button onClick={() => setShowFurnitureMenu(!showFurnitureMenu)} style={{ padding: '8px 10px', backgroundColor: '#2b5c8f', color: 'white', border: 'none', borderRadius: '6px', cursor: 'pointer', fontWeight: 'bold', fontSize: '12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span>Furnish</span><span>{showFurnitureMenu ? '▲' : '▼'}</span>
            </button>
            {showFurnitureMenu && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', padding: '10px', backgroundColor: '#fff', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                <span style={{ fontSize: '10px', color: '#64748b', fontWeight: 'bold', textTransform: 'uppercase' }}>Structural</span>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '4px' }}>
                  <button onClick={() => handleAddFurniture('door')} style={getBtnStyle('#efebe9', '#795548')}>Door</button>
                  <button onClick={() => handleAddFurniture('window')} style={getBtnStyle('#e1f5fe', '#0288d1')}>Window</button>
                  <button onClick={() => handleAddFurniture('stairs')} style={getBtnStyle('#f5f5f5', '#9e9e9e')}>Stairs</button>
                </div>

                <span style={{ fontSize: '10px', color: '#64748b', fontWeight: 'bold', textTransform: 'uppercase', marginTop: '4px' }}>Living & Bed</span>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '4px' }}>
                  <button onClick={() => handleAddFurniture('bed')} style={getBtnStyle('#e1f5fe', '#0288d1')}>Bed</button>
                  <button onClick={() => handleAddFurniture('wardrobe')} style={getBtnStyle('#efebe9', '#5d4037')}>Closet</button>
                  <button onClick={() => handleAddFurniture('sofa')} style={getBtnStyle('#fff3e0', '#f57c00')}>Sofa</button>
                  <button onClick={() => handleAddFurniture('chair')} style={getBtnStyle('#f5f5f5', '#795548')}>Chair</button>
                  <button onClick={() => handleAddFurniture('table')} style={getBtnStyle('#efebe9', '#5d4037')}>Table</button>
                  <button onClick={() => handleAddFurniture('tv')} style={getBtnStyle('#f5f5f5', '#424242')}>TV</button>
                  <button onClick={() => handleAddFurniture('rug')} style={getBtnStyle('#fce4ec', '#d81b60')}>Rug</button>
                  <button onClick={() => handleAddFurniture('plant')} style={getBtnStyle('#e8f5e9', '#2e7d32')}>Plant</button>
                </div>

                <span style={{ fontSize: '10px', color: '#64748b', fontWeight: 'bold', textTransform: 'uppercase', marginTop: '4px' }}>Kitchen</span>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px' }}>
                  <button onClick={() => handleAddFurniture('stove')} style={getBtnStyle('#ffebee', '#d32f2f')}>Stove</button>
                  <button onClick={() => handleAddFurniture('fridge')} style={getBtnStyle('#e8f5e9', '#388e3c')}>Fridge</button>
                </div>

                <span style={{ fontSize: '10px', color: '#64748b', fontWeight: 'bold', textTransform: 'uppercase', marginTop: '4px' }}>Bath</span>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '4px' }}>
                  <button onClick={() => handleAddFurniture('toilet')} style={getBtnStyle('#f5f5f5', '#757575')}>Toilet</button>
                  <button onClick={() => handleAddFurniture('sink')} style={getBtnStyle('#e3f2fd', '#1976d2')}>Sink</button>
                  <button onClick={() => handleAddFurniture('tub')} style={getBtnStyle('#e0f7fa', '#0097a7')}>Tub</button>
                </div>

                <div style={{ width: '100%', borderBottom: '1px solid #e2e8f0', margin: '2px 0' }}></div>
                <button onClick={() => { if (selectedFurnitureId) { setFurniture(safeFurniture.filter(f => f.id !== selectedFurnitureId)); setSelectedFurnitureId(null); } }} disabled={selectedFurnitureId === null} style={{ ...getBtnStyle(selectedFurnitureId !== null ? '#ffebee' : '#f5f5f5', selectedFurnitureId !== null ? '#c62828' : '#aaa'), width: '100%', padding: '6px 2px' }}>Remove Selected</button>
              </div>
            )}
          </div>
        )}

        <div className="editor-canvas-area" style={{ flex: 1, position: 'relative', width: "100%", height: "100%", overflow: "hidden", backgroundColor: "#ffffff" }}>
          <div ref={stageContainerRef} style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' }}>
            {stageDims.width > 0 && (
              <Stage ref={stageRef} width={stageDims.width} height={stageDims.height} onMouseDown={checkDeselect} onTouchStart={checkDeselect} pixelRatio={Math.max(window.devicePixelRatio, 2)}>

                <Layer scaleX={displayScale} scaleY={displayScale} x={layerX} y={layerY}>
                  <BlueprintGrid width={CANVAS_W} height={CANVAS_H} isEditing={isEditing} />
                </Layer>

                <Layer>
                  <EdgeRulers width={stageDims.width} height={stageDims.height} isEditing={isEditing} />
                </Layer>

                <Layer scaleX={displayScale} scaleY={displayScale} x={layerX} y={layerY}>

                  {plotLimit > 0 && bndCoords && !isStatic && (
                    <>
                      <Rect x={bndCoords.x} y={bndCoords.y} width={bndCoords.w} height={bndCoords.h} stroke="#bbb" strokeWidth={2 / baseScale} dash={[8, 8]} listening={false} />
                      <Text x={bndCoords.x} y={bndCoords.y - 12} text={`${plotLimit} Marla Boundary`} fill="#888" fontSize={11} fontStyle="bold" />
                    </>
                  )}

                  <Group
                    name="entire-layout-group"
                    draggable={moveAllMode && !isStatic}
                    onDragEnd={handleMoveAllDragEnd}
                    dragBoundFunc={(pos) => {
                      let dx = (pos.x - layerX) / displayScale;
                      let dy = (pos.y - layerY) / displayScale;
                      let currentMinX = Infinity;
                      let currentMinY = Infinity;
                      rooms.forEach(r => {
                        if (r.polygon) {
                          r.polygon.forEach(pt => {
                            if (isFiniteNumber(pt[0]) && pt[0] < currentMinX) currentMinX = pt[0];
                            if (isFiniteNumber(pt[1]) && pt[1] < currentMinY) currentMinY = pt[1];
                          });
                        }
                      });
                      const padding = 20;
                      if (currentMinX + dx < padding) dx = padding - currentMinX;
                      if (currentMinY + dy < padding) dy = padding - currentMinY;
                      return { x: layerX + (dx * displayScale), y: layerY + (dy * displayScale) };
                    }}
                  >
                    {moveAllMode && (
                      <Rect x={-10000} y={-10000} width={20000} height={20000} fill="rgba(0,0,0,0)" />
                    )}

                    {rooms.map((room, roomIdx) => {
                      if (!room || !room.polygon) return null;
                      const flatPoints = room.polygon.flat();
                      if (flatPoints.some(p => !isFiniteNumber(p))) return null;
                      const centerX = Math.round(room.polygon.reduce((sum, pt) => sum + pt[0], 0) / room.polygon.length);
                      const centerY = Math.round(room.polygon.reduce((sum, pt) => sum + pt[1], 0) / room.polygon.length);
                      const xs = room.polygon.map(pt => pt[0]), ys = room.polygon.map(pt => pt[1]);
                      const widthM = ((Math.max(...xs) - Math.min(...xs)) / PX_PER_METER).toFixed(1);
                      const heightM = ((Math.max(...ys) - Math.min(...ys)) / PX_PER_METER).toFixed(1);
                      const isSelected = selectedRoom === roomIdx;

                      const roomFill = "#ffffff";
                      const roomStroke = isSelected ? "#007bff" : "#000000";
                      const roomStrokeWidth = 6 / baseScale;

                      return (
                        <Group key={roomIdx} name="room-group"
                          draggable={!isLayoutLocked && !isStatic && !moveAllMode}
                          dragBoundFunc={(pos) => {
                            const padding = 3; let dx = (pos.x - layerX) / displayScale; let dy = (pos.y - layerY) / displayScale;
                            const minX = Math.min(...xs); const maxX = Math.max(...xs); const minY = Math.min(...ys); const maxY = Math.max(...ys);
                            if (minX + dx < activeBnd.x + padding) dx = activeBnd.x + padding - minX;
                            if (maxX + dx > activeBnd.x + activeBnd.w - padding) dx = activeBnd.x + activeBnd.w - padding - maxX;
                            if (minY + dy < activeBnd.y + padding) dy = activeBnd.y + padding - minY;
                            if (maxY + dy > activeBnd.y + activeBnd.h - padding) dy = activeBnd.y + activeBnd.h - padding - maxY;
                            return { x: layerX + (dx * displayScale), y: layerY + (dy * displayScale) };
                          }}
                          onDragEnd={(e) => handleRoomDragEnd(roomIdx, e)}
                          onClick={(e) => { e.cancelBubble = true; if (isLayoutLocked || isStatic || moveAllMode) return; setSelectedRoom(roomIdx); setSelectedFurnitureId(null); }}
                        >
                          <Line points={flatPoints} fill={roomFill} stroke={roomStroke} strokeWidth={roomStrokeWidth} closed={true} hitStrokeWidth={12} lineJoin="miter" onDblClick={(e) => handleLineDblClick(roomIdx, e)} />

                          <Text x={centerX - 50} y={centerY - 15} width={100} text={room.room_name} fontSize={13} fontFamily="'Segoe UI', Arial, sans-serif" fontStyle="bold" fill="#000000" align="center" listening={false} />
                          <Text x={centerX - 50} y={centerY + 2} width={100} text={`${widthM}m x ${heightM}m`} fontSize={11} fontFamily="'Segoe UI', Arial, sans-serif" fill="#333333" align="center" listening={false} />

                          {!isLayoutLocked && !isStatic && !moveAllMode && room.polygon.map((point, pointIdx) => (
                            <Circle key={`${roomIdx}-${pointIdx}`} x={point[0]} y={point[1]} radius={6 / baseScale} fill={isSelected ? (isOverLimit ? "#ffcdd2" : "#007bff") : "#ff8c00"} stroke="#fff" strokeWidth={1.5 / baseScale} draggable={!isLayoutLocked} onDragStart={(e) => { e.cancelBubble = true; }} onDragMove={(e) => handlePointDragMove(roomIdx, pointIdx, e)} onDblClick={(e) => handlePointDblClick(roomIdx, pointIdx, e)} />
                          ))}
                        </Group>
                      );
                    })}

                    {safeFurniture.map((item, i) => (
                      <FurnitureItem key={item.id} shapeProps={item} isBlueprint={isStatic} moveAllMode={moveAllMode} isSelected={item.id === selectedFurnitureId && !isStatic} onSelect={(e) => { e.cancelBubble = true; if (moveAllMode) return; setSelectedFurnitureId(item.id); setSelectedRoom(null); }} onChange={(newAttrs) => { const fCopy = [...safeFurniture]; const idx = fCopy.findIndex(f => f.id === item.id); if (idx !== -1) { fCopy[idx] = { ...fCopy[idx], ...newAttrs }; setFurniture(fCopy); } }} layerX={layerX} layerY={layerY} displayScale={displayScale} activeBnd={activeBnd} />
                    ))}
                  </Group>
                </Layer>

                {isStatic && (
                  <Layer>
                    <Rect x={2} y={2} width={stageDims.width - 4} height={stageDims.height - 4} stroke="#000000" strokeWidth={3} listening={false} />
                    <Rect x={8} y={8} width={stageDims.width - 16} height={stageDims.height - 16} stroke="#000000" strokeWidth={1} listening={false} />
                    <Text x={15} y={stageDims.height - 25} text="Generated by Text to 2D Floor Plan" fontSize={13} fontStyle="bold" fill="rgba(0,0,0,0.3)" listening={false} />
                    <Group x={stageDims.width - 168} y={stageDims.height - 73}>
                      <Rect x={0} y={0} width={160} height={65} fill="#ffffff" stroke="#000000" strokeWidth={1.5} />
                      <Line points={[0, 20, 160, 20]} stroke="#000000" strokeWidth={1} />
                      <Line points={[0, 42, 160, 42]} stroke="#000000" strokeWidth={1} />
                      <Line points={[80, 20, 80, 65]} stroke="#000000" strokeWidth={1} />
                      <Text x={8} y={6} text="PROJECT: CONCEPTUAL PLAN" fontSize={9} fontStyle="bold" fill="#000000" />
                      <Text x={6} y={24} text="PLOT SIZE:" fontSize={6} fill="#555" />
                      <Text x={6} y={32} text={plotLimit > 0 ? `${plotLimit} MARLA` : "CUSTOM"} fontSize={8} fontStyle="bold" fill="#000000" />
                      <Text x={86} y={24} text="TOTAL AREA:" fontSize={6} fill="#555" />
                      <Text x={86} y={32} text={`${totalAreaSqFt} SQ FT`} fontSize={8} fontStyle="bold" fill="#000000" />
                      <Text x={6} y={46} text="DATE:" fontSize={6} fill="#555" />
                      <Text x={6} y={54} text={new Date().toLocaleDateString()} fontSize={8} fontStyle="bold" fill="#000000" />
                      <Text x={86} y={46} text="SCALE:" fontSize={6} fill="#555" />
                      <Text x={86} y={54} text="N.T.S." fontSize={8} fontStyle="bold" fill="#000000" />
                    </Group>
                  </Layer>
                )}
              </Stage>
            )}
          </div>

          {stageDims.width > 0 && (
            <div style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', opacity: 0, zIndex: -100, pointerEvents: 'none' }}>
              <Stage ref={exportStageRef} width={stageDims.width} height={stageDims.height}>
                <Layer><Rect x={0} y={0} width={stageDims.width} height={stageDims.height} fill="#ffffff" /></Layer>
                <Layer scaleX={displayScale} scaleY={displayScale} x={layerX} y={layerY}>
                  {rooms.map((room, roomIdx) => {
                    if (!room || !room.polygon) return null;
                    const flatPoints = room.polygon.flat();
                    if (flatPoints.some(p => !isFiniteNumber(p))) return null;
                    const centerX = Math.round(room.polygon.reduce((sum, pt) => sum + pt[0], 0) / room.polygon.length);
                    const centerY = Math.round(room.polygon.reduce((sum, pt) => sum + pt[1], 0) / room.polygon.length);
                    const xs = room.polygon.map(pt => pt[0]), ys = room.polygon.map(pt => pt[1]);
                    const widthM = ((Math.max(...xs) - Math.min(...xs)) / PX_PER_METER).toFixed(1);
                    const heightM = ((Math.max(...ys) - Math.min(...ys)) / PX_PER_METER).toFixed(1);
                    return (
                      <Group key={roomIdx} listening={false}>
                        <Line points={flatPoints} fill="#ffffff" stroke="#000000" strokeWidth={5 / baseScale} closed={true} lineJoin="miter" />
                        <Text x={centerX - 50} y={centerY - 12} width={100} text={room.room_name} fontSize={14} fontFamily="Arial, Helvetica, sans-serif" fontStyle="normal" fill="#000000" align="center" />
                        <Text x={centerX - 50} y={centerY + 6} width={100} text={`${widthM} x ${heightM} m`} fontSize={12} fontFamily="Arial, Helvetica, sans-serif" fill="#000000" align="center" />
                      </Group>
                    );
                  })}
                </Layer>
                <Layer scaleX={displayScale} scaleY={displayScale} x={layerX} y={layerY}>
                  {safeFurniture.map((item) => (<FurnitureItem key={item.id} shapeProps={item} isBlueprint={true} isSelected={false} onChange={() => {}} layerX={layerX} layerY={layerY} displayScale={displayScale} activeBnd={activeBnd} />))}
                </Layer>
                <Layer>
                  <Rect x={2} y={2} width={stageDims.width - 4} height={stageDims.height - 4} stroke="#000000" strokeWidth={3} listening={false} />
                  <Rect x={8} y={8} width={stageDims.width - 16} height={stageDims.height - 16} stroke="#000000" strokeWidth={1} listening={false} />
                  <Text x={15} y={stageDims.height - 25} text="Generated by Text to 2D Floor Plan" fontSize={13} fontStyle="bold" fill="rgba(0,0,0,0.3)" listening={false} />
                  <Group x={stageDims.width - 168} y={stageDims.height - 73}>
                    <Rect x={0} y={0} width={160} height={65} fill="#ffffff" stroke="#000000" strokeWidth={1.5} />
                    <Line points={[0, 20, 160, 20]} stroke="#000000" strokeWidth={1} />
                    <Line points={[0, 42, 160, 42]} stroke="#000000" strokeWidth={1} />
                    <Line points={[80, 20, 80, 65]} stroke="#000000" strokeWidth={1} />
                    <Text x={8} y={6} text="PROJECT: CONCEPTUAL PLAN" fontSize={9} fontStyle="bold" fill="#000000" />
                    <Text x={6} y={24} text="PLOT SIZE:" fontSize={6} fill="#555" />
                    <Text x={6} y={32} text={plotLimit > 0 ? `${plotLimit} MARLA` : "CUSTOM"} fontSize={8} fontStyle="bold" fill="#000000" />
                    <Text x={86} y={24} text="TOTAL AREA:" fontSize={6} fill="#555" />
                    <Text x={86} y={32} text={`${totalAreaSqFt} SQ FT`} fontSize={8} fontStyle="bold" fill="#000000" />
                    <Text x={6} y={46} text="DATE:" fontSize={6} fill="#555" />
                    <Text x={6} y={54} text={new Date().toLocaleDateString()} fontSize={8} fontStyle="bold" fill="#000000" />
                    <Text x={86} y={46} text="SCALE:" fontSize={6} fill="#555" />
                    <Text x={86} y={54} text="N.T.S." fontSize={8} fontStyle="bold" fill="#000000" />
                  </Group>
                </Layer>
              </Stage>
            </div>
          )}
        </div>

        {!readOnly && (
          <div className="editor-panel-right editor-panel">

            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', padding: '10px', backgroundColor: '#fff', borderRadius: '8px', border: '1px solid #e2e8f0', marginBottom: '4px' }}>
              <span style={{ fontSize: '9px', color: '#64748b', fontWeight: 'bold', textTransform: 'uppercase' }}>Room Name</span>
              <input type="text" placeholder="Rename Room..." value={selectedRoom !== null && rooms[selectedRoom] ? rooms[selectedRoom].room_name : ""} onChange={(e) => handleRename(e.target.value)} disabled={selectedRoom === null || isLayoutLocked} style={{ padding: '6px', borderRadius: '4px', border: '1px solid #ccc', width: '100%', backgroundColor: selectedRoom === null || isLayoutLocked ? '#f1f5f9' : '#fff', fontSize: '11px', fontWeight: 'bold', color: '#334155', outline: 'none' }} />

              <div style={{ width: '100%', borderBottom: '1px solid #e2e8f0', margin: '2px 0' }}></div>

              <span style={{ fontSize: '9px', color: '#64748b', fontWeight: 'bold', textTransform: 'uppercase' }}>Plot Size</span>
              <select value={plotLimit} onChange={handlePlotLimitChange} disabled={isLayoutLocked} style={{ padding: '4px', borderRadius: '4px', border: '1px solid #ccc', fontSize: '11px', cursor: isLayoutLocked ? 'not-allowed' : 'pointer', backgroundColor: isLayoutLocked ? '#f5f5f5' : '#fff', outline: 'none', width: '100%' }}>
                <option value={0}>Free Mode</option>
                <option value={5}>5 Marla</option>
                <option value={10}>10 Marla</option>
              </select>
              <span style={{ fontSize: '10px', color: isOverLimit ? '#d32f2f' : '#2e7d32', fontWeight: 'bold', textAlign: 'center' }}>
                {plotLimit === 0 ? `${totalAreaSqFt} sq ft` : `${totalAreaSqFt} / ${maxAllowedSqFt} sq ft ${isOverLimit ? "!" : ""}`}
              </span>
            </div>

            <button onClick={() => setShowActionsMenu(!showActionsMenu)} style={{ padding: '8px 10px', backgroundColor: '#673ab7', color: 'white', border: 'none', borderRadius: '6px', cursor: 'pointer', fontWeight: 'bold', fontSize: '12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span>Actions</span><span>{showActionsMenu ? '▲' : '▼'}</span>
            </button>

            {showActionsMenu && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', padding: '10px', backgroundColor: '#fff', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                <span style={{ fontSize: '10px', color: '#64748b', fontWeight: 'bold', textTransform: 'uppercase' }}>Export</span>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px' }}>
                  <button onClick={() => handleExport('png')} style={getBtnStyle('#f5f5f5', '#673ab7')}>PNG</button>
                  <button onClick={() => handleExport('jpg')} style={getBtnStyle('#f5f5f5', '#673ab7')}>JPG</button>
                </div>
                <button onClick={() => handleExport('pdf')} style={getBtnStyle('#ffebee', '#d32f2f')}>PDF</button>

                <div style={{ width: '100%', borderBottom: '1px solid #e2e8f0', margin: '4px 0' }}></div>

                <span style={{ fontSize: '10px', color: '#64748b', fontWeight: 'bold', textTransform: 'uppercase' }}>Layout Tools</span>

                <button
                  onClick={() => { setMoveAllMode(!moveAllMode); if (!moveAllMode) { setSelectedRoom(null); setSelectedFurnitureId(null); } }}
                  style={getBtnStyle(moveAllMode ? '#e3f2fd' : '#f8fafc', moveAllMode ? '#1e3a8a' : '#64748b')}
                >
                  {moveAllMode ? 'Done Moving All' : 'Move Entire Plan'}
                </button>

                <button onClick={() => { setIsLayoutLocked(!isLayoutLocked); if (!isLayoutLocked) setSelectedRoom(null); }} style={getBtnStyle(isLayoutLocked ? '#e8f5e9' : '#ffebee', isLayoutLocked ? '#4caf50' : '#d32f2f')}>
                  {isLayoutLocked ? 'Locked' : 'Unlock'}
                </button>

                {plotLimit > 0 && (
                  <button disabled={isLayoutLocked} onClick={() => { updateRooms(autoFitToPlot(plotLimit, rooms)); }} style={getBtnStyle(isLayoutLocked ? '#f5f5f5' : '#fff3e0', isLayoutLocked ? '#ccc' : '#f39c12')}>
                    Auto Fit
                  </button>
                )}

                <button onClick={() => { if (selectedRoom !== null) { updateRooms(rooms.filter((_, i) => i !== selectedRoom)); setSelectedRoom(null); } }} disabled={selectedRoom === null || isLayoutLocked} style={getBtnStyle(selectedRoom !== null && !isLayoutLocked ? '#ffebee' : '#f5f5f5', selectedRoom !== null && !isLayoutLocked ? '#e74c3c' : '#ccc')}>
                  Del Room
                </button>

                <button onClick={() => { const nr = [...rooms, { room_name: "NEW ROOM", polygon: [[CANVAS_W / 2 - 60, CANVAS_H / 2 - 60], [CANVAS_W / 2 + 60, CANVAS_H / 2 - 60], [CANVAS_W / 2 + 60, CANVAS_H / 2 + 60], [CANVAS_W / 2 - 60, CANVAS_H / 2 + 60]] }]; updateRooms(nr); setSelectedRoom(nr.length - 1); }} disabled={isLayoutLocked} style={getBtnStyle(isLayoutLocked ? '#f5f5f5' : '#e3f2fd', isLayoutLocked ? '#ccc' : '#2b5a9e')}>
                  + Add Room
                </button>
              </div>
            )}
          </div>
        )}

      </div>

      {!readOnly && (
        <div style={{ padding: "8px 20px", textAlign: "center", backgroundColor: "#f8fafc", color: "#64748b", fontSize: "13px", fontStyle: "italic", borderTop: "1px solid #e2e8f0", flexShrink: 0 }}>
          Tip: Double-click lines to split. Hold SHIFT while dragging corners to snap angles.
        </div>
      )}
    </div>
  );
};

export default FloorplanEditor;