import type { RecordedClip } from "@/types/prompter";
import { createSafeRecorder } from "@/lib/prompterUtils";

interface CropTarget {
  label: string;
  tag: "vertical" | "horizontal";
  w: number;
  h: number;
}

/**
 * Gera um recorte (9:16 ou 16:9) a partir de um vídeo já gravado em stream único.
 * Evita rodar dois encoders simultâneos durante a captura da câmera no celular.
 */
async function transcodeCrop(
  sourceUrl: string,
  target: CropTarget,
  stamp: string
): Promise<RecordedClip> {
  const video = document.createElement("video");
  video.src = sourceUrl;
  video.muted = false;
  video.playsInline = true;
  video.preload = "auto";

  await new Promise<void>((resolve, reject) => {
    video.onloadedmetadata = () => resolve();
    video.onerror = () => reject(new Error("Não foi possível carregar o vídeo para recorte."));
  });

  const canvas = document.createElement("canvas");
  canvas.width = target.w;
  canvas.height = target.h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Contexto 2D indisponível.");

  const outStream = canvas.captureStream(30);

  // Tenta capturar o áudio do elemento <video> via captureStream ou WebAudio
  let audioCtx: AudioContext | null = null;
  try {
    const vidWithCapture = video as HTMLVideoElement & {
      captureStream?: () => MediaStream;
      mozCaptureStream?: () => MediaStream;
    };
    const vStream = vidWithCapture.captureStream?.() || vidWithCapture.mozCaptureStream?.();
    if (vStream) {
      vStream.getAudioTracks().forEach((t) => outStream.addTrack(t));
    } else if (typeof AudioContext !== "undefined") {
      audioCtx = new AudioContext();
      const src = audioCtx.createMediaElementSource(video);
      const dest = audioCtx.createMediaStreamDestination();
      src.connect(dest);
      dest.stream.getAudioTracks().forEach((t) => outStream.addTrack(t));
    }
  } catch {
    // Segue sem áudio caso o navegador bloqueie captura interna
  }

  const { recorder, ext, mime } = createSafeRecorder(outStream, 5_500_000);
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  const done = new Promise<RecordedClip>((resolve) => {
    recorder.onstop = () => {
      outStream.getTracks().forEach((t) => t.stop());
      if (audioCtx) {
        audioCtx.close().catch(() => {});
      }
      const blob = new Blob(chunks, { type: mime });
      const url = URL.createObjectURL(blob);
      resolve({
        id: `${target.tag}-${Date.now()}`,
        label: target.label,
        tag: target.tag,
        blob,
        url,
        ext,
        filename: `leitura-invisivel-${target.tag}-${stamp}.${ext}`,
        width: target.w,
        height: target.h,
      });
    };
  });

  let raf = 0;
  const drawFrame = () => {
    if (video.paused || video.ended) return;
    const vw = video.videoWidth;
    const vh = video.videoHeight;
    if (vw && vh) {
      const scale = Math.max(target.w / vw, target.h / vh);
      const dw = vw * scale;
      const dh = vh * scale;
      ctx.drawImage(video, (target.w - dw) / 2, (target.h - dh) / 2, dw, dh);
    }
    raf = requestAnimationFrame(drawFrame);
  };

  video.currentTime = 0;
  recorder.start(400);
  await video.play();
  drawFrame();

  await new Promise<void>((resolve) => {
    video.onended = () => resolve();
  });

  cancelAnimationFrame(raf);
  if (recorder.state !== "inactive") {
    recorder.stop();
  }

  return done;
}

export async function generateDualClips(
  masterClip: RecordedClip,
  onProgress?: (stepLabel: string) => void
): Promise<RecordedClip[]> {
  const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-");
  const targets: CropTarget[] = [
    { label: "Vertical 9:16", tag: "vertical", w: 720, h: 1280 },
    { label: "Horizontal 16:9", tag: "horizontal", w: 1280, h: 720 },
  ];

  const results: RecordedClip[] = [];
  for (const t of targets) {
    onProgress?.(`Gerando ${t.label}...`);
    const clip = await transcodeCrop(masterClip.url, t, stamp);
    results.push(clip);
  }
  return results;
}
