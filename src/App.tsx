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
    setReady(true);
  };

  const toggle = async () => {
    if (!ready) return;
    await audio.toggle();
    setPlaying((p) => !p);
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
      </div>
    </div>
  );
}
