import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { QsvService, MATCH_THRESHOLD } from '../sdk/qsv.service';
import { qsvface, FaceTemplate } from '../sdk/qsvface';
import { analyzePhoto } from '../sdk/photo-analysis';
import { pickPhoto, PhotoSource } from '../sdk/pick';
import { IONIC } from '../ui/ionic';

interface Person { name: string; template: FaceTemplate; }

@Component({
  standalone: true,
  selector: 'app-identify',
  imports: [CommonModule, ...IONIC],
  template: `
    <ion-header [translucent]="true">
      <ion-toolbar color="primary">
        <ion-buttons slot="start"><ion-back-button defaultHref="/home"></ion-back-button></ion-buttons>
        <ion-title>1:N Identification</ion-title>
      </ion-toolbar>
    </ion-header>

    <ion-content [fullscreen]="true" class="ion-padding">
      <p class="lead">
        1:N is built on 1:1: the new face's template is compared with every enrolled template
        using FaceTemplate.verify, and the highest score wins.
      </p>

      <div class="section">
        <div class="section-title">1. ENROLL FACES</div>
        <div class="count">{{ enrolled.length }} {{ enrolled.length === 1 ? 'person' : 'people' }} enrolled</div>
        <pre class="code">{{ enrollStatus || 'Add photos with one face each. Their templates are kept for the search.' }}</pre>
        <div class="pickers">
          <ion-button size="small" (click)="enroll('camera')"><ion-icon slot="start" name="camera-outline"></ion-icon>Camera</ion-button>
          <ion-button size="small" fill="outline" (click)="enroll('gallery')"><ion-icon slot="start" name="images-outline"></ion-icon>Gallery</ion-button>
        </div>
      </div>

      <div class="section">
        <div class="section-title">2. IDENTIFY A PHOTO</div>
        <pre class="code">{{ identifyStatus || 'Choose a photo to identify.' }}</pre>
        <div class="pickers">
          <ion-button size="small" (click)="identify('camera')"><ion-icon slot="start" name="camera-outline"></ion-icon>Camera</ion-button>
          <ion-button size="small" fill="outline" (click)="identify('gallery')"><ion-icon slot="start" name="images-outline"></ion-icon>Gallery</ion-button>
        </div>
      </div>

      <div class="section">
        <div class="section-title">1:N IDENTIFICATION</div>
        <div class="verdict" [class.ok]="verdictKnown" [class.bad]="verdictName === 'Unknown person'"
             [class.mute]="!verdictName">{{ verdictName || verdictMute }}</div>
        <pre class="code" *ngIf="verdictLog">{{ verdictLog }}</pre>
      </div>
    </ion-content>
  `,
  styles: [`
    .lead { color: var(--ion-color-medium); }
    .code { background: var(--ion-color-light); border-radius: 10px; padding: 12px; font-size: 12px;
      white-space: pre-wrap; overflow-x: auto; font-family: ui-monospace, Menlo, monospace; }
    .section { margin: 16px 0; }
    .section-title { font-size: .72rem; letter-spacing: .06em; color: var(--ion-color-medium); margin: 10px 0 6px; }
    .count { font-weight: 700; }
    .pickers { display: flex; gap: 8px; margin-top: 8px; }
    .verdict { font-size: 1.4rem; font-weight: 700; }
    .verdict.ok { color: var(--ion-color-success); } .verdict.bad { color: var(--ion-color-danger); }
    .verdict.mute { color: var(--ion-color-medium); font-size: 1.1rem; }
  `],
})
export class IdentifyPage implements OnInit {
  enrolled: Person[] = [];
  enrollStatus = '';
  identifyStatus = '';
  verdictName = '';
  verdictKnown = false;
  verdictMute = 'Waiting for a photo with one face';
  verdictLog = '';

  constructor(public qsv: QsvService, private cdr: ChangeDetectorRef) {}

  async ngOnInit() {
    try { await this.qsv.init(); } catch { /* ignore */ }
    this.cdr.detectChanges();
  }

  async enroll(source: PhotoSource) {
    const base64 = await pickPhoto(source);
    if (!base64) return;
    this.enrollStatus = 'Analyzing…';
    this.cdr.detectChanges();
    try {
      const a = await analyzePhoto(this.qsv, base64);
      this.enrollStatus = a.log;
      if (a.template) {
        const person = { name: `Person ${this.enrolled.length + 1}`, template: a.template };
        this.enrolled.push(person);
        this.enrollStatus += `\n→ enrolled as ${person.name}`;
      }
    } catch (e: any) {
      this.enrollStatus = `FaceError ${e?.code}: ${e?.message || e}`;
    }
    this.cdr.detectChanges();
  }

  async identify(source: PhotoSource) {
    const base64 = await pickPhoto(source);
    if (!base64) return;
    this.identifyStatus = 'Analyzing…';
    this.cdr.detectChanges();
    let probe: FaceTemplate | null = null;
    try {
      const a = await analyzePhoto(this.qsv, base64);
      this.identifyStatus = a.log;
      probe = a.faces.length === 1 ? a.template : null;
    } catch (e: any) {
      this.identifyStatus = `FaceError ${e?.code}: ${e?.message || e}`;
    }
    this.computeVerdict(probe);
    this.cdr.detectChanges();
  }

  private computeVerdict(probe: FaceTemplate | null) {
    this.verdictName = '';
    this.verdictLog = '';
    if (!probe) { this.verdictMute = 'No single face to identify'; return; }
    if (this.enrolled.length === 0) { this.verdictMute = 'No one enrolled yet'; return; }
    const verify = qsvface().FaceTemplate.verify;
    const matches = this.enrolled
      .map((p) => ({ p, score: verify(probe, p.template) }))
      .sort((a, b) => b.score - a.score);
    const best = matches[0];
    this.verdictKnown = best.score >= MATCH_THRESHOLD;
    this.verdictName = this.verdictKnown ? best.p.name : 'Unknown person';
    const lines = matches.slice(0, 3)
      .map((m) => `verify(probe, ${m.p.name}) → ${m.score.toFixed(2)}`).join('\n');
    this.verdictLog =
      `${lines}\nbest ${best.score.toFixed(2)} ${this.verdictKnown ? '≥' : '<'} ` +
      `threshold ${MATCH_THRESHOLD.toFixed(2)}\n${matches.length} templates compared`;
  }
}
