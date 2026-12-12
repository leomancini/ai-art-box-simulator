import React, { useMemo, useRef } from "react";
import woodUrl from "./assets/wood.webp";
import { litPath, gridPath, COLS, ROWS, PITCH_X, PITCH_Y } from "./lcdFont";

// All dimensions in millimetres, taken from the Onshape part studio (Front
// Frame, Wood) and the laser file for the wood plate. Origin is the top-left
// corner of the frame, looking straight at the front.
const W = 206;
const H = 256;
const FRAME_R = 8; // outer corner radius
const RIDGE = { x: 5, y: 5, w: 196, h: 246, r: 31 }; // top of the bevels; also the wood plate outline
const FRONT_R = 3; // corner radius of the flat front face
const OPENING = { x: 10, y: 10, w: 186, h: 236, r: 26 }; // where the wood shows
const SCREWS = [
  [9.6, 9.6],
  [W - 9.6, 9.6],
  [9.6, H - 9.6],
  [W - 9.6, H - 9.6]
];
const SCREEN = { x: 28, y: 28.43, w: 150, h: 84, r: 8 };
const LCD = { x: 65, y: 145, w: 76, h: 26 };
const KNOBS = [
  [46.46, 214.67],
  [103, 214.67],
  [159.54, 214.67]
];
const KNOB_FOOTPRINT = 21;
export const STEP_DEG = 30; // 1P6T rotary switch: 6 stops, 30 degrees apart
export const angleFor = (position) => -75 + STEP_DEG * position;

const rrect = ({ x, y, w, h, r }) =>
  `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 -${r} ${r}h-${
    w - 2 * r
  }a${r} ${r} 0 0 1 -${r} -${r}v-${h - 2 * r}a${r} ${r} 0 0 1 ${r} -${r}z`;

// Four flat-shaded faces of a bevel running around a rectangle, mitred at 45 degrees
function Facets({ top, right, bottom, left }) {
  const o = 12; // overshoot so the blur never fades inside the clip
  const k = W / 2;
  return (
    <g filter="url(#soften)">
      <polygon fill={top} points={`${-o},${-o} ${W + o},${-o} ${W - k},${k} ${k},${k}`} />
      <polygon fill={bottom} points={`${-o},${H + o} ${W + o},${H + o} ${W - k},${H - k} ${k},${H - k}`} />
      <polygon fill={left} points={`${-o},${-o} ${k},${k} ${k},${H - k} ${-o},${H + o}`} />
      <polygon fill={right} points={`${W + o},${-o} ${W - k},${k} ${W - k},${H - k} ${W + o},${H + o}`} />
    </g>
  );
}

function Screw({ x, y }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle r="3.3" fill="#5b5f63" />
      <circle r="2.9" fill="url(#screwHead)" />
      <g transform="rotate(20)" stroke="#2c2e30" strokeWidth="0.7" strokeLinecap="round">
        <line x1="-1.7" x2="1.7" />
        <line y1="-1.7" y2="1.7" />
      </g>
    </g>
  );
}

