import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IONIC } from '../ui/ionic';

interface Step {
  title: string;
  text?: string[];
  bullets?: string[];
  code?: string;
}

/**
 * Quickstart: how to add the Face SDK, a first detection, liveness and comparison, the options and
 * the usual problems. The same steps as the other Face SDK demos, with the Ionic calls.
 */
@Component({
  standalone: true,
  selector: 'app-quickstart',
  imports: [CommonModule, ...IONIC],
  template: `
    <ion-header [translucent]="true">
      <ion-toolbar color="primary">
        <ion-buttons slot="start"><ion-back-button defaultHref="/home"></ion-back-button></ion-buttons>
        <ion-title>Quickstart</ion-title>
      </ion-toolbar>
    </ion-header>

    <ion-content [fullscreen]="true">
      <div class="body">
        <p class="intro">Detect, check and compare faces on the device, in a photo or a camera frame.</p>

        <div class="step" *ngFor="let s of steps; let i = index">
          <div class="head">
            <span class="badge">{{ i + 1 }}</span>
            <span class="title">{{ s.title }}</span>
          </div>
          <p class="text" *ngFor="let t of s.text ?? []">{{ t }}</p>
          <ul class="bullets" *ngIf="s.bullets">
            <li *ngFor="let b of s.bullets">{{ b }}</li>
          </ul>
          <pre class="code" *ngIf="s.code">{{ s.code }}</pre>
        </div>
      </div>
    </ion-content>
  `,
  styles: [`
    :host { --navy: #0A2A5C; --ink: #191C20; --mute: #44474E; --primary: #1F5FC9; }
    ion-content { --background: #F6F8FE; }
    .body { padding: 16px 20px 32px; }
    .intro { color: var(--mute); font-size: 15px; line-height: 21px; margin: 0 0 16px; }
    .step { background: #fff; border-radius: 16px; padding: 16px; margin-bottom: 16px; }
    .head { display: flex; align-items: center; gap: 10px; margin-bottom: 8px; }
    .badge { width: 28px; height: 28px; border-radius: 14px; background: var(--primary); color: #fff;
      display: inline-flex; align-items: center; justify-content: center; font-weight: 700; flex: none; }
    .title { color: var(--ink); font-size: 17px; font-weight: 700; }
    .text { color: var(--ink); font-size: 15px; line-height: 21px; margin: 4px 0; }
    .bullets { color: var(--ink); font-size: 14px; line-height: 20px; padding-left: 20px; margin: 4px 0; }
    .bullets li { margin: 3px 0; }
    .code { background: #F6F8FE; border: 1px solid #E0E2EC; border-radius: 10px; padding: 12px;
      margin: 8px 0 0; overflow-x: auto; font-size: 13px; line-height: 19px; color: var(--ink);
      white-space: pre; font-family: Menlo, Consolas, monospace; }
  `],
})
export class QuickstartPage {
  steps: Step[] = [
    {
      title: 'Add the SDK',
      text: [
        'This app uses the cordova-plugin-qsvface-pro plugin, listed in config.xml. The plugin includes the Android AAR and the iOS XCFramework, and the models are inside them.',
        "The SDK checks the license when the engine is created, for this app's application ID or bundle identifier.",
      ],
    },
    {
      title: 'Create the engine',
      text: ['Create one engine and share it. The app creates it once, with its license.'],
      code: `const engine = this.qsv.engineHandle();          // the shared QsvFace, created once
const q = qsvface();
const image = await q.FaceImage.fromBase64(base64); // a photo, scaled down for analysis`,
    },
    {
      title: 'Detect and check a face',
      text: ['detect returns the faces, largest first. An empty list means no face was found.'],
      code: `const faces = await engine.detect(image);
if (faces.length === 0) return null;
const face = faces[0];

const liveness = await engine.checkLiveness(image, face);
const live = liveness.score >= 0.5;   // a live face scores high
const sharpness = face.sharpness;     // 0..100, higher is sharper`,
    },
    {
      title: 'Extract a template and compare',
      text: ["A template is the face's features. Compare two templates for a 1:1 verification."],
      code: `const template = await engine.extractTemplate(image, face);
const score = q.FaceTemplate.verify(enrolled, template);   // same person when score >= 0.80`,
    },
    {
      title: 'Live camera',
      text: [
        'The live page in Face Demo uses the plugin\'s native camera view. It runs the SDK on each preview frame and reports the faces, so the page can draw the face boxes.',
      ],
    },
    {
      title: 'Store a template',
      text: ['Save a template as base64 text and load it back later. Templates never leave the device.'],
      code: `const saved = template.base64;
const restored = q.FaceTemplate.fromBase64(saved);`,
    },
    {
      title: 'Face attributes (Face SDK Pro)',
      text: ['Head pose, estimated age, gender, mask, glasses, eye state and expression come from the same detected face.'],
      code: `const attributes = await engine.analyzeAttributes(image, face);
const yaw = attributes.yaw;                   // head pose, degrees
const age = Math.round(attributes.ageYears);`,
    },
    {
      title: 'Thresholds',
      bullets: [
        'Liveness (0.5): a live face scores at least this. Lower it only with care.',
        'Match (0.80): two templates of the same person score at least this.',
        'Sharpness (0..100): higher is sharper. Blurred photos match less reliably.',
      ],
    },
    {
      title: 'Troubleshooting',
      bullets: [
        'License error (FaceError): the license is missing, is for another application ID or bundle identifier, or has expired. The code says which: licenseInvalid, licenseAppMismatch or licenseExpired.',
        'Missing models or native library: check that the plugin is in config.xml and that the app was rebuilt after adding it.',
        'No face found: use a photo where the face is larger and well lit.',
        'Low liveness: the face may be a photo or a screen, or the light is poor.',
        "The emulator's camera is a virtual scene; use a device for real faces.",
      ],
    },
  ];
}
