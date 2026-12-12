import React, { useCallback, useEffect, useRef, useState } from "react";
import Box from "./Box";
import { prompts, labels, dialNames, models, imageUrl } from "./config";

const SCREENSAVER_AFTER_MS = 5 * 60 * 1000; // same as the firmware
const SCREENSAVER_INTERVAL_MS = 3000;

// A short mechanical click, synthesized so there is no audio file to load
let audio;
function click(pitch = 1) {
  try {
    audio ??= new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === "suspended") audio.resume();
    const length = Math.floor(audio.sampleRate * 0.03);
    const buffer = audio.createBuffer(1, length, audio.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 6);
    const source = audio.createBufferSource();
    source.buffer = buffer;
    const filter = audio.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 2200 * pitch;
    filter.Q.value = 0.9;
    const gain = audio.createGain();
    gain.gain.value = 0.5;
    source.connect(filter).connect(gain).connect(audio.destination);
    source.start();
  } catch {
    // no audio available; the simulator works silently
  }
}

const preloaded = new Map();
function preload(url) {
  if (!preloaded.has(url)) {
    preloaded.set(
      url,
      new Promise((resolve) => {
        const img = new Image();
        img.onload = () => resolve(true);
        img.onerror = () => resolve(false);
        img.src = url;
      })
    );
  }
  return preloaded.get(url);
}

function ModelSwitch({ value, onChange }) {
  return (
    <div className="mode" role="radiogroup" aria-label="Image model">
      <div className="mode-title">MODEL</div>
      <div className="mode-body">
        <button
          type="button"
          className="mode-slot"
          aria-label="Next model"
          onClick={() => onChange((value + 1) % models.length)}
        >
          <span className="mode-nub" style={{ transform: `translateX(${value * 100}%)` }} />
        </button>
        <div className="mode-labels">
          {models.map((model, index) => (
            <button
              type="button"
              key={model.id}
              role="radio"
              aria-checked={index === value}
              className={index === value ? "on" : ""}
              onClick={() => onChange(index)}
            >
              {model.name}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const [positions, setPositions] = useState([0, 0, 0]);
  const [mode, setMode] = useState(2);
  const [screensaver, setScreensaver] = useState(null); // null or the combination being shown
  const [shown, setShown] = useState({ url: null, missing: false });
  const idleTimer = useRef();

  const coords = screensaver || positions;
  const model = models[mode];
  const url = imageUrl(model.id, coords);

  // Swap the picture only once it has loaded, like the device's image cache
  useEffect(() => {
    let current = true;
    preload(url).then((ok) => {
      if (current) setShown({ url: ok ? url : null, missing: !ok });
    });
    return () => {
      current = false;
    };
  }, [url]);

  // Warm the images one click away on each dial
  useEffect(() => {
    positions.forEach((position, dial) => {
      for (const step of [-1, 1]) {
        const next = [...positions];
        next[dial] = (position + step + 6) % 6;
        preload(imageUrl(model.id, next));
      }
    });
  }, [positions, model.id]);

  const wake = useCallback(() => {
    setScreensaver(null);
    clearTimeout(idleTimer.current);
    idleTimer.current = setTimeout(() => setScreensaver((s) => s || [...positionsRef.current]), SCREENSAVER_AFTER_MS);
  }, []);

  const positionsRef = useRef(positions);
  positionsRef.current = positions;

  useEffect(() => {
    wake();
    return () => clearTimeout(idleTimer.current);
  }, [wake]);

  // Screensaver walks through all 216 combinations in order
  useEffect(() => {
    if (!screensaver) return;
    const timer = setTimeout(() => {
      const [a, b, c] = screensaver;
      const n = (a * 36 + b * 6 + c + 1) % 216;
      setScreensaver([Math.floor(n / 36), Math.floor(n / 6) % 6, n % 6]);
    }, SCREENSAVER_INTERVAL_MS);
    return () => clearTimeout(timer);
  }, [screensaver]);

  const setDial = useCallback(
    (dial, position) => {
      wake();
      setPositions((old) => {
        if (old[dial] === position) return old;
        click(1 + dial * 0.08);
        const next = [...old];
        next[dial] = position;
        return next;
      });
    },
    [wake]
  );

  const clickDial = useCallback(
    (dial) => setDial(dial, (positionsRef.current[dial] + 1) % 6),
    [setDial]
  );

  const changeMode = (next) => {
    wake();
    if (next !== mode) click(0.55);
    setMode(next);
  };

  const lcdLines = [
    screensaver ? "*** SCREEN-SAVER ***" : "*** INTER-ACTIVE ***",
    labels[0][coords[0]],
    labels[1][coords[1]],
    labels[2][coords[2]]
  ];

  return (
    <main className="page">
      <Box
        image={shown.url}
        missing={shown.missing}
        lcdLines={lcdLines}
        positions={positions}
        onDial={setDial}
        onDialClick={clickDial}
        dialLabels={dialNames}
      />

      <div className="below">
        <div className="tape">TURN DIALS TO CHANGE PROMPT</div>

        <div className="controls">
          <section className="placard">
            <h1>AI ART BOX</h1>
            <p className="prompt">
              <span>{prompts[0][coords[0]]}</span>, in the style of a <span>{prompts[1][coords[1]]}</span>, with someone{" "}
              <span>{prompts[2][coords[2]]}</span>.
            </p>
            <p className="meta">
              {model.maker} {model.name} · image {coords[0] * 36 + coords[1] * 6 + coords[2] + 1} of 216
            </p>
          </section>
          <ModelSwitch value={mode} onChange={changeMode} />
        </div>
      </div>
    </main>
  );
}
