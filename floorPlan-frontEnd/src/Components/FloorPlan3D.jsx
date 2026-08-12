import React, { Suspense, useMemo, useState, useRef, useEffect, useCallback } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, PointerLockControls, Edges, useTexture, Sky, Html } from '@react-three/drei';
import * as THREE from 'three';

// ── Constants & validation ────────────────────────────────────────────────────
const MAX_ROOMS       = 50;
const MAX_POLY_POINTS = 50;
const MAX_FURNITURE   = 200;
const WALL_HEIGHT     = 80;
const WALL_THICKNESS  = 6;

function isValidPolygon(polygon) {
  if (!Array.isArray(polygon)) return false;
  if (polygon.length < 3 || polygon.length > MAX_POLY_POINTS) return false;
  return polygon.every(
    (pt) =>
      Array.isArray(pt) &&
      pt.length >= 2 &&
      typeof pt[0] === 'number' && isFinite(pt[0]) &&
      typeof pt[1] === 'number' && isFinite(pt[1])
  );
}

function isValidItem(item) {
  if (!item || typeof item !== 'object') return false;
  const { x, y, width, height, rotation = 0 } = item;
  return (
    typeof x        === 'number' && isFinite(x)        &&
    typeof y        === 'number' && isFinite(y)        &&
    typeof width    === 'number' && isFinite(width)    && width  > 0 &&
    typeof height   === 'number' && isFinite(height)   && height > 0 &&
    typeof rotation  === 'number' && isFinite(rotation)
  );
}

// ── Room color palette ────────────────────────────────────────────────────────
const ROOM_PALETTE = {
  bedroom:   { floor: '#dbeafe', wall: '#93c5fd' },
  bathroom:  { floor: '#d1fae5', wall: '#6ee7b7' },
  washroom:  { floor: '#d1fae5', wall: '#6ee7b7' },
  toilet:    { floor: '#d1fae5', wall: '#6ee7b7' },
  kitchen:   { floor: '#fef3c7', wall: '#fcd34d' },
  living:    { floor: '#fce7f3', wall: '#f9a8d4' },
  lounge:    { floor: '#fce7f3', wall: '#f9a8d4' },
  drawing:   { floor: '#ede9fe', wall: '#c4b5fd' },
  dining:    { floor: '#ffedd5', wall: '#fdba74' },
  garage:    { floor: '#e5e7eb', wall: '#9ca3af' },
  store:     { floor: '#e8daef', wall: '#c39bd3' },
  prayer:    { floor: '#fef9c3', wall: '#fde047' },
  corridor:  { floor: '#f3f4f6', wall: '#d1d5db' },
  hallway:   { floor: '#f3f4f6', wall: '#d1d5db' },
  lobby:     { floor: '#f3f4f6', wall: '#d1d5db' },
  stair:     { floor: '#e5e7eb', wall: '#9ca3af' },
  porch:     { floor: '#ecfccb', wall: '#bef264' },
  balcony:   { floor: '#ecfccb', wall: '#bef264' },
  laundry:   { floor: '#e0f2fe', wall: '#7dd3fc' },
  office:    { floor: '#f0fdf4', wall: '#86efac' },
  study:     { floor: '#f0fdf4', wall: '#86efac' },
  guest:     { floor: '#fdf2f8', wall: '#f9a8d4' },
  master:    { floor: '#dbeafe', wall: '#60a5fa' },
  servant:   { floor: '#f5f5f4', wall: '#d6d3d1' },
};

function getRoomPalette(roomName) {
  const name = (roomName || '').toLowerCase();
  for (const [key, colors] of Object.entries(ROOM_PALETTE)) {
    if (name.includes(key)) return colors;
  }
  return { floor: '#f8fafc', wall: '#cbd5e1' };
}

function getCentroid(points) {
  const cx = points.reduce((s, p) => s + p[0], 0) / points.length;
  const cy = points.reduce((s, p) => s + p[1], 0) / points.length;
  return [cx, cy];
}

// ── Procedural texture generators ─────────────────────────────────────────────
function getFloorType(roomName) {
  const name = (roomName || '').toLowerCase();
  if (name.includes('bath') || name.includes('wash') || name.includes('toilet')
      || name.includes('kitchen') || name.includes('laundry') || name.includes('powder')) {
    return 'tile';
  }
  return 'wood';
}

