import { qsvface, Face, FaceTemplate } from './qsvface';
import { QsvService, LIVENESS_THRESHOLD, MAX_IMAGE_EDGE } from './qsv.service';

/** The Face SDK steps for one photo, in order, with each call recorded in `log` for display. */
export interface PhotoAnalysis {
  faces: Face[];
  liveness: number | null;
  template: FaceTemplate | null;
  log: string;
  isLive: boolean;
}

/** Runs detect → checkLiveness → extractTemplate → (Pro) analyzeAttributes on a base64 photo. */
export async function analyzePhoto(qsv: QsvService, base64: string): Promise<PhotoAnalysis> {
  const engine = qsv.engineHandle();
  const image = await qsvface().FaceImage.fromBase64(base64, MAX_IMAGE_EDGE);
  try {
    const lines: string[] = [];
    const faces = await engine.detect(image);
    lines.push(`detect(photo) → ${faces.length === 1 ? '1 face' : `${faces.length} faces`}`);
    if (faces.length !== 1) {
      lines.push('→ needs exactly one face; skipped liveness and template');
      return { faces, liveness: null, template: null, log: lines.join('\n'), isLive: false };
    }
    const face = faces[0];
    lines.push(`face.sharpness → ${face.sharpness.toFixed(0)} (0–100)`);
    const liveness = (await engine.checkLiveness(image, face)).score;
    lines.push(`checkLiveness(photo, face) → score ${liveness.toFixed(2)}`);
    const template = await engine.extractTemplate(image, face);
    lines.push('extractTemplate(photo, face) → template');
    if (qsv.isPro) {
      const a = await engine.analyzeAttributes(image, face);
      const deg = (v: number) => `${v >= 0 ? '+' : ''}${Math.round(v)}°`;
      const cap = (x: string) => x[0].toUpperCase() + x.slice(1);
      lines.push(
        `analyzeAttributes(photo, face) → yaw ${deg(a.yaw)}, pitch ${deg(a.pitch)}, roll ${deg(a.roll)}\n` +
          `Estimated age ${Math.round(a.ageYears)} · ${cap(a.gender)}\n` +
          `${a.hasMask ? 'Mask' : 'No mask'} · ${a.hasGlasses ? 'Glasses' : 'No eyewear'}\n` +
          `Expression: ${cap(a.emotion)}`
      );
    }
    const isLive = liveness >= LIVENESS_THRESHOLD;
    lines.push(
      isLive
        ? `Liveness: LIVE (${liveness.toFixed(2)} ≥ ${LIVENESS_THRESHOLD})`
        : `Liveness: SPOOF (${liveness.toFixed(2)} < ${LIVENESS_THRESHOLD})`
    );
    return { faces, liveness, template, log: lines.join('\n'), isLive };
  } finally {
    await image.dispose();
  }
}
