import { QsvService, MATCH_THRESHOLD } from './qsv.service';
import { FaceStore } from './face-store.service';
import { randomName } from './names';

/** The result for one face in a photo with several faces (enroll). */
export interface EnrollOutcome {
  crop: string; // data: URI of the face crop
  name: string;
  added: boolean; // true when the face matched an enrolled person and was added to them
  score?: number;
  photoCount: number;
}

/**
 * Enrolls every face in a photo with more than one face, with no name prompt. A face that matches an
 * enrolled person (score at or above MATCH_THRESHOLD) is added to that person; any other face becomes a
 * new person with a random name. Faces are handled in order.
 */
export async function batchEnroll(
  qsv: QsvService, store: FaceStore, base64: string, mirror = false
): Promise<EnrollOutcome[]> {
  const faces = await qsv.analyzeEachFace(base64, mirror);
  const taken = store.list().map((p) => p.name);
  const outcomes: EnrollOutcome[] = [];
  for (const f of faces) {
    const best = qsv.search(f.template);
    if (best && best.score >= MATCH_THRESHOLD) {
      const person = store.enroll(best.person.name, f.template.base64, f.crop);
      outcomes.push({ crop: f.crop, name: person.name, added: true, score: best.score, photoCount: person.templates.length });
    } else {
      const name = randomName(taken);
      taken.push(name);
      const person = store.enroll(name, f.template.base64, f.crop);
      outcomes.push({ crop: f.crop, name: person.name, added: false, photoCount: person.templates.length });
    }
    qsv.invalidateCache(); // the next face is compared with this enrollment too
  }
  return outcomes;
}
