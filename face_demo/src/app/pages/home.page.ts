import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { ActionSheetController } from '@ionic/angular';
import { QsvService } from '../sdk/qsv.service';
import { FaceStore } from '../sdk/face-store.service';
import { IONIC } from '../ui/ionic';

@Component({
  standalone: true,
  selector: 'app-home',
  imports: [CommonModule, ...IONIC],
  template: `
    <ion-content [fullscreen]="true">
      <div class="brand">
        <div class="brand-row">
          <img src="assets/logo.png" class="logo" alt="QazSmartVision" />
          <span class="brand-name">QazSmartVision.AI</span>
        </div>
        <h1 class="title">{{ qsv.isPro ? 'Face Demo Pro' : 'Face Demo' }}</h1>
        <p class="tagline">
          {{ qsv.isPro
            ? 'On-device face recognition, liveness detection and face attributes'
            : 'On-device face recognition with liveness detection' }}
        </p>
      </div>

      <div class="cards">
        <button class="card" (click)="enroll()">
          <span class="ic"><ion-icon name="person-add-outline"></ion-icon></span>
          <span class="meta"><span class="t">Enroll face</span><span class="s">Add a person from a photo or the camera</span></span>
          <ion-icon class="chev" name="chevron-forward-outline"></ion-icon>
        </button>

        <button class="card" (click)="identify()">
          <span class="ic"><ion-icon name="search-outline"></ion-icon></span>
          <span class="meta"><span class="t">Identify face</span><span class="s">Recognize a person live or from a photo</span></span>
          <ion-icon class="chev" name="chevron-forward-outline"></ion-icon>
        </button>

        <button class="card" (click)="go('enrolled')">
          <span class="ic"><ion-icon name="people-outline"></ion-icon></span>
          <span class="meta"><span class="t">Enrolled faces</span><span class="s">{{ store.count() }} {{ store.count() === 1 ? 'person' : 'people' }}</span></span>
          <ion-icon class="chev" name="chevron-forward-outline"></ion-icon>
        </button>

        <button class="card" (click)="go('quickstart')">
          <span class="ic"><ion-icon name="book-outline"></ion-icon></span>
          <span class="meta"><span class="t">Quickstart</span><span class="s">Add the SDK, read a first result</span></span>
          <ion-icon class="chev" name="chevron-forward-outline"></ion-icon>
        </button>

        <div class="card static">
          <span class="ic" [class.ok]="qsv.licenseActivated" [class.bad]="ready && !qsv.licenseActivated">
            <ion-icon [name]="qsv.licenseActivated ? 'checkmark-circle-outline' : 'alert-circle-outline'"></ion-icon>
          </span>
          <span class="meta">
            <span class="t">License</span>
            <span class="s" [class.live]="qsv.licenseActivated" [class.spoof]="ready && !qsv.licenseActivated">
              {{ ready ? licenseText : 'Checking…' }}
            </span>
          </span>
        </div>
      </div>
    </ion-content>
  `,
  styles: [`
    :host { --navy: #0A2A5C; --accent: #A9D0F5; --live: #1B7F3B; --spoof: #BA1A1A;
      --ink: #191C20; --mute: #44474E; }
    ion-content { --background: #F6F8FE; }
    .brand { background: var(--navy); padding: 12px 24px 16px; }
    .brand-row { display: flex; align-items: center; gap: 10px; }
    .logo { width: 32px; height: 32px; border-radius: 7px; }
    .brand-name { color: #fff; font-size: 18px; font-weight: 700; }
    .title { color: #fff; font-size: 28px; font-weight: 700; margin: 12px 0 0; }
    .tagline { color: var(--accent); font-size: 14px; line-height: 20px; margin: 6px 0 0; }
    .cards { padding: 16px; }
    .card { width: 100%; text-align: left; background: #fff; border: none; border-radius: 14px;
      padding: 14px; margin-bottom: 8px; display: flex; align-items: center;
      box-shadow: 0 1px 3px rgba(0,0,0,.08); }
    .card.static { box-shadow: 0 1px 3px rgba(0,0,0,.05); }
    .ic { width: 48px; height: 48px; border-radius: 14px; background: #E7EEFB; margin-right: 14px;
      display: flex; align-items: center; justify-content: center; flex: none; }
    .ic ion-icon { font-size: 22px; color: #1F5FC9; }
    .ic.ok { background: #D3F5DC; } .ic.ok ion-icon { color: var(--live); }
    .ic.bad { background: #FFDAD6; } .ic.bad ion-icon { color: var(--spoof); }
    .meta { display: flex; flex-direction: column; flex: 1; min-width: 0; }
    .meta .t { font-size: 16px; font-weight: 600; color: var(--ink); }
    .meta .s { color: var(--mute); margin-top: 2px; font-size: 14px; }
    .meta .s.live { color: var(--live); } .meta .s.spoof { color: var(--spoof); }
    .chev { color: var(--mute); font-size: 20px; flex: none; }
    @media (min-height: 720px) {
      .brand { padding: 14px 24px 18px; }
      .title { font-size: 36px; }
      .tagline { font-size: 16px; line-height: 22px; }
      .card { padding: 16px; margin-bottom: 10px; }
      .ic { width: 52px; height: 52px; margin-right: 16px; }
    }
  `],
})
export class HomePage implements OnInit {
  ready = false;
  licenseText = '';

  constructor(
    public qsv: QsvService,
    public store: FaceStore,
    private router: Router,
    private actionSheet: ActionSheetController,
    private cdr: ChangeDetectorRef
  ) {}

  async ngOnInit() {
    try {
      await this.qsv.init();
      this.licenseText = 'Activated';
    } catch (e: any) {
      this.licenseText = 'Not activated · ' + (e?.message || e);
    }
    this.ready = true;
    this.cdr.detectChanges();
  }

  async enroll() {
    const sheet = await this.actionSheet.create({
      header: 'Enroll face',
      buttons: [
        { text: 'Take a photo', handler: () => this.router.navigate(['/enroll'], { queryParams: { source: 'camera' } }) },
        { text: 'Choose from gallery', handler: () => this.router.navigate(['/enroll'], { queryParams: { source: 'gallery' } }) },
        { text: 'Cancel', role: 'cancel' },
      ],
    });
    await sheet.present();
  }

  async identify() {
    const sheet = await this.actionSheet.create({
      header: 'Identify face',
      buttons: [
        { text: 'Live camera', handler: () => this.router.navigateByUrl('/live') },
        { text: 'Choose from gallery', handler: () => this.router.navigate(['/identify'], { queryParams: { source: 'gallery' } }) },
        { text: 'Cancel', role: 'cancel' },
      ],
    });
    await sheet.present();
  }

  go(path: string) {
    this.router.navigateByUrl('/' + path);
  }
}
