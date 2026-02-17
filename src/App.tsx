import React, { useEffect, useMemo, useRef, useState } from "react";
import { ThreeScene, type SceneHandles } from "./features/scene/ThreeScene";
import { AudioService } from "./features/audio/AudioService";
import { VisualizerController } from "./features/visualizer/VisualizerController";

export default function App() {
  const audio = useMemo(() => new AudioService(), []);
  const controllerRef = useRef<VisualizerController | null>(null);

  const [handles, setHandles] = useState<SceneHandles | null>(null);
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [fileName, setFileName] = useState("");

  // UI Update 1: Add state for volume and colors
  const [volume, setVolume] = useState(1);

  const [sphereColor, setSphereColor] = useState("#8fb7ff");
  const [ringColor, setRingColor] = useState("#4fffd1");

  // Start/stop controller whenever handles change (StrictMode safe)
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

  const onPickFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFileName(file.name);
    setPlaying(false);
    setReady(false);

    await audio.loadFile(file);
    audio.setVolume(volume);
    setReady(true);
  };

  const toggle = async () => {
    if (!ready) return;
    await audio.toggle();
    setPlaying((p) => !p);
  };

  const onVolume = (v: number) => {
    setVolume(v);
    audio.setVolume(v);
  };

  const onSphereColor = (c: string) => {
    setSphereColor(c);
    handles?.setSphereColor(c);
  };

  const onRingColor = (c: string) => {
    setRingColor(c);
    handles?.setRingColor(c);
  };

  return (
    <div style={{ width: "100vw", height: "100vh", overflow: "hidden" }}>
      <ThreeScene onReady={setHandles} />

      {/* UI panel unchanged */}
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
      </div>
    </div>
  );
}