let _tileTextureCache = null;
function createTileTexture() {
  if (_tileTextureCache) return _tileTextureCache;
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size; canvas.height = size;
  const ctx = canvas.getContext('2d');
  const tiles = 4;
  const ts = size / tiles;

  // Grout
  ctx.fillStyle = '#bfb8b0';
  ctx.fillRect(0, 0, size, size);

  // Individual tiles with subtle variation
  for (let r = 0; r < tiles; r++) {
    for (let c = 0; c < tiles; c++) {
      const b = 232 + Math.floor(Math.random() * 18);
      ctx.fillStyle = `rgb(${b}, ${b - 3}, ${b - 7})`;
      ctx.fillRect(c * ts + 2, r * ts + 2, ts - 4, ts - 4);
      // Subtle grain dots
      for (let i = 0; i < 40; i++) {
        ctx.fillStyle = `rgba(0,0,0,${Math.random() * 0.04})`;
        ctx.fillRect(
          c * ts + 2 + Math.random() * (ts - 4),
          r * ts + 2 + Math.random() * (ts - 4), 2, 2
        );
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(0.012, 0.012);
  tex.colorSpace = THREE.SRGBColorSpace;
  _tileTextureCache = tex;
  return tex;
}

let _plasterTextureCache = null;
function createPlasterTexture() {
  if (_plasterTextureCache) return _plasterTextureCache;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size; canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#f0ece6';
  ctx.fillRect(0, 0, size, size);

  // Pixel-level noise for plaster grain
  const imgData = ctx.getImageData(0, 0, size, size);
  for (let i = 0; i < imgData.data.length; i += 4) {
    const n = (Math.random() - 0.5) * 18;
    imgData.data[i]   = Math.min(255, Math.max(0, imgData.data[i] + n));
    imgData.data[i+1] = Math.min(255, Math.max(0, imgData.data[i+1] + n));
    imgData.data[i+2] = Math.min(255, Math.max(0, imgData.data[i+2] + n));
  }
  ctx.putImageData(imgData, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(0.02, 0.02);
  tex.colorSpace = THREE.SRGBColorSpace;
  _plasterTextureCache = tex;
  return tex;
}

let _woodFloorTextureCache = null;
function createWoodFloorTexture() {
  if (_woodFloorTextureCache) return _woodFloorTextureCache;
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size; canvas.height = size;
  const ctx = canvas.getContext('2d');

  // Wood base
  ctx.fillStyle = '#c4a882';
  ctx.fillRect(0, 0, size, size);

  // Draw horizontal planks
  const plankCount = 6;
  const plankH = size / plankCount;
  const plankColors = ['#c9ad8a', '#b89b74', '#d4b896', '#bfa07a', '#c2a580', '#d0b48e'];

  for (let p = 0; p < plankCount; p++) {
    // Plank fill
    ctx.fillStyle = plankColors[p % plankColors.length];
    ctx.fillRect(0, p * plankH + 1.5, size, plankH - 3);

    // Grain lines
    ctx.strokeStyle = `rgba(100, 70, 40, 0.12)`;
    ctx.lineWidth = 0.5;
    for (let g = 0; g < 8; g++) {
      const gy = p * plankH + 4 + Math.random() * (plankH - 8);
      ctx.beginPath();
      ctx.moveTo(0, gy);
      // Wavy grain
      for (let x = 0; x < size; x += 20) {
        ctx.lineTo(x, gy + (Math.random() - 0.5) * 3);
      }
      ctx.stroke();
    }

    // Plank gap (dark line)
    ctx.fillStyle = 'rgba(60, 40, 20, 0.35)';
    ctx.fillRect(0, p * plankH, size, 1.5);
  }

  // Subtle noise overlay
  const imgData = ctx.getImageData(0, 0, size, size);
  for (let i = 0; i < imgData.data.length; i += 4) {
    const n = (Math.random() - 0.5) * 10;
    imgData.data[i]   = Math.min(255, Math.max(0, imgData.data[i] + n));
    imgData.data[i+1] = Math.min(255, Math.max(0, imgData.data[i+1] + n));
    imgData.data[i+2] = Math.min(255, Math.max(0, imgData.data[i+2] + n));
  }
  ctx.putImageData(imgData, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(0.012, 0.012);
  tex.colorSpace = THREE.SRGBColorSpace;
  _woodFloorTextureCache = tex;
  return tex;
}

// ── Room floor (textured polygon) ─────────────────────────────────────────────
const RoomFloor = ({ points, roomName, woodTexture, tileTexture }) => {
  const palette = getRoomPalette(roomName);
  const floorType = getFloorType(roomName);
  const texture = floorType === 'tile' ? tileTexture : woodTexture;

  const geometry = useMemo(() => {
    const shape = new THREE.Shape();
    shape.moveTo(points[0][0], -points[0][1]);
    for (let i = 1; i < points.length; i++) {
      shape.lineTo(points[i][0], -points[i][1]);
    }
    shape.closePath();
    return new THREE.ShapeGeometry(shape);
  }, [points]);

  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.5, 0]} receiveShadow>
      <primitive object={geometry} attach="geometry" />
      <meshStandardMaterial
        map={texture}
        color={palette.floor}
        roughness={floorType === 'tile' ? 0.35 : 0.8}
        metalness={floorType === 'tile' ? 0.05 : 0}
        side={THREE.DoubleSide}
      />
    </mesh>
  );
};

// ── Room label ────────────────────────────────────────────────────────────────
const RoomLabel = ({ points, roomName }) => {
  const [cx, cy] = useMemo(() => getCentroid(points), [points]);
  return (
    <Html position={[cx, WALL_HEIGHT + 10, cy]} center distanceFactor={300}>
      <div style={{
        background: 'rgba(15, 23, 42, 0.82)',
        color: '#f8fafc',
        padding: '4px 10px',
        borderRadius: '6px',
        fontSize: '11px',
        fontWeight: '600',
        fontFamily: "'Inter', 'Segoe UI', sans-serif",
        letterSpacing: '0.5px',
        whiteSpace: 'nowrap',
        textTransform: 'uppercase',
        backdropFilter: 'blur(4px)',
        border: '1px solid rgba(255,255,255,0.15)',
        pointerEvents: 'none',
        userSelect: 'none',
      }}>
        {roomName}
      </div>
    </Html>
  );
};

// ── Wall segment (textured) ───────────────────────────────────────────────────
const WallSegment = ({ p1, p2, wallColor, wallTexture }) => {
  const length   = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
  const centerX  = (p1[0] + p2[0]) / 2;
  const centerZ  = (p1[1] + p2[1]) / 2;
  const angle    = Math.atan2(p2[1] - p1[1], p2[0] - p1[0]);

  if (length < 1) return null;

  return (
    <mesh
      position={[centerX, WALL_HEIGHT / 2, centerZ]}
      rotation={[0, -angle, 0]}
      castShadow
      receiveShadow
    >
      <boxGeometry args={[length + WALL_THICKNESS, WALL_HEIGHT, WALL_THICKNESS]} />
      {/* Front & back: textured wall with room tint */}
      <meshStandardMaterial attach="material-0" map={wallTexture} color={wallColor} roughness={0.65} />
      <meshStandardMaterial attach="material-1" map={wallTexture} color={wallColor} roughness={0.65} />
      {/* Top: dark cap */}
      <meshStandardMaterial attach="material-2" color="#334155" roughness={0.9} />
      {/* Bottom */}
      <meshStandardMaterial attach="material-3" map={wallTexture} color={wallColor} roughness={0.7} />
      {/* Sides: interior plaster */}
      <meshStandardMaterial attach="material-4" map={wallTexture} color="#f1f5f9" roughness={0.55} />
      <meshStandardMaterial attach="material-5" map={wallTexture} color="#f1f5f9" roughness={0.55} />
    </mesh>
  );
};

// ── Room block (floor + walls + label) ────────────────────────────────────────
const RoomBlock = ({ points, roomName, woodTexture, tileTexture, wallTexture }) => {
  const palette = getRoomPalette(roomName);
  const walls = [];
  for (let i = 0; i < points.length; i++) {
    const p1 = points[i];
    const p2 = points[(i + 1) % points.length];
    walls.push(
      <WallSegment key={i} p1={p1} p2={p2} wallColor={palette.wall} wallTexture={wallTexture} />
    );
  }
  return (
    <group>
      <RoomFloor points={points} roomName={roomName} woodTexture={woodTexture} tileTexture={tileTexture} />
      {walls}
      <RoomLabel points={points} roomName={roomName} />
    </group>
  );
};

// ── 3D Furniture ──────────────────────────────────────────────────────────────
const Bed3D = ({ item }) => {
  const w = item.width, d = item.height, rot = item.rotation || 0;
  return (
    <group position={[item.x, 0, item.y]} rotation={[0, -rot * Math.PI / 180, 0]}>
      {/* Frame */}
      <mesh position={[w/2, 5, d/2]} castShadow>
        <boxGeometry args={[w, 10, d]} />
        <meshStandardMaterial color="#7c3aed" roughness={0.8} />
      </mesh>
      {/* Mattress */}
      <mesh position={[w/2, 13, d/2]} castShadow>
        <boxGeometry args={[w - 4, 6, d - 2]} />
        <meshStandardMaterial color="#ede9fe" roughness={0.95} />
      </mesh>
      {/* Headboard */}
      <mesh position={[w/2, 20, 2]} castShadow>
        <boxGeometry args={[w, 28, 4]} />
        <meshStandardMaterial color="#5b21b6" roughness={0.7} />
      </mesh>
      {/* Pillow L */}
      <mesh position={[w * 0.3, 17, d * 0.22]}>
        <boxGeometry args={[w * 0.28, 4, d * 0.12]} />
        <meshStandardMaterial color="#ffffff" roughness={0.95} />
      </mesh>
      {/* Pillow R */}
      <mesh position={[w * 0.7, 17, d * 0.22]}>
        <boxGeometry args={[w * 0.28, 4, d * 0.12]} />
        <meshStandardMaterial color="#ffffff" roughness={0.95} />
      </mesh>
    </group>
  );
};

const Sofa3D = ({ item }) => {
  const w = item.width, d = item.height, rot = item.rotation || 0;
  return (
    <group position={[item.x, 0, item.y]} rotation={[0, -rot * Math.PI / 180, 0]}>
      {/* Seat cushion */}
      <mesh position={[w/2, 8, d/2 + 2]} castShadow>
        <boxGeometry args={[w, 16, d - 4]} />
        <meshStandardMaterial color="#f97316" roughness={0.85} />
      </mesh>
      {/* Backrest */}
      <mesh position={[w/2, 20, 3]} castShadow>
        <boxGeometry args={[w, 22, 6]} />
        <meshStandardMaterial color="#ea580c" roughness={0.8} />
      </mesh>
      {/* Left armrest */}
      <mesh position={[2, 14, d/2]} castShadow>
        <boxGeometry args={[4, 18, d]} />
        <meshStandardMaterial color="#ea580c" roughness={0.8} />
      </mesh>
      {/* Right armrest */}
      <mesh position={[w - 2, 14, d/2]} castShadow>
        <boxGeometry args={[4, 18, d]} />
        <meshStandardMaterial color="#ea580c" roughness={0.8} />
      </mesh>
    </group>
  );
};

const Table3D = ({ item }) => {
  const w = item.width, d = item.height, rot = item.rotation || 0;
  const legW = 2, topH = 3, legH = 24;
  return (
    <group position={[item.x, 0, item.y]} rotation={[0, -rot * Math.PI / 180, 0]}>
      {/* Tabletop */}
      <mesh position={[w/2, legH + topH/2, d/2]} castShadow>
        <boxGeometry args={[w, topH, d]} />
        <meshStandardMaterial color="#92400e" roughness={0.6} />
      </mesh>
      {/* 4 legs */}
      {[[legW, legW], [w - legW, legW], [legW, d - legW], [w - legW, d - legW]].map(([lx, lz], i) => (
        <mesh key={i} position={[lx, legH / 2, lz]} castShadow>
          <boxGeometry args={[legW, legH, legW]} />
          <meshStandardMaterial color="#78350f" roughness={0.7} />
        </mesh>
      ))}
    </group>
  );
};

const Chair3D = ({ item }) => {
  const w = item.width, d = item.height, rot = item.rotation || 0;
  return (
    <group position={[item.x, 0, item.y]} rotation={[0, -rot * Math.PI / 180, 0]}>
      {/* Seat */}
      <mesh position={[w/2, 17, d/2]} castShadow>
        <boxGeometry args={[w, 2, d]} />
        <meshStandardMaterial color="#a16207" roughness={0.7} />
      </mesh>
      {/* Backrest */}
      <mesh position={[w/2, 28, 1.5]} castShadow>
        <boxGeometry args={[w, 20, 2]} />
        <meshStandardMaterial color="#854d0e" roughness={0.7} />
      </mesh>
      {/* 4 legs */}
      {[[1.5, 1.5], [w - 1.5, 1.5], [1.5, d - 1.5], [w - 1.5, d - 1.5]].map(([lx, lz], i) => (
        <mesh key={i} position={[lx, 8, lz]} castShadow>
          <boxGeometry args={[1.5, 16, 1.5]} />
          <meshStandardMaterial color="#78350f" roughness={0.7} />
        </mesh>
      ))}
    </group>
  );
};

const Wardrobe3D = ({ item }) => {
  const w = item.width, d = item.height, rot = item.rotation || 0;
  return (
    <group position={[item.x, 0, item.y]} rotation={[0, -rot * Math.PI / 180, 0]}>
      <mesh position={[w/2, 35, d/2]} castShadow>
        <boxGeometry args={[w, 70, d]} />
        <meshStandardMaterial color="#78716c" roughness={0.6} />
      </mesh>
      {/* Door line */}
      <mesh position={[w/2, 35, d + 0.2]}>
        <boxGeometry args={[0.8, 64, 0.3]} />
        <meshStandardMaterial color="#44403c" />
      </mesh>
    </group>
  );
};

const TV3D = ({ item }) => {
  const w = item.width, d = item.height, rot = item.rotation || 0;
  return (
    <group position={[item.x, 0, item.y]} rotation={[0, -rot * Math.PI / 180, 0]}>
      {/* Stand */}
      <mesh position={[w/2, 12, d/2]} castShadow>
        <boxGeometry args={[w * 0.3, 24, d * 0.6]} />
        <meshStandardMaterial color="#1e293b" roughness={0.4} />
      </mesh>
      {/* Screen */}
      <mesh position={[w/2, 30, d/2]} castShadow>
        <boxGeometry args={[w, 20, 1.5]} />
        <meshStandardMaterial color="#0f172a" roughness={0.2} metalness={0.5} />
      </mesh>
    </group>
  );
};

const Plant3D = ({ item }) => {
  const w = item.width, d = item.height, rot = item.rotation || 0;
  const r = Math.min(w, d) / 2;
  return (
    <group position={[item.x, 0, item.y]} rotation={[0, -rot * Math.PI / 180, 0]}>
      {/* Pot */}
      <mesh position={[w/2, 7, d/2]} castShadow>
        <cylinderGeometry args={[r * 0.7, r * 0.5, 14, 8]} />
        <meshStandardMaterial color="#92400e" roughness={0.8} />
      </mesh>
      {/* Foliage */}
      <mesh position={[w/2, 26, d/2]} castShadow>
        <sphereGeometry args={[r * 1.1, 8, 8]} />
        <meshStandardMaterial color="#16a34a" roughness={0.9} />
      </mesh>
    </group>
  );
};

const Rug3D = ({ item }) => {
  const w = item.width, d = item.height, rot = item.rotation || 0;
  return (
    <group position={[item.x, 0, item.y]} rotation={[0, -rot * Math.PI / 180, 0]}>
      <mesh position={[w/2, 0.5, d/2]} receiveShadow>
        <boxGeometry args={[w, 1, d]} />
        <meshStandardMaterial color="#be123c" roughness={0.95} />
      </mesh>
      {/* Border */}
      <mesh position={[w/2, 0.6, d/2]} receiveShadow>
        <boxGeometry args={[w - 6, 0.3, d - 6]} />
        <meshStandardMaterial color="#9f1239" roughness={0.95} />
      </mesh>
    </group>
  );
};

const Stove3D = ({ item }) => {
  const w = item.width, d = item.height, rot = item.rotation || 0;
  return (
    <group position={[item.x, 0, item.y]} rotation={[0, -rot * Math.PI / 180, 0]}>
      <mesh position={[w/2, 17, d/2]} castShadow>
        <boxGeometry args={[w, 34, d]} />
        <meshStandardMaterial color="#57534e" roughness={0.5} metalness={0.3} />
      </mesh>
      {/* Burners */}
      {[[w*0.3, d*0.35], [w*0.7, d*0.35], [w*0.3, d*0.65], [w*0.7, d*0.65]].map(([bx, bz], i) => (
        <mesh key={i} position={[bx, 34.5, bz]} rotation={[-Math.PI/2, 0, 0]}>
          <ringGeometry args={[1.5, 3, 16]} />
          <meshStandardMaterial color="#1c1917" roughness={0.3} side={THREE.DoubleSide} />
        </mesh>
      ))}
    </group>
  );
};

const Fridge3D = ({ item }) => {
  const w = item.width, d = item.height, rot = item.rotation || 0;
  return (
    <group position={[item.x, 0, item.y]} rotation={[0, -rot * Math.PI / 180, 0]}>
      <mesh position={[w/2, 32, d/2]} castShadow>
        <boxGeometry args={[w, 64, d]} />
        <meshStandardMaterial color="#e2e8f0" roughness={0.3} metalness={0.4} />
      </mesh>
      {/* Handle */}
      <mesh position={[w - 2, 32, d + 0.5]}>
        <boxGeometry args={[1, 20, 1]} />
        <meshStandardMaterial color="#94a3b8" metalness={0.6} />
      </mesh>
      {/* Divider line (freezer) */}
      <mesh position={[w/2, 48, d + 0.2]}>
        <boxGeometry args={[w - 2, 0.8, 0.3]} />
        <meshStandardMaterial color="#94a3b8" />
      </mesh>
    </group>
  );
};

const Toilet3D = ({ item }) => {
  const w = item.width, d = item.height, rot = item.rotation || 0;
  return (
    <group position={[item.x, 0, item.y]} rotation={[0, -rot * Math.PI / 180, 0]}>
      {/* Bowl */}
      <mesh position={[w/2, 8, d * 0.55]} castShadow>
        <boxGeometry args={[w * 0.8, 16, d * 0.6]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.3} />
      </mesh>
      {/* Tank */}
      <mesh position={[w/2, 14, 3]} castShadow>
        <boxGeometry args={[w * 0.7, 22, 6]} />
        <meshStandardMaterial color="#f1f5f9" roughness={0.3} />
      </mesh>
    </group>
  );
};

const Tub3D = ({ item }) => {
  const w = item.width, d = item.height, rot = item.rotation || 0;
  return (
    <group position={[item.x, 0, item.y]} rotation={[0, -rot * Math.PI / 180, 0]}>
      {/* Outer shell */}
      <mesh position={[w/2, 12, d/2]} castShadow>
        <boxGeometry args={[w, 24, d]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.3} />
      </mesh>
      {/* Inner cavity */}
      <mesh position={[w/2, 14, d/2]}>
        <boxGeometry args={[w - 4, 20, d - 4]} />
        <meshStandardMaterial color="#dbeafe" roughness={0.2} />
      </mesh>
    </group>
  );
};

const Sink3D = ({ item }) => {
  const w = item.width, d = item.height, rot = item.rotation || 0;
  return (
    <group position={[item.x, 0, item.y]} rotation={[0, -rot * Math.PI / 180, 0]}>
      {/* Pedestal */}
      <mesh position={[w/2, 14, d/2]} castShadow>
        <boxGeometry args={[w * 0.3, 28, d * 0.3]} />
        <meshStandardMaterial color="#f1f5f9" roughness={0.3} />
      </mesh>
      {/* Basin */}
      <mesh position={[w/2, 29, d/2]} castShadow>
        <boxGeometry args={[w, 3, d]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.3} />
      </mesh>
      {/* Faucet */}
      <mesh position={[w/2, 34, 2]}>
        <boxGeometry args={[2, 8, 2]} />
        <meshStandardMaterial color="#94a3b8" metalness={0.7} roughness={0.2} />
      </mesh>
    </group>
  );
};

const Stairs3D = ({ item }) => {
  const w = item?.width || 10;
  const d = item?.height || 10;
  const rot = item?.rotation || 0;
  if (w <= 0 || d <= 0) return null;

  const numSteps   = 12;
  const stepHeight = WALL_HEIGHT / numSteps;
  const stepDepth  = d / numSteps;

  return (
    <group position={[item.x, 0, item.y]} rotation={[0, -rot * (Math.PI / 180), 0]}>
      {Array.from({ length: numSteps }).map((_, i) => (
        <mesh
          key={i}
          position={[w / 2, i * stepHeight + stepHeight / 2, d - (i * stepDepth + stepDepth / 2)]}
          castShadow receiveShadow
        >
          <boxGeometry args={[w, stepHeight, stepDepth]} />
          <meshStandardMaterial color="#94a3b8" roughness={0.8} />
          <Edges scale={1} color="#334155" />
        </mesh>
      ))}
    </group>
  );
};

// ── Furniture dispatcher ──────────────────────────────────────────────────────
const FURNITURE_MAP = {
  bed:      Bed3D,
  sofa:     Sofa3D,
  table:    Table3D,
  chair:    Chair3D,
  wardrobe: Wardrobe3D,
  tv:       TV3D,
  plant:    Plant3D,
  rug:      Rug3D,
  stove:    Stove3D,
  fridge:   Fridge3D,
  toilet:   Toilet3D,
  tub:      Tub3D,
  sink:     Sink3D,
  stairs:   Stairs3D,
};

const FurnitureItem3D = ({ item }) => {
  const Component = FURNITURE_MAP[item.type];
  if (!Component) return null;
  return <Component item={item} />;
};

// ── Ground floor ──────────────────────────────────────────────────────────────
const RealisticFloor = () => {
  const woodTexture = useTexture('/models/wood_diffuse.jpg');

  useMemo(() => {
    woodTexture.wrapS = THREE.RepeatWrapping;
    woodTexture.wrapT = THREE.RepeatWrapping;
    woodTexture.repeat.set(10, 10);
    woodTexture.colorSpace = THREE.SRGBColorSpace;
    woodTexture.anisotropy = 8;
  }, [woodTexture]);

  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[350, -1, 250]} receiveShadow>
      <planeGeometry args={[2000, 2000]} />
      <meshStandardMaterial map={woodTexture} color="#ffffff" roughness={0.72} metalness={0.02} />
    </mesh>
  );
};

