import React, { useCallback, useEffect, useRef, useState } from "react";
import Scene from "./Scene";
import { labels, models, imageUrl } from "./config";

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

const INSTRUCTION = "Press the switch to change the model";

export default function App() {
  const [positions, setPositions] = useState([0, 0, 0]);
  const [mode, setMode] = useState(2);
  const [view, setView] = useState({ name: "isometric" });
  const [selected, setSelected] = useState("isometric"); // cleared once the box is turned by hand
  // On a tall, narrow window the close-up is limited by width, so the panel stops short of the
  // buttons and they keep their usual colors; only a wider window runs the panel under them.
  const [wide, setWide] = useState(() => window.matchMedia("(min-aspect-ratio: 1/1)").matches);
  useEffect(() => {
    const query = window.matchMedia("(min-aspect-ratio: 1/1)");
    const onChange = () => setWide(query.matches);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);
  const [screensaver, setScreensaver] = useState([0, 0, 0]); // null or the combination being shown; the box starts in screensaver mode
  const [shown, setShown] = useState({ url: null, missing: false });
  const idleTimer = useRef();
  // A line of text that briefly takes the place of the view buttons
  const [hint, setHint] = useState(null);
  const [hintShown, setHintShown] = useState(false);
  const hintTimer = useRef();
  const hintShownRef = useRef(false);
  const showHint = useCallback((text, ms) => {
    clearTimeout(hintTimer.current);
    const reveal = () => {
      setHint(text);
      setHintShown(true);
      hintShownRef.current = true;
      hintTimer.current = setTimeout(hideHint, ms);
    };
    reveal(); // if a line is already up, the text just swaps in place
  }, []);
  const hideHint = useCallback(() => {
    clearTimeout(hintTimer.current);
    hintShownRef.current = false;
    setHintShown(false);
  }, []);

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

  // starts in the screensaver, so there is nothing to wake until a control is touched
  useEffect(() => () => clearTimeout(idleTimer.current), []);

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

  // Keys 1, 2 and 3 step the three dials, like clicking them; 4 presses the model switch
  const nextMode = useRef(() => {});
  useEffect(() => {
    const onKey = (event) => {
      if (event.metaKey || event.ctrlKey || event.altKey || event.repeat) return;
      const dial = ["1", "2", "3"].indexOf(event.key);
      if (dial >= 0) clickDial(dial);
      if (event.key === "4") nextMode.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [clickDial]);

  const changeMode = (next) => {
    wake();
    if (next !== mode) {
      click(0.55);
      showHint(models[next].version, 1500);
    }
    setMode(next);
  };

  nextMode.current = () => changeMode((mode + 1) % models.length);

  const lcdLines = [
    screensaver ? "*** SCREEN-SAVER ***" : "*** INTER-ACTIVE ***",
    labels[0][coords[0]],
    labels[1][coords[1]],
    labels[2][coords[2]]
  ];

  return (
    <main className={`page${view.name === "screen" && wide ? " close" : ""}`}>
      <Scene
        image={shown.url}
        lcdLines={lcdLines}
        positions={positions}
        mode={mode}
        view={view}
        onDial={setDial}
        onDialClick={clickDial}
        onMode={() => nextMode.current()}
        onOrbit={() => setSelected(null)}
        onFacing={(behind) => (behind ? showHint(INSTRUCTION, 2000) : hideHint())}
      />
      <div className="blur">
        <i />
        <i />
        <i />
      </div>
      <p className={`hint${hintShown ? " shown" : ""}${hint === INSTRUCTION ? " instruction" : ""}`} aria-live="polite">
        {hint}
      </p>
      <nav className={`views${hintShown ? " hidden" : ""}`} aria-label="View">
        {["isometric", "front", "screen", "back"].map((name) => (
          <button
            type="button"
            key={name}
            aria-pressed={selected === name}
            onClick={(event) => {
              event.currentTarget.blur(); // no focus state: only the selected view is marked
              setView({ name });
              setSelected(name);
            }}
          >
            {name}
          </button>
        ))}
      </nav>
    </main>
  );
}
