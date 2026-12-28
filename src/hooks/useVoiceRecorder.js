import { useEffect, useRef, useState } from 'react';

/* Records a voice note from the microphone and hands it back as a File. */
export default function useVoiceRecorder(onReady, onDenied) {
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const recorder = useRef(null);
  const keep = useRef(false);

  useEffect(() => {
    if (!recording) return undefined;
    const timer = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [recording]);

  const stop = (send) => {
    keep.current = send;
    if (recorder.current?.state === 'recording') recorder.current.stop();
    setRecording(false);
  };

  // Leaving the screen releases the microphone without sending.
  useEffect(() => () => { keep.current = false; if (recorder.current?.state === 'recording') recorder.current.stop(); }, []);

  const start = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      const chunks = [];
      rec.ondataavailable = (e) => chunks.push(e.data);
      rec.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        if (!keep.current || !chunks.length) return;
        const type = (rec.mimeType || 'audio/webm').split(';')[0];
        const ext = type.includes('mp4') ? 'm4a' : type.includes('ogg') ? 'ogg' : 'webm';
        onReady(new File(chunks, `voice-${Date.now()}.${ext}`, { type }));
      };
      recorder.current = rec;
      rec.start();
      setSeconds(0);
      setRecording(true);
    } catch {
      onDenied();
    }
  };

  return { recording, seconds, start, stop };
}
