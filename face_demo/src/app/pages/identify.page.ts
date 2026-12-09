import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { QsvService, PhotoResult, Match, LIVENESS_THRESHOLD } from '../sdk/qsv.service';
import { pickPhoto, PhotoSource } from '../sdk/pick';
import { AttributesCardComponent } from '../ui/attributes-card.component';
import { ScorePillsComponent } from '../ui/score-pills.component';
import { IONIC } from '../ui/ionic';

@Component({
  standalone: true,
  selector: 'app-identify',
  imports: [CommonModule, ...IONIC, AttributesCardComponent, ScorePillsComponent],
  template: `
    <ion-header [translucent]="true">
      <ion-toolbar color="primary">
        <ion-buttons slot="start"><ion-back-button defaultHref="/home"></ion-back-button></ion-buttons>
        <ion-title>Identify from a photo</ion-title>
      </ion-toolbar>
    </ion-header>

    <ion-content [fullscreen]="true" class="ion-padding">
      <div class="pickers" *ngIf="!result">
        <ion-button expand="block" (click)="pick('camera')" [disabled]="busy">
          <ion-icon slot="start" name="camera-outline"></ion-icon>Take a photo
        </ion-button>
        <ion-button expand="block" fill="outline" (click)="pick('gallery')" [disabled]="busy">
          <ion-icon slot="start" name="images-outline"></ion-icon>Choose from gallery
        </ion-button>
      </div>

      <div class="center" *ngIf="busy"><ion-spinner></ion-spinner><span>Analyzing…</span></div>
      <div class="msg" *ngIf="message">{{ message }}</div>

      <div *ngIf="result">
        <div class="faces">
          <div class="face"><img [src]="result.crop" /><span>Query</span></div>
          <ion-icon class="arrow" name="arrow-forward-outline"></ion-icon>
          <div class="face" *ngIf="match">
            <img [src]="match.person.photo" /><span>{{ match.person.name }}</span>
          </div>
          <div class="face none" *ngIf="!match"><ion-icon name="help-outline"></ion-icon><span>No match</span></div>
        </div>

        <div class="verdict" [class.ok]="match" [class.no]="!match">
          <strong *ngIf="match">{{ match.person.name }}</strong>
          <strong *ngIf="!match">Not recognized</strong>
          <span *ngIf="match">Match {{ (match.score * 100) | number: '1.0-0' }}%</span>
        </div>

        <app-score-pills [liveness]="result.liveness" [sharpness]="result.sharpness"></app-score-pills>
        <div class="warn" *ngIf="result.liveness < livenessThreshold">
          <ion-icon name="warning-outline"></ion-icon> Low liveness — this may be a spoof.
        </div>
        <app-attributes-card *ngIf="result.attributes" [attributes]="result.attributes"></app-attributes-card>

        <ion-button expand="block" fill="clear" (click)="reset()">Try another</ion-button>
      </div>
    </ion-content>
  `,
  styles: [`
    .pickers { display: flex; flex-direction: column; gap: 10px; margin-top: 12px; }
    .center { display:flex; gap:10px; align-items:center; justify-content:center; padding:24px; color: var(--ion-color-medium); }
    .msg { text-align:center; color: var(--ion-color-medium); padding: 16px; }
    .faces { display:flex; align-items:center; justify-content:center; gap:14px; margin: 10px 0; }
    .face { text-align:center; } .face img { width: 110px; height: 110px; border-radius: 14px; object-fit: cover; }
    .face span { display:block; margin-top: 6px; font-size: .85rem; color: var(--ion-color-medium); }
    .face.none { width:110px; height:110px; border-radius:14px; background: var(--ion-color-light);
      display:flex; flex-direction:column; align-items:center; justify-content:center; color: var(--ion-color-medium); }
    .face.none ion-icon { font-size: 34px; }
    .arrow { font-size: 24px; color: var(--ion-color-medium); }
    .verdict { text-align:center; margin: 6px 0 14px; }
    .verdict strong { display:block; font-size: 1.3rem; }
    .verdict.ok strong { color: var(--ion-color-success); }
    .verdict.no strong { color: var(--ion-color-danger); }
    .verdict span { color: var(--ion-color-medium); }
    .warn { display:flex; align-items:center; gap:6px; color: var(--ion-color-danger); justify-content:center; margin: 8px 0; }
  `],
})
export class IdentifyPage implements OnInit {
  busy = false;
  message = '';
  result: PhotoResult | null = null;
  match: Match | null = null;
  livenessThreshold = LIVENESS_THRESHOLD;

  constructor(public qsv: QsvService, private route: ActivatedRoute, private cdr: ChangeDetectorRef) {}

  async ngOnInit() {
    try { await this.qsv.init(); } catch (e: any) { this.message = e?.message || String(e); }
    this.cdr.detectChanges();
    const source = this.route.snapshot.queryParamMap.get('source') as PhotoSource | null;
    if (source === 'camera' || source === 'gallery') this.pick(source);
  }

  async pick(source: PhotoSource) {
    this.message = '';
    this.busy = true;
    try {
      const base64 = await pickPhoto(source);
      if (!base64) { this.busy = false; this.cdr.detectChanges(); return; }
      const r = await this.qsv.analyzePhoto(base64, false);
      if (!r) {
        this.message = 'No face found in that photo.';
      } else {
        this.result = r;
        this.match = this.qsv.identify(r.template);
      }
    } catch (e: any) {
      this.message = e?.message || String(e);
    } finally {
      this.busy = false;
      this.cdr.detectChanges();
    }
  }

  reset() {
    this.result = null;
    this.match = null;
    this.message = '';
  }
}
