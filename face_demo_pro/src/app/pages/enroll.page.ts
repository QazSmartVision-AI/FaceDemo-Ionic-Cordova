import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ToastController } from '@ionic/angular';
import { QsvService, PhotoResult, LIVENESS_THRESHOLD, MATCH_THRESHOLD } from '../sdk/qsv.service';
import { FaceStore } from '../sdk/face-store.service';
import { pickPhoto, PhotoSource } from '../sdk/pick';
import { randomName } from '../sdk/names';
import { batchEnroll, EnrollOutcome } from '../sdk/batch';
import { AttributesCardComponent } from '../ui/attributes-card.component';
import { ScorePillsComponent } from '../ui/score-pills.component';
import { IONIC } from '../ui/ionic';

@Component({
  standalone: true,
  selector: 'app-enroll',
  imports: [CommonModule, FormsModule, ...IONIC, AttributesCardComponent, ScorePillsComponent],
  template: `
    <ion-header [translucent]="true">
      <ion-toolbar color="primary">
        <ion-buttons slot="start"><ion-back-button defaultHref="/home"></ion-back-button></ion-buttons>
        <ion-title>Enroll face</ion-title>
      </ion-toolbar>
    </ion-header>

    <ion-content [fullscreen]="true" class="ion-padding">
      <div class="batch" *ngIf="batch">
        <strong class="batch-title">{{ batch.length }} faces found and enrolled</strong>
        <div class="batch-row" *ngFor="let o of batch">
          <img [src]="o.crop" alt="face" />
          <div>
            <strong>{{ o.name }}</strong>
            <span *ngIf="o.added">Added to this person · score {{ o.score?.toFixed(2) }} · {{ o.photoCount }} photos</span>
            <span *ngIf="!o.added">New person enrolled</span>
          </div>
        </div>
        <ion-button expand="block" (click)="back()">Done</ion-button>
      </div>

      <div class="center" *ngIf="busy"><ion-spinner></ion-spinner><span>Analyzing face…</span></div>
      <div class="error" *ngIf="error">
        <p>{{ error }}</p>
        <ion-button fill="outline" (click)="back()">Back</ion-button>
      </div>

      <div *ngIf="result && !error">
        <div class="thumb"><img [src]="result.crop" alt="face" /></div>
        <app-score-pills [liveness]="result.liveness" [sharpness]="result.sharpness"></app-score-pills>
        <div class="warn" *ngIf="result.liveness < livenessThreshold">
          <ion-icon name="warning-outline"></ion-icon> Low liveness — this may be a spoof.
        </div>
        <app-attributes-card *ngIf="result.attributes" [attributes]="result.attributes"></app-attributes-card>

        <div class="hint" *ngIf="hint">{{ hint }}</div>

        <ion-item class="name">
          <ion-input label="Name" labelPlacement="stacked" [(ngModel)]="name" placeholder="Name"></ion-input>
        </ion-item>
        <ion-button expand="block" (click)="save()" [disabled]="saving || !name.trim()">
          <ion-icon slot="start" name="checkmark-outline"></ion-icon>Enroll
        </ion-button>
      </div>
    </ion-content>
  `,
  styles: [`
    .center { display:flex; gap:10px; align-items:center; justify-content:center; padding:36px; color: var(--ion-color-medium); }
    .error { text-align:center; padding: 24px; color: var(--ion-color-danger); }
    .error p { margin-bottom: 16px; }
    .thumb { text-align:center; margin: 8px 0 14px; }
    .thumb img { width: 180px; height: 180px; border-radius: 16px; object-fit: cover; border: 3px solid var(--ion-color-primary); }
    .warn { display:flex; align-items:center; gap:6px; color: var(--ion-color-danger); justify-content:center; margin: 8px 0; }
    .hint { background: #E7EEFB; color: #191C20; border-radius: 12px; padding: 12px 14px; margin: 14px 0 4px; }
    .name { margin: 10px 0 8px; }
    .batch-title { display:block; font-size: 1.1rem; margin-bottom: 12px; }
    .batch-row { display:flex; align-items:center; gap: 12px; background:#fff; border-radius: 14px; padding: 12px; margin-bottom: 12px; }
    .batch-row img { width: 64px; height: 64px; border-radius: 12px; object-fit: cover; flex: none; }
    .batch-row div { display:flex; flex-direction:column; }
    .batch-row span { color: var(--ion-color-medium); font-size: .9rem; }
  `],
})
export class EnrollPage implements OnInit {
  busy = true;
  saving = false;
  error = '';
  name = '';
  hint = '';
  result: PhotoResult | null = null;
  batch: EnrollOutcome[] | null = null;
  livenessThreshold = LIVENESS_THRESHOLD;

  constructor(
    public qsv: QsvService,
    private store: FaceStore,
    private router: Router,
    private route: ActivatedRoute,
    private toast: ToastController,
    private cdr: ChangeDetectorRef
  ) {}

  async ngOnInit() {
    try {
      await this.qsv.init();
      const source = (this.route.snapshot.queryParamMap.get('source') || 'gallery') as PhotoSource;
      const base64 = await pickPhoto(source);
      if (!base64) return this.back();
      const r = await this.qsv.analyzePhoto(base64, false);
      if (!r) { this.error = 'No face was found in this photo.'; }
      else if (r.faceCount > 1) { this.batch = await batchEnroll(this.qsv, this.store, base64, false); }
      else {
        this.result = r;
        const best = this.qsv.search(r.template);
        if (best && best.score >= MATCH_THRESHOLD) {
          this.name = best.person.name;
          this.hint = `This looks like ${best.person.name} (score ${best.score.toFixed(2)}). ` +
            `Saving under the same name adds this photo to them.`;
        } else {
          this.name = randomName(this.store.list().map((p) => p.name));
        }
      }
    } catch (e: any) {
      this.error = e?.message || String(e);
    }
    this.busy = false;
    this.cdr.detectChanges();
  }

  async save() {
    if (!this.result || this.saving || !this.name.trim()) return;
    this.saving = true;
    const existing = !!this.store.findByName(this.name);
    const person = this.store.enroll(this.name, this.result.template.base64, this.result.crop);
    this.qsv.invalidateCache();
    const t = await this.toast.create({
      message: existing ? `Added a photo for ${person.name}` : `${person.name} enrolled`,
      duration: 1600,
      position: 'bottom',
    });
    await t.present();
    this.router.navigateByUrl('/home');
  }

  back() {
    this.router.navigateByUrl('/home');
  }
}
