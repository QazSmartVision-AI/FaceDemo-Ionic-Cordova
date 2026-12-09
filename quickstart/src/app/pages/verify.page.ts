import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { QsvService, MATCH_THRESHOLD } from '../sdk/qsv.service';
import { qsvface, FaceTemplate } from '../sdk/qsvface';
import { analyzePhoto, PhotoAnalysis } from '../sdk/photo-analysis';
import { pickPhoto, PhotoSource } from '../sdk/pick';
import { IONIC } from '../ui/ionic';

interface Slot { analysis: PhotoAnalysis | null; status: string; }

@Component({
  standalone: true,
  selector: 'app-verify',
  imports: [CommonModule, ...IONIC],
  template: `
    <ion-header [translucent]="true">
      <ion-toolbar color="primary">
        <ion-buttons slot="start"><ion-back-button defaultHref="/home"></ion-back-button></ion-buttons>
        <ion-title>1:1 Verification</ion-title>
      </ion-toolbar>
    </ion-header>

    <ion-content [fullscreen]="true" class="ion-padding">
      <p class="lead">
        Choose a photo for each side. The app detects the face, checks liveness, extracts a
        template, and compares the two templates.
      </p>

      <div class="section" *ngFor="let s of slots; let i = index">
        <div class="section-title">PHOTO {{ i + 1 }}</div>
        <pre class="code">{{ s.status || ('Choose photo ' + (i + 1) + '.') }}</pre>
        <div class="pickers">
          <ion-button size="small" (click)="pick(i, 'camera')"><ion-icon slot="start" name="camera-outline"></ion-icon>Camera</ion-button>
          <ion-button size="small" fill="outline" (click)="pick(i, 'gallery')"><ion-icon slot="start" name="images-outline"></ion-icon>Gallery</ion-button>
        </div>
      </div>

      <div class="section">
        <div class="section-title">1:1 VERIFICATION</div>
        <div *ngIf="!ready()">
          <div class="verdict mute">Waiting for two faces</div>
          <p class="lead">Both photos need exactly one face. Then
            FaceTemplate.verify(template1, template2) compares them.</p>
        </div>
        <div *ngIf="ready()">
          <div class="verdict" [class.ok]="same" [class.bad]="!same">
            {{ same ? 'Same person' : 'Different people' }}
          </div>
          <pre class="code">{{ verdictLog }}</pre>
        </div>
      </div>
    </ion-content>
  `,
  styles: [`
    .lead { color: var(--ion-color-medium); }
    .code { background: var(--ion-color-light); border-radius: 10px; padding: 12px; font-size: 12px;
      white-space: pre-wrap; overflow-x: auto; font-family: ui-monospace, Menlo, monospace; }
    .section { margin: 16px 0; }
    .section-title { font-size: .72rem; letter-spacing: .06em; color: var(--ion-color-medium); margin: 10px 0 6px; }
    .pickers { display: flex; gap: 8px; margin-top: 8px; }
    .verdict { font-size: 1.4rem; font-weight: 700; }
    .verdict.ok { color: var(--ion-color-success); } .verdict.bad { color: var(--ion-color-danger); }
    .verdict.mute { color: var(--ion-color-medium); }
  `],
})
export class VerifyPage implements OnInit {
  slots: Slot[] = [{ analysis: null, status: '' }, { analysis: null, status: '' }];
  same = false;
  verdictLog = '';

  constructor(public qsv: QsvService, private cdr: ChangeDetectorRef) {}

  async ngOnInit() {
    try { await this.qsv.init(); } catch { /* ignore */ }
    this.cdr.detectChanges();
  }

  ready(): boolean {
    return !!(this.slots[0].analysis?.template && this.slots[1].analysis?.template);
  }

  async pick(i: number, source: PhotoSource) {
    const base64 = await pickPhoto(source);
    if (!base64) return;
    this.slots[i] = { analysis: null, status: 'Analyzing…' };
    this.cdr.detectChanges();
    try {
      const analysis = await analyzePhoto(this.qsv, base64);
      this.slots[i] = { analysis, status: analysis.log };
    } catch (e: any) {
      this.slots[i] = { analysis: null, status: `FaceError ${e?.code}: ${e?.message || e}` };
    }
    this.computeVerdict();
    this.cdr.detectChanges();
  }

  private computeVerdict() {
    const t1 = this.slots[0].analysis?.template;
    const t2 = this.slots[1].analysis?.template;
    if (!t1 || !t2) return;
    const score = qsvface().FaceTemplate.verify(t1 as FaceTemplate, t2 as FaceTemplate);
    this.same = score >= MATCH_THRESHOLD;
    const spoof = !this.slots[0].analysis!.isLive || !this.slots[1].analysis!.isLive;
    this.verdictLog =
      `FaceTemplate.verify(template1, template2) → ${score.toFixed(2)}\n` +
      `${score.toFixed(2)} ${this.same ? '≥' : '<'} threshold ${MATCH_THRESHOLD.toFixed(2)} (set by the app)` +
      (spoof ? '\nNote: at least one photo failed the liveness check.' : '');
  }
}
