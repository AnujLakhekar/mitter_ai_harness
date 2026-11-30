import { useCallback, useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { mergePcmChunks, resamplePcm, SPEECH_SAMPLE_RATE } from "./audioUtils";

export type ParakeetStatus =
  | "idle"
  | "caching"
  | "loading"
  | "ready"
  | "recording"
  | "transcribing"
  | "error";

const MODEL_FOLDER = "parakeet-v3-int8";

function getErrorMessage(error: unknown) {
  if (error instanceof DOMException) {
    if (error.name === "NotAllowedError" || error.name === "SecurityError") {
      return "Microphone access was denied. Allow microphone access and try again.";
    }
    if (error.name === "NotFoundError") {
      return "No microphone was found. Connect a microphone and try again.";
    }
  }

  return error instanceof Error ? error.message : "Voice transcription failed.";
}

export function useParakeet() {
  const [status, setStatus] = useState<ParakeetStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const modelLoadedRef = useRef(false);
  const modelPromiseRef = useRef<Promise<void> | null>(null);
  const audioChunksRef = useRef<Float32Array[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const contextRef = useRef<AudioContext | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const silentGainRef = useRef<GainNode | null>(null);
  const isCapturingRef = useRef(false);
  const startRequestRef = useRef(0);
  const statusRef = useRef<ParakeetStatus>("idle");
  const isMountedRef = useRef(true);
  const isStartingRef = useRef(false);

  const updateStatus = useCallback((nextStatus: ParakeetStatus) => {
    statusRef.current = nextStatus;
    if (isMountedRef.current) setStatus(nextStatus);
  }, []);

  const cleanupAudio = useCallback(async () => {
    isCapturingRef.current = false;

    if (processorRef.current) {
      processorRef.current.onaudioprocess = null;
      try {
        processorRef.current.disconnect();
      } catch {
        // The node may already be disconnected.
      }
      processorRef.current = null;
    }

    for (const node of [sourceRef.current, silentGainRef.current]) {
      if (!node) continue;
      try {
        node.disconnect();
      } catch {
        // The node may already be disconnected.
      }
    }
    sourceRef.current = null;
    silentGainRef.current = null;

    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;

    const context = contextRef.current;
    contextRef.current = null;
    if (context && context.state !== "closed") {
      await context.close().catch(() => undefined);
    }
  }, []);

  useEffect(() => {
    isMountedRef.current = true;

    return () => {
      isMountedRef.current = false;
      startRequestRef.current += 1;
      audioChunksRef.current = [];
      void cleanupAudio();
    };
  }, [cleanupAudio]);

  const loadModel = useCallback(async () => {
    if (modelLoadedRef.current) return;
    if (modelPromiseRef.current) return modelPromiseRef.current;

    setError(null);
    updateStatus("loading");

    const loading = invoke<string>("load_parakeet_model", {
      modelFolder: MODEL_FOLDER,
    }).then(() => {
      modelLoadedRef.current = true;
      if (
        !isStartingRef.current &&
        (statusRef.current === "loading" || statusRef.current === "idle")
      ) {
        updateStatus("ready");
      }
    });
    modelPromiseRef.current = loading;

    try {
      await loading;
    } catch (loadError) {
      modelPromiseRef.current = null;
      if (isMountedRef.current) setError(getErrorMessage(loadError));
      updateStatus("error");
      throw loadError;
    }
  }, [updateStatus]);

  useEffect(() => {
    void loadModel().catch(() => undefined);
  }, [loadModel]);

  const startRecording = useCallback(async () => {
    if (
      statusRef.current === "recording" ||
      statusRef.current === "transcribing" ||
      isStartingRef.current
    ) {
      return;
    }

    const requestId = ++startRequestRef.current;
    isStartingRef.current = true;
    setError(null);
    audioChunksRef.current = [];
    updateStatus("loading");

    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error("Microphone capture is not available in this browser.");
      }

      const modelPromise = loadModel();
      void modelPromise.catch(() => undefined);
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      if (requestId !== startRequestRef.current || statusRef.current === "error") {
        stream.getTracks().forEach((track) => track.stop());
        isStartingRef.current = false;
        return;
      }
      streamRef.current = stream;

      const context = new AudioContext({ sampleRate: SPEECH_SAMPLE_RATE });
      contextRef.current = context;
      if (context.state === "suspended") await context.resume();
      if (requestId !== startRequestRef.current) {
        await cleanupAudio();
        return;
      }

      const source = context.createMediaStreamSource(stream);
      const processor = context.createScriptProcessor(4096, 1, 1);
      const silentGain = context.createGain();
      silentGain.gain.value = 0;

      processor.onaudioprocess = (event) => {
        if (isCapturingRef.current) {
          audioChunksRef.current.push(
            new Float32Array(event.inputBuffer.getChannelData(0)),
          );
        }
      };

      source.connect(processor);
      processor.connect(silentGain);
      silentGain.connect(context.destination);
      sourceRef.current = source;
      processorRef.current = processor;
      silentGainRef.current = silentGain;
      isCapturingRef.current = true;
      isStartingRef.current = false;
      updateStatus("recording");

      void modelPromise.catch(async (modelError) => {
        if (requestId !== startRequestRef.current || !isCapturingRef.current) return;
        audioChunksRef.current = [];
        await cleanupAudio();
        setError(getErrorMessage(modelError));
        updateStatus("error");
      });
    } catch (recordingError) {
      isStartingRef.current = false;
      audioChunksRef.current = [];
      await cleanupAudio();
      setError(getErrorMessage(recordingError));
      updateStatus("error");
    }
  }, [cleanupAudio, loadModel, updateStatus]);

  const stopAndTranscribe = useCallback(async () => {
    if (statusRef.current !== "recording") return null;

    const sampleRate = contextRef.current?.sampleRate ?? SPEECH_SAMPLE_RATE;
    const capturedAudio = mergePcmChunks(audioChunksRef.current);
    audioChunksRef.current = [];
    updateStatus("transcribing");
    setError(null);
    await cleanupAudio();

    if (!capturedAudio.length) {
      setError("No audio was captured. Check your microphone and try again.");
      updateStatus(modelLoadedRef.current ? "ready" : "loading");
      return null;
    }

    try {
      if (!modelLoadedRef.current) await modelPromiseRef.current;
      if (!modelLoadedRef.current) {
        throw new Error("The speech model is not ready. Try recording again.");
      }

      const pcm = await resamplePcm(capturedAudio, sampleRate);
      const text = await invoke<string>("transcribe_audio", {
        samples: Array.from(pcm),
      });
      const cleanedText = text.trim();

      if (!cleanedText) {
        setError("No speech was detected. Try speaking closer to the microphone.");
      }
      updateStatus("ready");
      return cleanedText || null;
    } catch (transcriptionError) {
      setError(getErrorMessage(transcriptionError));
      updateStatus("error");
      return null;
    }
  }, [cleanupAudio, updateStatus]);

  const cancelRecording = useCallback(() => {
    startRequestRef.current += 1;
    isStartingRef.current = false;
    const currentStatus = statusRef.current;

    if (currentStatus === "recording") {
      audioChunksRef.current = [];
      void cleanupAudio();
      setError(null);
      updateStatus(modelLoadedRef.current ? "ready" : "idle");
    } else if (currentStatus === "loading") {
      setError(null);
      updateStatus(modelLoadedRef.current ? "ready" : "idle");
    }
  }, [cleanupAudio, updateStatus]);

  const toggleRecording = useCallback(async () => {
    if (statusRef.current === "recording") return stopAndTranscribe();
    if (statusRef.current === "transcribing") return null;
    if (isStartingRef.current) {
      cancelRecording();
      return null;
    }

    await startRecording();
    return null;
  }, [cancelRecording, startRecording, stopAndTranscribe]);

  return {
    status,
    error,
    modelProgress: null,
    loadModel,
    startRecording,
    stopAndTranscribe,
    cancelRecording,
    toggleRecording,
  };
}