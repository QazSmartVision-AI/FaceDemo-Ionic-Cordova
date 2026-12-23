import { Injectable } from '@angular/core';
import {
  deviceReady, qsvface, Face, FaceAttributes, FaceSdkEdition, FaceTemplate, QsvFace,
} from './qsvface';
import { licenseFor } from './licenses';
import { FaceStore, Person } from './face-store.service';

/** Match and liveness thresholds used across the app. */
export const MATCH_THRESHOLD = 0.8;
export const LIVENESS_THRESHOLD = 0.5;

export interface PhotoResult {
  face: Face;
  liveness: number;
  sharpness: number;
  template: FaceTemplate;
  /** A data: URI thumbnail of the detected face. */
  crop: string;
  attributes?: FaceAttributes;
  faceCount: number;
}

export interface Match {
  person: Person;
  score: number;
}

/** Owns the one QsvFace engine and the photo-analysis / identification helpers. */
@Injectable({ providedIn: 'root' })
export class QsvService {
  edition: FaceSdkEdition = 'basic';
  appId = '';
  licenseActivated = false;
  private engine?: QsvFace;
  private initPromise?: Promise<void>;
  private templateCache = new Map<string, FaceTemplate>();

  constructor(private store: FaceStore) {}

  get isPro(): boolean {
    return this.edition === 'pro';
  }

  init(): Promise<void> {
    if (!this.initPromise) this.initPromise = this.doInit();
    return this.initPromise;
  }

  private async doInit(): Promise<void> {
    await deviceReady();
    const q = qsvface();
    this.edition = await q.QsvFace.linkedEdition();
    this.appId = await q.QsvFace.applicationId();
    const ios = (window as any).cordova?.platformId === 'ios';
    const license = licenseFor(this.appId, ios);
    this.engine = await q.QsvFace.create(license);
    this.licenseActivated = true;
  }

  engineHandle(): QsvFace {
    if (!this.engine) throw new Error('The Face SDK is not ready yet.');
    return this.engine;
  }

  /** Detects the largest face in a base64 photo and returns its scores, template and thumbnail. */
  async analyzePhoto(base64: string, mirror = false): Promise<PhotoResult | null> {
    const q = qsvface();
    const engine = this.engineHandle();
    const image = await q.FaceImage.fromBase64(base64);
    try {
      const faces = await engine.detect(image);
      if (faces.length === 0) return null;
      const face = faces[0];
      const liveness = await engine.checkLiveness(image, face);
      const template = await engine.extractTemplate(image, face);
      const crop = await image.cropUri(
        { left: face.left, top: face.top, right: face.right, bottom: face.bottom },
        { size: 320, mirror }
      );
      let attributes: FaceAttributes | undefined;
      if (this.isPro) attributes = await engine.analyzeAttributes(image, face);
      return {
        face, liveness: liveness.score, sharpness: face.sharpness, template, crop, attributes,
        faceCount: faces.length,
      };
    } finally {
      await image.dispose();
    }
  }

  /** Analyzes every face in a photo: the crop, liveness and template of each one, in detection order. */
  async analyzeEachFace(base64: string, mirror = false): Promise<{ crop: string; liveness: number; template: FaceTemplate }[]> {
    const q = qsvface();
    const engine = this.engineHandle();
    const image = await q.FaceImage.fromBase64(base64);
    try {
      const faces = await engine.detect(image);
      const out: { crop: string; liveness: number; template: FaceTemplate }[] = [];
      for (const face of faces) {
        const liveness = await engine.checkLiveness(image, face);
        const template = await engine.extractTemplate(image, face);
        const crop = await image.cropUri(
          { left: face.left, top: face.top, right: face.right, bottom: face.bottom },
          { size: 320, mirror }
        );
        out.push({ crop, liveness: liveness.score, template });
      }
      return out;
    } finally {
      await image.dispose();
    }
  }

  /** The best verify score of a probe against all of a person's templates. */
  private scorePerson(probe: FaceTemplate, person: Person): number {
    const q = qsvface();
    let best = -1;
    for (const b64 of person.templates) {
      let enrolled = this.templateCache.get(b64);
      if (!enrolled) {
        enrolled = q.FaceTemplate.fromBase64(b64);
        this.templateCache.set(b64, enrolled);
      }
      const score = q.FaceTemplate.verify(probe, enrolled);
      if (score > best) best = score;
    }
    return best;
  }

  /** The closest enrolled person for a template, regardless of threshold.
   *  Returns null only when no one is enrolled. */
  search(template: FaceTemplate): Match | null {
    let best: Match | null = null;
    for (const person of this.store.all()) {
      const score = this.scorePerson(template, person);
      if (!best || score > best.score) best = { person, score };
    }
    return best;
  }

  /** Best enrolled match for a template, or null if none is at or above the threshold. */
  identify(template: FaceTemplate): Match | null {
    const best = this.search(template);
    return best && best.score >= MATCH_THRESHOLD ? best : null;
  }

  /** Best match from a raw base64 template (used by the live camera). */
  identifyBase64(base64: string): Match | null {
    return this.identify(qsvface().FaceTemplate.fromBase64(base64));
  }

  /** Closest enrolled person for a base64 template, regardless of threshold. */
  searchBase64(base64: string): Match | null {
    return this.search(qsvface().FaceTemplate.fromBase64(base64));
  }

  get enrolledCount(): number {
    return this.store.count();
  }

  invalidateCache() {
    this.templateCache.clear();
  }
}
