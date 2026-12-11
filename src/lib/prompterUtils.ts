import type { CameraFacing } from "@/types/prompter";

export function normalizeWord(word: string): string {
  return word
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, "");
}

export function countWords(text: string): number {
  const match = text.trim().match(/\S+/g);
  return match ? match.length : 0;
}

export function fmtTime(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function estimateSeconds(text: string, speed: number): number {
  const words = countWords(text);
  if (!words) return 0;
  const wpm = 55 + speed * 14;
  return (words / wpm) * 60;
}

export interface MimeCandidate {
  mime: string;
  ext: string;
}

export function getSupportedMimeCandidates(): MimeCandidate[] {
  const candidates: MimeCandidate[] = [
    { mime: "video/mp4;codecs=avc1.42E01E,mp4a.40.2", ext: "mp4" },
    { mime: "video/mp4;codecs=avc1.640028,mp4a.40.2", ext: "mp4" },
    { mime: "video/mp4", ext: "mp4" },
    { mime: "video/webm;codecs=vp8,opus", ext: "webm" },
    { mime: "video/webm;codecs=vp9,opus", ext: "webm" },
    { mime: "video/webm", ext: "webm" },
  ];

  const supported: MimeCandidate[] = [];
  if (typeof MediaRecorder !== "undefined") {
    for (const c of candidates) {
      try {
        if (MediaRecorder.isTypeSupported(c.mime)) {
          supported.push(c);
        }
      } catch {
        // ignore
      }
    }
  }
  supported.push({ mime: "", ext: "webm" });
  return supported;
}

export class CamFailure extends Error {
  kind: "unsupported" | "timeout";
  constructor(kind: "unsupported" | "timeout") {
    super(kind);
    this.kind = kind;
    this.name = "CamFailure";
  }
}

function getUserMediaWithTimeout(constraints: MediaStreamConstraints): Promise<MediaStream> {
  const promise = navigator.mediaDevices.getUserMedia(constraints);
  let timer: ReturnType<typeof setTimeout>;

  const timeout = new Promise<MediaStream>((_, reject) => {
    timer = setTimeout(() => {
      promise
        .then((stream) => stream.getTracks().forEach((t) => t.stop()))
        .catch(() => {});
      reject(new CamFailure("timeout"));
    }, 20000);
  });

  return Promise.race([promise, timeout]).then(
    (stream) => {
      clearTimeout(timer);
      return stream;
    },
    (err) => {
      clearTimeout(timer);
      throw err;
    }
  );
}

export interface AcquiredCamera {
  stream: MediaStream;
  noMic: boolean;
}

export async function acquireCameraStream(facing: CameraFacing): Promise<AcquiredCamera> {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    throw new CamFailure("unsupported");
  }

  const audio: MediaTrackConstraints = {
    echoCancellation: true,
    noiseSuppression: true,
  };

  try {
    const stream = await getUserMediaWithTimeout({
      video: {
        facingMode: { ideal: facing },
        width: { ideal: 1280 },
        height: { ideal: 720 },
        frameRate: { ideal: 30 },
      },
      audio,
    });
    return { stream, noMic: stream.getAudioTracks().length === 0 };
  } catch (firstErr: unknown) {
    if (firstErr instanceof CamFailure) throw firstErr;
    const name = firstErr instanceof Error ? firstErr.name : "";

    if (
      name === "OverconstrainedError" ||
      name === "NotFoundError" ||
      name === "NotReadableError" ||
      name === "AbortError"
    ) {
      try {
        const stream = await getUserMediaWithTimeout({
          video: { facingMode: { ideal: facing } },
          audio: true,
        });
        return { stream, noMic: stream.getAudioTracks().length === 0 };
      } catch {
        const stream = await getUserMediaWithTimeout({
          video: true,
          audio: false,
        });
        return { stream, noMic: true };
      }
    }

    if (name === "NotAllowedError" || name === "SecurityError") {
      try {
        const stream = await getUserMediaWithTimeout({
          video: { facingMode: { ideal: facing } },
          audio: false,
        });
        return { stream, noMic: true };
      } catch {
        throw firstErr;
      }
    }

    throw firstErr;
  }
}

export function camErrorMessage(err: unknown): string {
  if (err instanceof CamFailure) {
    if (err.kind === "unsupported") {
      return "Este navegador não libera a câmera nesta página. Abra em HTTPS no Chrome (Android) ou Safari (iPhone). Enquanto isso, use o modo 'Só texto'.";
    }
    if (err.kind === "timeout") {
      return "A câmera demorou demais para responder. Toque em 'Tentar de novo' e confirme a permissão de câmera e microfone.";
    }
  }

  const name = err instanceof Error ? err.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") {
    return "Câmera e microfone bloqueados. Toque em 'Tentar de novo' e escolha Permitir, ou libere nas configurações do navegador.";
  }
  if (name === "NotFoundError" || name === "OverconstrainedError") {
    return "Nenhuma câmera disponível encontrada. Feche outros apps que estejam usando a câmera e tente de novo.";
  }
  if (name === "NotReadableError" || name === "AbortError") {
    return "A câmera está ocupada por outro aplicativo. Feche apps de vídeo/foto e tente novamente.";
  }

  return `Não foi possível abrir a câmera${name ? ` (${name})` : ""}. Tente novamente.`;
}

export function createSafeRecorder(
  stream: MediaStream,
  targetBitrate: number
): { recorder: MediaRecorder; ext: string; mime: string } {
  const candidates = getSupportedMimeCandidates();
  let lastError: unknown = null;

  for (const cand of candidates) {
    const optionsList: MediaRecorderOptions[] = cand.mime
      ? [
          {
            mimeType: cand.mime,
            videoBitsPerSecond: targetBitrate,
            audioBitsPerSecond: 128000,
          },
          { mimeType: cand.mime },
        ]
      : [{}];

    for (const opts of optionsList) {
      try {
        const recorder = new MediaRecorder(stream, opts);
        return {
          recorder,
          ext: cand.ext,
          mime: recorder.mimeType || cand.mime || "video/webm",
        };
      } catch (e) {
        lastError = e;
      }
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error("MediaRecorder não suportado neste navegador.");
}

export async function requestScreenWakeLock(): Promise<WakeLockSentinel | null> {
  if (typeof navigator === "undefined" || !("wakeLock" in navigator)) {
    return null;
  }
  try {
    return await navigator.wakeLock.request("screen");
  } catch {
    return null;
  }
}

export async function releaseScreenWakeLock(sentinel: WakeLockSentinel | null): Promise<void> {
  if (!sentinel) return;
  try {
    await sentinel.release();
  } catch {
    // ignore
  }
}

export function isIOS(): boolean {
  if (typeof navigator === "undefined") return false;
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
}