// ── Textured scene wrapper (loads/creates all textures once) ──────────────────
const TexturedScene = ({ safeRooms, safeFurniture }) => {
  const woodTexture = useMemo(() => createWoodFloorTexture(), []);
  const tileTexture = useMemo(() => createTileTexture(), []);
  const wallTexture = useMemo(() => createPlasterTexture(), []);

  return (
    <>
      {safeRooms.map((room, i) => (
        <RoomBlock
          key={`room-${i}`}
          points={room.polygon}
          roomName={room.room_name || `Room ${i + 1}`}
          woodTexture={woodTexture}
          tileTexture={tileTexture}
          wallTexture={wallTexture}
        />
      ))}
      {safeFurniture.map((item, i) => (
        <FurnitureItem3D key={`furn-${i}`} item={item} />
      ))}
    </>
  );
};

// ── First-person WASD controller ──────────────────────────────────────────────
const FirstPersonController = () => {
  const controlsRef = useRef();
  const moveState = useRef({ forward: false, backward: false, left: false, right: false });

  useEffect(() => {
    const onKeyDown = (e) => {
      switch (e.code) {
        case 'KeyW': case 'ArrowUp':    moveState.current.forward  = true; break;
        case 'KeyS': case 'ArrowDown':  moveState.current.backward = true; break;
        case 'KeyA': case 'ArrowLeft':  moveState.current.left     = true; break;
        case 'KeyD': case 'ArrowRight': moveState.current.right    = true; break;
        default: break;
      }
    };
    const onKeyUp = (e) => {
      switch (e.code) {
        case 'KeyW': case 'ArrowUp':    moveState.current.forward  = false; break;
        case 'KeyS': case 'ArrowDown':  moveState.current.backward = false; break;
        case 'KeyA': case 'ArrowLeft':  moveState.current.left     = false; break;
        case 'KeyD': case 'ArrowRight': moveState.current.right    = false; break;
        default: break;
      }
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('keyup', onKeyUp);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  useFrame((state, delta) => {
    if (!controlsRef.current?.isLocked) return;

    const speed = 180 * delta;
    const camera = state.camera;
    const direction = new THREE.Vector3();
    camera.getWorldDirection(direction);
    direction.y = 0;
    direction.normalize();

    const right = new THREE.Vector3();
    right.crossVectors(direction, new THREE.Vector3(0, 1, 0)).normalize();

    if (moveState.current.forward)  camera.position.addScaledVector(direction, speed);
    if (moveState.current.backward) camera.position.addScaledVector(direction, -speed);
    if (moveState.current.left)     camera.position.addScaledVector(right, -speed);
    if (moveState.current.right)    camera.position.addScaledVector(right, speed);

    // Lock to eye height
    camera.position.y = 40;
  });

  return <PointerLockControls ref={controlsRef} />;
};

// ── Camera position manager ───────────────────────────────────────────────────
const CameraManager = ({ viewMode, fpStart }) => {
  const { camera } = useThree();
  const hasInit = useRef(false);

  useEffect(() => {
    if (viewMode === 'firstperson') {
      camera.position.set(fpStart[0], 40, fpStart[1]);
      camera.lookAt(fpStart[0] + 50, 40, fpStart[1]);
      camera.fov = 75;
      hasInit.current = true;
    } else {
      camera.position.set(0, 500, 600);
      camera.lookAt(0, 0, 0);
      camera.fov = 50;
      hasInit.current = false;
    }
    camera.updateProjectionMatrix();
  }, [viewMode, fpStart, camera]);

  return null;
};

// ── Main component ────────────────────────────────────────────────────────────
const FloorPlan3D = ({ layoutData = [], furnitureData = [], active = true }) => {
  const [viewMode, setViewMode] = useState('dollhouse');

  const safeRooms = useMemo(() => {
    if (!Array.isArray(layoutData)) return [];
    return layoutData
      .slice(0, MAX_ROOMS)
      .filter((room) => isValidPolygon(room?.polygon));
  }, [layoutData]);

  const safeFurniture = useMemo(() => {
    if (!Array.isArray(furnitureData)) return [];
    return furnitureData
      .filter((item) => item?.type !== 'door' && item?.type !== 'window')
      .filter(isValidItem)
      .slice(0, MAX_FURNITURE);
  }, [furnitureData]);

  // Compute centroid of all rooms for first-person starting position
  const fpStart = useMemo(() => {
    if (safeRooms.length === 0) return [0, 0];
    let totalX = 0, totalY = 0, count = 0;
    safeRooms.forEach((room) => {
      room.polygon.forEach(([x, y]) => {
        totalX += x; totalY += y; count++;
      });
    });
    // Offset by -350, -250 to match the group position
    return [totalX / count - 350, totalY / count - 250];
  }, [safeRooms]);

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        overflow: 'hidden',
        margin: '0 auto',
        backgroundColor: '#f0f4f8',
        position: 'relative',
      }}
    >
      {/* ── View Mode Toggle ── */}
      <div style={{
        position: 'absolute', top: 12, left: '50%', transform: 'translateX(-50%)',
        zIndex: 20, display: 'flex', gap: 4,
        background: 'rgba(15,23,42,0.85)', borderRadius: 10, padding: 4,
        backdropFilter: 'blur(8px)', border: '1px solid rgba(255,255,255,0.12)',
      }}>
        <button
          onClick={() => setViewMode('dollhouse')}
          style={{
            padding: '7px 16px', border: 'none', borderRadius: 7, cursor: 'pointer',
            fontSize: 12, fontWeight: 600, fontFamily: "'Inter', sans-serif",
            letterSpacing: '0.3px', transition: 'all 0.2s',
            background: viewMode === 'dollhouse' ? '#3b82f6' : 'transparent',
            color: viewMode === 'dollhouse' ? '#fff' : '#94a3b8',
          }}
        >
            Dollhouse
        </button>
        <button
          onClick={() => setViewMode('firstperson')}
          style={{
            padding: '7px 16px', border: 'none', borderRadius: 7, cursor: 'pointer',
            fontSize: 12, fontWeight: 600, fontFamily: "'Inter', sans-serif",
            letterSpacing: '0.3px', transition: 'all 0.2s',
            background: viewMode === 'firstperson' ? '#3b82f6' : 'transparent',
            color: viewMode === 'firstperson' ? '#fff' : '#94a3b8',
          }}
        >
            First Person
        </button>
      </div>

      {/* ── First-person instructions ── */}
      {viewMode === 'firstperson' && (
        <div style={{
          position: 'absolute', bottom: 16, left: '50%', transform: 'translateX(-50%)',
          zIndex: 20, background: 'rgba(15,23,42,0.82)', borderRadius: 10, padding: '8px 20px',
          backdropFilter: 'blur(8px)', border: '1px solid rgba(255,255,255,0.12)',
          color: '#e2e8f0', fontSize: 11, fontFamily: "'Inter', sans-serif",
          textAlign: 'center', whiteSpace: 'nowrap', pointerEvents: 'none',
        }}>
          🖱️ <strong>Click</strong> to look around &nbsp;·&nbsp; <strong>WASD</strong> to move &nbsp;·&nbsp; <strong>ESC</strong> to release mouse
        </div>
      )}

      <Canvas
        camera={{ position: [0, 500, 600], fov: 50 }}
        shadows
        frameloop={active ? 'always' : 'demand'}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
      >
        <Sky distance={450000} sunPosition={[300, 500, 200]} inclination={0} azimuth={0.25} />

        {/* Lighting */}
        <ambientLight intensity={0.7} />
        <directionalLight
          position={[400, 600, 300]}
          intensity={1.8}
          castShadow
          shadow-mapSize={[2048, 2048]}
          shadow-camera-left={-500}
          shadow-camera-right={500}
          shadow-camera-top={500}
          shadow-camera-bottom={-500}
        />
        <directionalLight position={[-200, 300, -100]} intensity={0.4} />
        <hemisphereLight skyColor="#b1e1ff" groundColor="#b97a20" intensity={0.3} />

        {/* Camera manager for view switching */}
        <CameraManager viewMode={viewMode} fpStart={fpStart} />

        <Suspense fallback={null}>
          <group position={[-350, 0, -250]}>
            <TexturedScene safeRooms={safeRooms} safeFurniture={safeFurniture} />
            <RealisticFloor />
          </group>
        </Suspense>

        {/* Conditional controls based on view mode */}
        {viewMode === 'dollhouse' ? (
          <OrbitControls
            makeDefault
            minPolarAngle={0.1}
            maxPolarAngle={Math.PI / 2 - 0.05}
            minDistance={100}
            maxDistance={1200}
          />
        ) : (
          <FirstPersonController />
        )}
      </Canvas>
    </div>
  );
};

export default FloorPlan3D;
