// Typed access to the cordova-plugin-qsvface global (published at window.qsvface by the plugin's
// js-module). These mirror the plugin's own TypeScript definitions.

export type FaceErrorCode =
  | 'licenseInvalid' | 'licenseAppMismatch' | 'licenseExpired' | 'modelUnavailable'
  | 'invalidImage' | 'inferenceFailed' | 'invalidTemplate' | 'closed' | 'unsupported' | 'unknown';

export interface FaceError extends Error {
  readonly code: FaceErrorCode;
}

export type FaceSdkEdition = 'basic' | 'pro';

export interface Face {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly confidence: number;
  /** Face sharpness (OFIQ), 0..100, higher is sharper. */
  readonly sharpness: number;
}

export interface LivenessResult {
  readonly score: number;
}

export type Gender = 'female' | 'male';
export type Emotion = 'angry' | 'disgusted' | 'scared' | 'happy' | 'neutral' | 'sad' | 'surprised';

export interface FaceAttributes {
  readonly yaw: number;
  readonly pitch: number;
  readonly roll: number;
  readonly ageYears: number;
  readonly femaleScore: number;
  readonly maskScore: number;
  readonly glassesScore: number;
  readonly imageLeftEyeClosureScore: number;
  readonly imageRightEyeClosureScore: number;
  readonly gender: Gender;
  readonly hasMask: boolean;
  readonly hasGlasses: boolean;
  readonly isImageLeftEyeOpen: boolean;
  readonly isImageRightEyeOpen: boolean;
  readonly emotion: Emotion;
  emotionScore(emotion: Emotion): number;
}

export interface CropRegion { left: number; top: number; right: number; bottom: number; }
export interface CropOptions { size?: number; mirror?: boolean; quality?: number; }

export interface FaceImage {
  readonly id: number;
  readonly width: number;
  readonly height: number;
  cropBase64(region: CropRegion, opts?: CropOptions): Promise<string>;
  cropUri(region: CropRegion, opts?: CropOptions): Promise<string>;
  dispose(): Promise<void>;
}

export type FaceRef = Face | number;

export interface LiveFace {
  left: number;
  top: number;
  right: number;
  bottom: number;
  sharpness: number;
  liveness?: number;
  template?: string;
  crop?: string;
  attributes?: FaceAttributes;
}

export interface QsvFaceEvent {
  faces: LiveFace[];
  frameWidth: number;
  frameHeight: number;
  mirrored: boolean;
}

export interface StartCameraOptions {
  lensFacing?: 'front' | 'back';
  onFaces: (event: QsvFaceEvent) => void;
  onError?: (error: FaceError) => void;
}

export interface QsvFace {
  readonly handle: number;
  readonly edition: FaceSdkEdition;
  detect(image: FaceImage): Promise<Face[]>;
  checkLiveness(image: FaceImage, face: FaceRef): Promise<LivenessResult>;
  extractTemplate(image: FaceImage, face: FaceRef): Promise<FaceTemplate>;
  analyzeAttributes(image: FaceImage, face: FaceRef): Promise<FaceAttributes>;
  close(): Promise<void>;
  startCamera(opts: StartCameraOptions): void;
  stopCamera(): Promise<void>;
}

export interface FaceTemplate {
  readonly base64: string;
}

export interface QsvfacePlugin {
  QsvFace: {
    create(license: string): Promise<QsvFace>;
    linkedEdition(): Promise<FaceSdkEdition>;
    applicationId(): Promise<string>;
  };
  FaceImage: {
    fromFile(path: string, maxEdge?: number): Promise<FaceImage>;
    fromBase64(base64: string, maxEdge?: number): Promise<FaceImage>;
  };
  FaceTemplate: {
    fromBase64(base64: string): FaceTemplate;
    verify(a: FaceTemplate, b: FaceTemplate): number;
  };
}

let readyPromise: Promise<void> | null = null;

/** Resolves once Cordova's deviceready has fired (and the plugins are available). */
export function deviceReady(): Promise<void> {
  if (!readyPromise) {
    readyPromise = new Promise<void>((resolve) => {
      if ((window as any).qsvface) { resolve(); return; }
      document.addEventListener('deviceready', () => resolve(), false);
    });
  }
  return readyPromise;
}

/** The plugin API object. Call only after deviceReady(). */
export function qsvface(): QsvfacePlugin {
  const q = (window as any).qsvface as QsvfacePlugin | undefined;
  if (!q) throw new Error('cordova-plugin-qsvface is not available (is this running on a device?).');
  return q;
}
