import { ChangeDetectorRef, Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { QsvService, Match, LIVENESS_THRESHOLD, MATCH_THRESHOLD } from '../sdk/qsv.service';
import { LiveFace, QsvFaceEvent } from '../sdk/qsvface';
import { AttributesCardComponent } from '../ui/attributes-card.component';
import { IONIC } from '../ui/ionic';

interface Box { x: number; y: number; w: number; h: number; color: string; }

interface Realtime {
  title: string;
  color: string;
  detail: string;
  liveness: number;
  sharpness: number;
  matchUri?: string;
  attributes?: any;
}

const ACCENT = '#A9D0F5';
const GREEN = '#6DD58C';
const RED = '#FFB4AB';

@Component({
  standalone: true,
  selector: 'app-live',
  imports: [CommonModule, ...IONIC, AttributesCardComponent],
  template: `
    <ion-content [fullscreen]="true" [scrollY]="false">
      <!-- Live camera: overlay drawn over the native preview (transparent WebView). -->
      <div class="overlay" *ngIf="!match">
        <div class="box" *ngFor="let b of boxes"
             [style.left.px]="b.x" [style.top.px]="b.y" [style.width.px]="b.w" [style.height.px]="b.h"
             [style.borderColor]="b.color"></div>

        <div class="topbar">
          <button class="glass" (click)="done()"><ion-icon name="close-outline"></ion-icon></button>
          <div class="modes">
            <button class="mode" [class.on]="mode === 'realtime'" (click)="setMode('realtime')">Real-time</button>
            <button class="mode" [class.on]="mode === 'stop'" (click)="setMode('stop')">Stop on match</button>
          </div>
          <button class="glass" (click)="flip()"><ion-icon name="camera-reverse-outline"></ion-icon></button>
        </div>

        <div class="hint" *ngIf="hint && !rt">{{ hint }}</div>
        <div class="err" *ngIf="error">{{ error }}</div>

        <!-- Real-time result panel -->
        <div class="panel" *ngIf="rt as r">
          <div class="row">
            <div class="thumb"><img *ngIf="r.matchUri" [src]="r.matchUri" /></div>
            <div class="info">
              <div class="t" [style.color]="r.color">{{ r.title }}</div>
              <div class="d">{{ r.detail }}</div>
            </div>
          </div>
          <div class="pills">
            <div class="pill" [class.good]="r.liveness >= liveT" [class.bad]="r.liveness < liveT">
              <span class="k">Liveness</span><span class="v">{{ (r.liveness * 100) | number:'1.0-0' }}%</span>
            </div>
            <div class="pill"><span class="k">Sharpness</span><span class="v">{{ r.sharpness | number:'1.0-0' }}</span></div>
          </div>
          <app-attributes-card *ngIf="r.attributes" [attributes]="r.attributes"></app-attributes-card>
        </div>
      </div>

      <!-- Stop-on-match full result -->
      <div class="result" *ngIf="match as m">
        <h2>Person identified</h2>
        <div class="faces">
          <div class="face"><img [src]="matchCrop" /><span>Camera</span></div>
          <div class="face"><img [src]="m.person.photo" /><span>Enrolled</span></div>
        </div>
        <div class="name">{{ m.person.name }}</div>
        <div class="score">Match {{ (m.score * 100) | number:'1.0-0' }}% · Liveness {{ (matchLiveness * 100) | number:'1.0-0' }}%</div>
        <app-attributes-card *ngIf="matchAttributes" [attributes]="matchAttributes"></app-attributes-card>
        <ion-button expand="block" (click)="scanAgain()">Scan again</ion-button>
        <ion-button expand="block" fill="outline" (click)="done()">Done</ion-button>
      </div>
    </ion-content>
  `,
  styles: [`
    .overlay { position: absolute; inset: 0; }
    .box { position: absolute; border: 3px solid; border-radius: 12px; box-sizing: border-box; }
    .topbar { position: absolute; top: calc(env(safe-area-inset-top) + 10px); left: 0; right: 0;
      display: flex; align-items: center; justify-content: space-between; padding: 0 12px; z-index: 10; }
    .glass { width: 44px; height: 44px; border-radius: 22px; background: rgba(0,0,0,.42); border: none;
      display: flex; align-items: center; justify-content: center; }
    .glass ion-icon { color: #fff; font-size: 22px; }
    .modes { display: flex; background: rgba(0,0,0,.45); border-radius: 100px; padding: 3px; }
    .mode { border: none; background: transparent; color: #fff; font-weight: 600; font-size: 13px;
      padding: 8px 14px; border-radius: 100px; }
    .mode.on { background: #fff; color: #0A2A5C; }
    .hint, .err { position: absolute; top: calc(env(safe-area-inset-top) + 68px); left: 50%;
      transform: translateX(-50%); background: rgba(0,0,0,.55); color: #fff; padding: 8px 16px;
      border-radius: 100px; font-size: 15px; white-space: nowrap; }
    .err { background: rgba(140,20,20,.75); }
    .panel { position: absolute; left: 12px; right: 12px; bottom: calc(env(safe-area-inset-bottom) + 12px);
      padding: 16px; border-radius: 24px; background: rgba(16,20,24,.85);
      border: 1px solid rgba(255,255,255,.15); }
    .row { display: flex; align-items: center; }
    .thumb { width: 56px; height: 56px; border-radius: 12px; overflow: hidden; background: rgba(255,255,255,.15);
      flex: none; margin-right: 12px; } .thumb img { width: 100%; height: 100%; object-fit: cover; }
    .info .t { font-size: 20px; font-weight: 700; } .info .d { color: rgba(255,255,255,.78); font-size: 13px; }
    .pills { display: flex; gap: 10px; margin-top: 12px; }
    .pill { flex: 1; border-radius: 12px; padding: 8px 10px; text-align: center; background: rgba(255,255,255,.12); }
    .pill .k { display: block; font-size: .68rem; text-transform: uppercase; color: rgba(255,255,255,.7); }
    .pill .v { display: block; font-size: 1.2rem; font-weight: 700; color: #fff; }
    .pill.good .v { color: #6DD58C; } .pill.bad .v { color: #FFB4AB; }
    .result { position: absolute; inset: 0; background: var(--ion-background-color, #fff); padding: 24px 18px;
      display: flex; flex-direction: column; overflow: auto; }
    .result h2 { text-align: center; margin: 8px 0 18px; }
    .faces { display: flex; justify-content: center; gap: 16px; }
    .face { text-align: center; } .face img { width: 130px; height: 130px; border-radius: 16px; object-fit: cover;
      border: 3px solid #1B7F3B; }
    .face span { display: block; margin-top: 6px; color: var(--ion-color-medium); font-size: .85rem; }
    .name { text-align: center; font-size: 1.5rem; font-weight: 700; color: #1B7F3B; margin-top: 14px; }
    .score { text-align: center; color: var(--ion-color-medium); margin-bottom: 14px; }
  `],
})
export class LivePage implements OnInit, OnDestroy {
  boxes: Box[] = [];
  hint = 'Look at the camera';
  error = '';
  mode: 'stop' | 'realtime' = 'stop';
  lensFacing: 'front' | 'back' = 'front';
  liveT = LIVENESS_THRESHOLD;
  private running = false;
  private holding = false;
  private busy = false;

  rt: Realtime | null = null;
  match: Match | null = null;
  matchCrop = '';
  matchLiveness = 0;
  matchAttributes: any = null;

  constructor(public qsv: QsvService, private cdr: ChangeDetectorRef, private router: Router) {}

  async ngOnInit() {
    try {
      await this.qsv.init();
      this.start();
    } catch (e: any) {
      this.error = e?.message || String(e);
    }
    this.cdr.detectChanges();
  }

  ngOnDestroy() {
    this.stop();
  }

  private start() {
    document.body.classList.add('camera-active');
    this.running = true;
    this.qsv.engineHandle().startCamera({
      lensFacing: this.lensFacing,
      onFaces: (event) => this.onFaces(event),
      onError: (err) => { this.error = err.message; this.cdr.detectChanges(); },
    });
  }

  private stop() {
    document.body.classList.remove('camera-active');
    if (this.running) {
      this.running = false;
      this.qsv.engineHandle().stopCamera().catch(() => {});
    }
  }

  setMode(m: 'stop' | 'realtime') {
    this.mode = m;
    if (m === 'realtime') this.scanAgain();
  }

  flip() {
    this.lensFacing = this.lensFacing === 'front' ? 'back' : 'front';
    this.holding = false;
    this.match = null;
    this.rt = null;
    this.boxes = [];
    this.qsv.engineHandle().stopCamera().finally(() => this.start());
  }

  private onFaces(event: QsvFaceEvent) {
    if (!this.running || this.holding) return;
    const screenW = window.innerWidth;
    const screenH = window.innerHeight;
    const scale = Math.max(screenW / event.frameWidth, screenH / event.frameHeight);
    const offX = (screenW - event.frameWidth * scale) / 2;
    const offY = (screenH - event.frameHeight * scale) / 2;
    const toBox = (f: LiveFace, color: string): Box => {
      let x = offX + f.left * scale;
      if (event.mirrored) x = screenW - (offX + f.right * scale);
      return { x, y: offY + f.top * scale, w: (f.right - f.left) * scale, h: (f.bottom - f.top) * scale, color };
    };

    const one = event.faces.length === 1 ? event.faces[0] : undefined;
    if (!one || one.template == null) {
      this.boxes = event.faces.map((f) => toBox(f, ACCENT));
      this.rt = null;
      this.hint = event.faces.length === 0 ? 'Look at the camera' : 'Only one face at a time, please';
      this.cdr.detectChanges();
      return;
    }
    this.hint = '';
    if (this.busy) return;
    this.busy = true;
    try {
      const live = (one.liveness ?? 0) >= LIVENESS_THRESHOLD;
      const best = this.qsv.searchBase64(one.template);
      const person = best && best.score >= MATCH_THRESHOLD ? best.person : undefined;
      const color = !live ? RED : person ? GREEN : ACCENT;
      this.boxes = [toBox(one, color)];

      if (this.mode === 'stop' && live && person && best) {
        this.holding = true;
        this.rt = null;
        this.match = { person, score: best.score };
        this.matchCrop = one.crop || '';
        this.matchLiveness = one.liveness ?? 0;
        this.matchAttributes = one.attributes ?? null;
        this.stop();
      } else {
        this.rt = this.build(one, best, person, live);
      }
    } finally {
      this.busy = false;
      this.cdr.detectChanges();
    }
  }

  private build(f: LiveFace, best: Match | null, person: any, live: boolean): Realtime {
    const base = { liveness: f.liveness ?? 0, sharpness: f.sharpness, attributes: f.attributes };
    const t = MATCH_THRESHOLD.toFixed(2);
    if (!live) return { ...base, title: 'Spoof detected', color: RED, detail: 'The liveness check failed.' };
    if (this.qsv.enrolledCount === 0)
      return { ...base, title: 'No one is enrolled yet', color: '#fff', detail: 'Enroll a face first.' };
    if (person && best)
      return { ...base, title: person.name, color: GREEN,
        detail: `Match score ${best.score.toFixed(2)} (threshold ${t})`, matchUri: person.photo };
    return { ...base, title: 'Unknown person', color: '#fff',
      detail: `Closest score ${best ? best.score.toFixed(2) : '—'} (threshold ${t})` };
  }

  scanAgain() {
    this.holding = false;
    this.match = null;
    this.rt = null;
    this.boxes = [];
    this.hint = 'Look at the camera';
    this.matchCrop = '';
    this.matchAttributes = null;
    if (!this.running) this.start();
    this.cdr.detectChanges();
  }

  done() {
    this.router.navigateByUrl('/home');
  }
}
