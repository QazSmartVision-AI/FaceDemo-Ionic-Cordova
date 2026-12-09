import { Injectable } from '@angular/core';
import { deviceReady, qsvface, FaceSdkEdition, QsvFace } from './qsvface';
import { licenseFor } from './licenses';

/** Match and liveness thresholds (the app chooses these). */
export const MATCH_THRESHOLD = 0.8;
export const LIVENESS_THRESHOLD = 0.5;
export const MAX_IMAGE_EDGE = 1600;

/** Owns the one QsvFace engine. Creating it checks the license and loads the models. */
@Injectable({ providedIn: 'root' })
export class QsvService {
  edition: FaceSdkEdition = 'basic';
  appId = '';
  licenseActivated = false;
  activationLog = '';
  private engine?: QsvFace;
  private initPromise?: Promise<void>;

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
    try {
      this.engine = await q.QsvFace.create(license);
      this.licenseActivated = true;
      this.activationLog =
        `QsvFace.create(license)\n→ license activated, models loaded ` +
        `(${this.isPro ? 'Face SDK Pro' : 'Face SDK'})`;
    } catch (e: any) {
      this.licenseActivated = false;
      this.activationLog = `QsvFace.create(license)\nthrows FaceError ${e?.code}\n${e?.message || e}`;
      throw e;
    }
  }

  engineHandle(): QsvFace {
    if (!this.engine) throw new Error('The Face SDK is not ready yet.');
    return this.engine;
  }
}