function Knob({ index, x, y, position, label, onChange, onClick }) {
  const drag = useRef(null);
  const hit = useRef(null);

  const positionFromPointer = (event) => {
    const box = hit.current.getBoundingClientRect();
    const dx = event.clientX - (box.left + box.width / 2);
    const dy = event.clientY - (box.top + box.height / 2);
    const degrees = (Math.atan2(dx, -dy) * 180) / Math.PI; // 0 = straight up
    if (Math.abs(degrees) > 130) return null; // below the end stops
    return Math.max(0, Math.min(5, Math.round((degrees + 75) / STEP_DEG)));
  };

  const handlers = {
    onPointerDown: (event) => {
      event.currentTarget.setPointerCapture(event.pointerId);
      drag.current = { x: event.clientX, y: event.clientY, moved: false };
    },
    onPointerMove: (event) => {
      const state = drag.current;
      if (!state) return;
      if (!state.moved && Math.hypot(event.clientX - state.x, event.clientY - state.y) < 6) return;
      state.moved = true;
      const next = positionFromPointer(event);
      if (next !== null && next !== position) onChange(index, next);
    },
    onPointerUp: () => {
      const state = drag.current;
      drag.current = null;
      if (state && !state.moved) onClick(index);
    },
    onPointerCancel: () => {
      drag.current = null;
    },
    onKeyDown: (event) => {
      const step = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[event.key];
      if (step) {
        event.preventDefault();
        onChange(index, Math.max(0, Math.min(5, position + step)));
      } else if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        onClick(index);
      }
    }
  };

  return (
    <g
      className="knob"
      transform={`translate(${x} ${y})`}
      role="slider"
      tabIndex={0}
      aria-label={`${label} dial`}
      aria-valuemin={1}
      aria-valuemax={6}
      aria-valuenow={position + 1}
      {...handlers}
    >
      {/* mounting nut and washer */}
      <circle r="7.2" fill="#8d9094" />
      <circle r="6.2" fill="#b9bcc0" />
      {/* soft shadow the knob casts on the wood */}
      <ellipse cx="2.2" cy="3.2" rx="13.5" ry="13.5" fill="#000" opacity="0.38" filter="url(#knobShadow)" />
      <g className="knob-body" style={{ transform: `rotate(${angleFor(position)}deg)` }}>
        <path
          d="M-6 8.5Q-6 13.5 0 13.5Q6 13.5 6 8.5L3.4 -15.5Q3.2 -19 0 -19Q-3.2 -19 -3.4 -15.5Z"
          fill="#000"
          opacity="0.3"
          transform="translate(1.6 2.4)"
          filter="url(#knobShadow)"
        />
        <circle r="11" fill="url(#knobSkirt)" />
        <circle r="11" fill="none" stroke="#000" strokeWidth="0.5" opacity="0.6" />
        <path
          d="M-6 8.5Q-6 13.5 0 13.5Q6 13.5 6 8.5L3.4 -15.5Q3.2 -19 0 -19Q-3.2 -19 -3.4 -15.5Z"
          fill="url(#knobBar)"
          stroke="#000"
          strokeWidth="0.35"
        />
        <path d="M-1.6 -16.5L-3 8.5" stroke="#fff" strokeWidth="0.9" strokeLinecap="round" opacity="0.28" />
        <path d="M0 -17.6L0 -12.5" stroke="#f1f1f1" strokeWidth="1.1" strokeLinecap="round" opacity="0.85" />
      </g>
      <circle ref={hit} r={KNOB_FOOTPRINT} fill="transparent" />
    </g>
  );
}

