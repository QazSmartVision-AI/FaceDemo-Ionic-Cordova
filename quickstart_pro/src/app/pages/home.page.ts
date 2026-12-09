import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { QsvService } from '../sdk/qsv.service';
import { IONIC } from '../ui/ionic';

@Component({
  standalone: true,
  selector: 'app-home',
  imports: [CommonModule, ...IONIC],
  template: `
    <ion-header [translucent]="true">
      <ion-toolbar color="primary"><ion-title>Face SDK Quickstart</ion-title></ion-toolbar>
    </ion-header>

    <ion-content [fullscreen]="true" class="ion-padding">
      <p class="lead">
        Shows the Face SDK calls step by step. Each screen lists every call it makes and what the
        SDK returned.
      </p>

      <pre class="code">qsv   = await QsvFace.create(license)
image = await FaceImage.fromBase64(photo)
faces = await qsv.detect(image)
live  = await qsv.checkLiveness(image, face)
t     = await qsv.extractTemplate(image, face)
score = FaceTemplate.verify(t1, t2)</pre>

      <div class="section">
        <div class="section-title">LICENSE</div>
        <div class="dot-row">
          <span class="dot" [class.ok]="qsv.licenseActivated" [class.bad]="ready && !qsv.licenseActivated"></span>
          <span>{{ ready ? (qsv.licenseActivated ? 'Activated' : 'Not activated') : 'Checking…' }}</span>
          <ion-chip *ngIf="ready && qsv.licenseActivated" [color]="qsv.isPro ? 'secondary' : 'medium'">
            {{ qsv.isPro ? 'Pro' : 'Basic' }}
          </ion-chip>
        </div>
        <pre class="code" *ngIf="qsv.activationLog">{{ qsv.activationLog }}</pre>
      </div>

      <ion-button expand="block" [disabled]="!qsv.licenseActivated" (click)="go('verify')">
        1:1 Verification
      </ion-button>
      <ion-button expand="block" fill="outline" [disabled]="!qsv.licenseActivated" (click)="go('identify')">
        1:N Identification
      </ion-button>
    </ion-content>
  `,
  styles: [`
    .lead { color: var(--ion-color-medium); }
    .code { background: var(--ion-color-light); border-radius: 10px; padding: 12px; font-size: 12px;
      white-space: pre-wrap; overflow-x: auto; font-family: ui-monospace, Menlo, monospace; }
    .section { margin: 18px 0; }
    .section-title { font-size: .72rem; letter-spacing: .06em; color: var(--ion-color-medium); margin-bottom: 8px; }
    .dot-row { display: flex; align-items: center; gap: 10px; font-weight: 600; }
    .dot { width: 12px; height: 12px; border-radius: 50%; background: var(--ion-color-medium); }
    .dot.ok { background: var(--ion-color-success); } .dot.bad { background: var(--ion-color-danger); }
  `],
})
export class HomePage implements OnInit {
  ready = false;

  constructor(public qsv: QsvService, private router: Router, private cdr: ChangeDetectorRef) {}

  async ngOnInit() {
    try { await this.qsv.init(); } catch { /* status shown from activationLog */ }
    this.ready = true;
    this.cdr.detectChanges();
  }

  go(path: string) { this.router.navigateByUrl('/' + path); }
}
