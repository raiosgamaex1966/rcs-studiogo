export type VideoFormat = "vertical" | "horizontal" | "ambos";
export type CameraFacing = "user" | "environment";
export type TextAlign = "left" | "center";

export interface PrompterSettings {
  speed: number;
  fontSize: number;
  lineHeight: number;
  backdrop: number;
  areaHeight: number;
  textAlign: TextAlign;
  mirrorText: boolean;
  mirrorRecording: boolean;
  countdown: number;
  format: VideoFormat;
  facing: CameraFacing;
  voice: boolean;
  guide: boolean;
}

export const DEFAULT_SETTINGS: PrompterSettings = {
  speed: 7,
  fontSize: 34,
  lineHeight: 1.35,
  backdrop: 0.45,
  areaHeight: 46,
  textAlign: "center",
  mirrorText: false,
  mirrorRecording: false,
  countdown: 3,
  format: "vertical",
  facing: "user",
  voice: false,
  guide: true,
};

export interface ScriptItem {
  id: string;
  title: string;
  body: string;
  updated_at: string;
}

export interface RecordedClip {
  id: string;
  label: string;
  tag: "vertical" | "horizontal";
  blob: Blob;
  url: string;
  ext: string;
  filename: string;
  width: number;
  height: number;
}

export interface TutorialItem {
  id: string;
  title: string;
  description: string;
  duration: string;
  videoUrl?: string;
}

export type VoiceStatus = "idle" | "listening" | "unsupported" | "error";