export default function Box({ image, missing, lcdLines, positions, onDial, onDialClick, dialLabels }) {
  const lit = useMemo(() => litPath(lcdLines), [lcdLines]);
  const grid = useMemo(() => gridPath(), []);
  const lcdTextW = (COLS - 1) * PITCH_X + 2.92;
  const lcdTextH = (ROWS - 1) * PITCH_Y + 4.72;

  return (
    <svg className="box" viewBox={`-6 -4 ${W + 12} ${H + 14}`} xmlns="http://www.w3.org/2000/svg">
      <defs>
        <filter id="soften" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="1.6" />
        </filter>
        <filter id="knobShadow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="1.8" />
        </filter>
        <filter id="blur3" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="2.4" />
        </filter>
        <filter id="blur1" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="1.1" />
        </filter>
        <filter id="lcdGlow" x="-10%" y="-30%" width="120%" height="160%">
          <feGaussianBlur stdDeviation="0.35" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <filter id="dropShadow" x="-20%" y="-20%" width="140%" height="150%">
          <feGaussianBlur stdDeviation="3.2" />
        </filter>
        <clipPath id="clipOuter">
          <rect width={W} height={H} rx={FRAME_R} />
        </clipPath>
        <clipPath id="clipRidge">
          <path d={rrect(RIDGE)} />
        </clipPath>
        <clipPath id="clipOpening">
          <path d={rrect(OPENING)} />
        </clipPath>
        <clipPath id="clipScreen">
          <path d={rrect(SCREEN)} />
        </clipPath>
        <clipPath id="clipLcd">
          <rect x={LCD.x} y={LCD.y} width={LCD.w} height={LCD.h} />
        </clipPath>
        <radialGradient id="screwHead" cx="35%" cy="30%" r="80%">
          <stop offset="0" stopColor="#f4f5f6" />
          <stop offset="0.6" stopColor="#a9adb1" />
          <stop offset="1" stopColor="#6d7175" />
        </radialGradient>
        <radialGradient id="knobSkirt" cx="36%" cy="28%" r="85%">
          <stop offset="0" stopColor="#5a5a5c" />
          <stop offset="0.35" stopColor="#1d1d1f" />
          <stop offset="1" stopColor="#050505" />
        </radialGradient>
        <linearGradient id="knobBar" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#2b2b2d" />
          <stop offset="0.3" stopColor="#4a4a4d" />
          <stop offset="0.55" stopColor="#141415" />
          <stop offset="1" stopColor="#020202" />
        </linearGradient>
        <linearGradient id="lcdBack" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#1f44e6" />
          <stop offset="0.5" stopColor="#2a52ff" />
          <stop offset="1" stopColor="#1b3bd2" />
        </linearGradient>
        <linearGradient id="glare" x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.16" />
          <stop offset="0.35" stopColor="#fff" stopOpacity="0.03" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* shadow on the wall */}
      <rect x="1" y="5" width={W - 2} height={H} rx={FRAME_R} fill="#000" opacity="0.32" filter="url(#dropShadow)" />

      {/* 3D-printed frame: outer bevel, flat corner pads, inner bevel */}
      <g clipPath="url(#clipOuter)">
        <Facets top="#d3d6d9" left="#bfc2c6" right="#989ca1" bottom="#84888d" />
      </g>
      <rect x={RIDGE.x} y={RIDGE.y} width={RIDGE.w} height={RIDGE.h} rx={FRONT_R} fill="#b4b7bb" />
      <g clipPath="url(#clipRidge)">
        <Facets top="#868a8f" left="#9a9ea3" right="#c2c5c9" bottom="#d6d9dc" />
      </g>
      <rect width={W} height={H} rx={FRAME_R} fill="none" stroke="#6f7377" strokeWidth="0.4" />
      {SCREWS.map(([x, y]) => (
        <Screw key={`${x}-${y}`} x={x} y={y} />
      ))}

      {/* wood plate */}
      <g clipPath="url(#clipOpening)">
        <image
          href={woodUrl}
          x={RIDGE.x}
          y={RIDGE.y}
          width={RIDGE.w}
          height={RIDGE.h}
          preserveAspectRatio="xMidYMid slice"
        />
        {/* shadow from the frame, which stands proud of the wood */}
        <path
          d={`M-20 -20h${W + 40}v${H + 40}h-${W + 40}z${rrect(OPENING)}`}
          fillRule="evenodd"
          fill="#1a0a02"
          opacity="0.55"
          transform="translate(1.2 1.8)"
          filter="url(#blur3)"
        />
      </g>

      {/* 7 inch display behind its cutout */}
      <path d={rrect(SCREEN)} fill="#050505" />
      <g clipPath="url(#clipScreen)">
        {image && (
          <image
            href={image}
            x={SCREEN.x}
            y={SCREEN.y}
            width={SCREEN.w}
            height={SCREEN.h}
            preserveAspectRatio="xMidYMid slice"
          />
        )}
        {missing && (
          <text className="no-image" x={SCREEN.x + SCREEN.w / 2} y={SCREEN.y + SCREEN.h / 2 + 1.5} textAnchor="middle">
            IMAGE NOT GENERATED YET
          </text>
        )}
        <path d={rrect(SCREEN)} fill="url(#glare)" />
        <path
          d={`M0 0h${W}v${H}h-${W}z${rrect(SCREEN)}`}
          fillRule="evenodd"
          fill="#000"
          opacity="0.75"
          transform="translate(0.9 1.4)"
          filter="url(#blur1)"
        />
      </g>
      <path d={rrect(SCREEN)} fill="none" stroke="#2b1408" strokeWidth="0.7" />

      {/* 20x4 character LCD */}
      <rect x={LCD.x} y={LCD.y} width={LCD.w} height={LCD.h} fill="url(#lcdBack)" />
      <g clipPath="url(#clipLcd)">
        <g transform={`translate(${LCD.x + (LCD.w - lcdTextW) / 2} ${LCD.y + (LCD.h - lcdTextH) / 2})`}>
          <path d={grid} fill="#1632c4" opacity="0.55" />
          <path d={lit} fill="#f2f6ff" filter="url(#lcdGlow)" />
        </g>
        <path
          d={`M0 0h${W}v${H}h-${W}zM${LCD.x} ${LCD.y}h${LCD.w}v${LCD.h}h-${LCD.w}z`}
          fillRule="evenodd"
          fill="#000"
          opacity="0.7"
          transform="translate(0.7 1.1)"
          filter="url(#blur1)"
        />
      </g>
      <rect x={LCD.x} y={LCD.y} width={LCD.w} height={LCD.h} fill="none" stroke="#2b1408" strokeWidth="0.7" />

      {KNOBS.map(([x, y], index) => (
        <Knob
          key={index}
          index={index}
          x={x}
          y={y}
          position={positions[index]}
          label={dialLabels[index]}
          onChange={onDial}
          onClick={onDialClick}
        />
      ))}
    </svg>
  );
}
