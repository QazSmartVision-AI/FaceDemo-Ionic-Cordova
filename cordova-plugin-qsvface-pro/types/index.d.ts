// TypeScript definitions for cordova-plugin-qsvface. The runtime object is published by the
// plugin's js-module at `window.qsvface` (and via `cordova.require('cordova-plugin-qsvface.qsvface')`).

export type FaceErrorCode =
  | 'licenseInvalid'
  | 'licenseAppMismatch'
  | 'licenseExpired'
  | 'modelUnavailable'
  | 'invalidImage'
  | 'inferenceFailed'
  | 'invalidTemplate'
  | 'closed'
  | 'unsupported'
  | 'unknown';

export interface FaceError extends Error {
  readonly code: FaceErrorCode;
}

export type FaceSdkEdition = 'basic' | 'pro';

/** A face found by QsvFace.detect. Use it only with the image it was found in. */
export interface Face {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  /** Detector confidence, 0..1. */
  readonly confidence: number;
  /** Face sharpness (OFIQ), 0..100, higher is sharper. Measures blur only. */
  readonly sharpness: number;
}

export interface LivenessResult {
  /** 0..1, higher is more likely a live person. */
  readonly score: number;
}

export type Gender = 'female' | 'male';
export type Emotion =
  | 'angry'
  | 'disgusted'
  | 'scared'
  | 'happy'
  | 'neutral'
  | 'sad'
  | 'surprised';

/** Face attributes from QsvFace.analyzeAttributes (Face SDK Pro). */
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

export interface CropRegion {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface CropOptions {
  size?: number;
  mirror?: boolean;
  quality?: number;
}

/** An image prepared for the SDK. It lives on the native side, so call dispose(). */
export interface FaceImage {
  readonly id: number;
  readonly width: number;
  readonly height: number;
  cropBase64(region: CropRegion, opts?: CropOptions): Promise<string>;
  cropUri(region: CropRegion, opts?: CropOptions): Promise<string>;
  dispose(): Promise<void>;
}

export type FaceRef = Face | number;

/** One face from the live camera. Coordinates are in frame pixels. */
export interface LiveFace {
  left: number;
  top: number;
  right: number;
  bottom: number;
  sharpness: number;
  /** Present only when exactly one face is in frame. */
  liveness?: number;
  /** Base64 template, present only when exactly one face is in frame. */
  template?: string;
  /** A JPEG data: URI crop of the face (front camera: mirrored), single face only. */
  crop?: string;
  /** Face SDK Pro only. */
  attributes?: FaceAttributes;
}

export interface QsvFaceEvent {
  faces: LiveFace[];
  frameWidth: number;
  frameHeight: number;
  /** True for the front camera (preview mirrored): flip x when drawing boxes. */
  mirrored: boolean;
}

export interface StartCameraOptions {
  lensFacing?: 'front' | 'back';
  onFaces: (event: QsvFaceEvent) => void;
  onError?: (error: FaceError) => void;
}

/** The Face SDK. Create one instance and reuse it. Every call runs on a background thread. */
export interface QsvFace {
  readonly handle: number;
  readonly edition: FaceSdkEdition;
  detect(image: FaceImage): Promise<Face[]>;
  checkLiveness(image: FaceImage, face: FaceRef): Promise<LivenessResult>;
  extractTemplate(image: FaceImage, face: FaceRef): Promise<FaceTemplate>;
  /** Face SDK Pro only; rejects with FaceError 'unsupported' in Face SDK. */
  analyzeAttributes(image: FaceImage, face: FaceRef): Promise<FaceAttributes>;
  close(): Promise<void>;
  /** Starts the real-time live camera (preview shown behind the transparent WebView). */
  startCamera(opts: StartCameraOptions): void;
  stopCamera(): Promise<void>;
}

export interface QsvFaceStatic {
  create(license: string): Promise<QsvFace>;
  linkedEdition(): Promise<FaceSdkEdition>;
  applicationId(): Promise<string>;
}

export interface FaceImageStatic {
  fromFile(path: string, maxEdge?: number): Promise<FaceImage>;
  fromBase64(base64: string, maxEdge?: number): Promise<FaceImage>;
}

export interface FaceTemplate {
  readonly base64: string;
}

export interface FaceTemplateStatic {
  fromBase64(base64: string): FaceTemplate;
  /** Similarity of two templates, 0..1. Your app chooses the match threshold. */
  verify(a: FaceTemplate, b: FaceTemplate): number;
}

export interface QsvfacePlugin {
  QsvFace: QsvFaceStatic;
  FaceImage: FaceImageStatic;
  FaceTemplate: FaceTemplateStatic;
  FaceError: { new (code: FaceErrorCode, message: string): FaceError };
  FaceAttributes: { new (m: any): FaceAttributes };
}

declare global {
  interface Window {
    qsvface: QsvfacePlugin;
  }
  const qsvface: QsvfacePlugin;
}

export {};
