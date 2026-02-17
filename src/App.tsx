import React, { useEffect, useMemo, useRef, useState } from "react";
import { ThreeScene, type SceneHandles } from "./features/scene/ThreeScene";
import { AudioService } from "./features/audio/AudioService";
import { VisualizerController } from "./features/visualizer/VisualizerController";

function fmt(sec: number) {
  if (!Number.isFinite(sec)) return "0:00";
  const s = Math.max(0, sec);
  const m = Math.floor(s / 60);
  const r = Math.floor(s % 60);
  return `${m}:${String(r).padStart(2, "0")}`;
}

export default function App() {
  const audio = useMemo(() => new AudioService(), []);
  const controllerRef = useRef<VisualizerController | null>(null);

  const [handles, setHandles] = useState<SceneHandles | null>(null);

  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [fileName, setFileName] = useState("");

  const [volume, setVolume] = useState(1);

  const [sphereColor, setSphereColor] = useState("#ff0000");
  const [innerSphereColor, setInnerSphereColor] = useState("#ffffff");
  const [ringColor, setRingColor] = useState("#ffffff");

  // seek state
  const [duration, setDuration] = useState(0);
  const [curTime, setCurTime] = useState(0);
  const [seeking, setSeeking] = useState(false);

  // controller lifecycle (StrictMode safe)
  useEffect(() => {
    if (!handles) return;

    controllerRef.current?.stop();
    controllerRef.current = new VisualizerController(audio, handles);
    controllerRef.current.start();

    return () => {
      controllerRef.current?.stop();
      controllerRef.current = null;
    };
  }, [handles, audio]);

  // poll playback time
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      if (audio.isReady()) {
        const d = audio.getDuration();
        const t = audio.getCurrentTime();
        if (!seeking) setCurTime(t);
        setDuration(d);
        setPlaying(audio.isPlaying());
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [audio, seeking]);

  const onPickFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFileName(file.name);
    setPlaying(false);
    setReady(false);

    await audio.loadFile(file);
    audio.setVolume(volume);

    // apply colors once scene exists
    if (handles) {
      handles.setSphereColor(sphereColor);
      handles.setInnerSphereColor(innerSphereColor);
      handles.setRingColor(ringColor);
    }

    setReady(true);
  };

  const toggle = async () => {
    if (!ready) return;
    await audio.toggle();
    setPlaying(audio.isPlaying());
  };

  const onVolume = (v: number) => {
    setVolume(v);
    audio.setVolume(v);
  };

  const onSphereColor = (c: string) => {
    setSphereColor(c);
    handles?.setSphereColor(c);
  };

  const onInnerSphereColor = (c: string) => {
    setInnerSphereColor(c);
    handles?.setInnerSphereColor(c);
  };

  const onRingColor = (c: string) => {
    setRingColor(c);
    handles?.setRingColor(c);
  };

  const onSeek = (t: number) => {
    setCurTime(t);
    audio.setCurrentTime(t);
  };

  return (
    <div style={{ width: "100vw", height: "100vh", overflow: "hidden" }}>
      <ThreeScene onReady={setHandles} />

      <div
        style={{
          position: "absolute",
          left: 16,
          top: 16,
          padding: 12,
          background: "rgba(0,0,0,0.45)",
          border: "1px solid rgba(255,255,255,0.08)",
          borderRadius: 10,
          color: "white",
          width: 360,
          backdropFilter: "blur(6px)",
        }}
      >
        <div style={{ fontSize: 14, opacity: 0.9, marginBottom: 10 }}>
          Three.js Audio Visualiser
        </div>

        <input
          type="file"
          accept="audio/*"
          onChange={onPickFile}
          style={{ width: "100%" }}
        />

        <div style={{ marginTop: 10, fontSize: 12, opacity: 0.75 }}>
          {fileName ? `Loaded: ${fileName}` : "Pick an audio file."}
        </div>

        <button
          onClick={toggle}
          disabled={!ready}
          style={{
            marginTop: 12,
            width: "100%",
            padding: "10px 12px",
            borderRadius: 10,
            border: "1px solid rgba(255,255,255,0.12)",
            background: ready
              ? "rgba(255,255,255,0.08)"
              : "rgba(255,255,255,0.04)",
            color: "white",
            cursor: ready ? "pointer" : "not-allowed",
          }}
        >
          {playing ? "Pause" : "Play"}
        </button>

        {/* SEEK */}
        <div style={{ marginTop: 12, fontSize: 12, opacity: 0.85 }}>Seek</div>
        <input
          type="range"
          min={0}
          max={Math.max(0, duration)}
          step={0.01}
          value={Math.min(curTime, duration || curTime)}
          onMouseDown={() => setSeeking(true)}
          onMouseUp={() => setSeeking(false)}
          onTouchStart={() => setSeeking(true)}
          onTouchEnd={() => setSeeking(false)}
          onChange={(e) => onSeek(parseFloat(e.target.value))}
          style={{ width: "100%" }}
          disabled={!ready || duration <= 0}
        />
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            fontSize: 12,
            opacity: 0.75,
          }}
        >
          <span>{fmt(curTime)}</span>
          <span>{fmt(duration)}</span>
        </div>

        {/* VOLUME */}
        <div style={{ marginTop: 12, fontSize: 12, opacity: 0.85 }}>Volume</div>
        <input
          type="range"
          min={0}
          max={1}
          step={0.01}
          value={volume}
          onChange={(e) => onVolume(parseFloat(e.target.value))}
          style={{ width: "100%" }}
        />
        <div style={{ fontSize: 12, opacity: 0.65 }}>
          {Math.round(volume * 100)}%
        </div>

        {/* COLORS */}
        <div
          style={{
            marginTop: 12,
            display: "flex",
            gap: 12,
            alignItems: "center",
          }}
        >
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 12, opacity: 0.85 }}>Sphere</div>
            <input
              type="color"
              value={sphereColor}
              onChange={(e) => onSphereColor(e.target.value)}
              disabled={!handles}
              style={{
                width: "100%",
                height: 34,
                padding: 0,
                border: "none",
                background: "transparent",
              }}
            />
          </div>

          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 12, opacity: 0.85 }}>Inner</div>
            <input
              type="color"
              value={innerSphereColor}
              onChange={(e) => onInnerSphereColor(e.target.value)}
              disabled={!handles}
              style={{
                width: "100%",
                height: 34,
                padding: 0,
                border: "none",
                background: "transparent",
              }}
            />
          </div>

          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 12, opacity: 0.85 }}>Ring</div>
            <input
              type="color"
              value={ringColor}
              onChange={(e) => onRingColor(e.target.value)}
              disabled={!handles}
              style={{
                width: "100%",
                height: 34,
                padding: 0,
                border: "none",
                background: "transparent",
              }}
            />
          </div>
        </div>

        <div style={{ marginTop: 10, fontSize: 12, opacity: 0.6 }}>
          Note: formats depend on your browser. MP3/WAV are generally fine.
        </div>
      </div>
    </div>
  );
}
