import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AlertController } from '@ionic/angular';
import { FaceStore, Person } from '../sdk/face-store.service';
import { QsvService } from '../sdk/qsv.service';
import { IONIC } from '../ui/ionic';

@Component({
  standalone: true,
  selector: 'app-enrolled',
  imports: [CommonModule, ...IONIC],
  template: `
    <ion-header [translucent]="true">
      <ion-toolbar color="primary">
        <ion-buttons slot="start"><ion-back-button defaultHref="/home"></ion-back-button></ion-buttons>
        <ion-title>Enrolled faces</ion-title>
        <ion-buttons slot="end">
          <ion-button (click)="clearAll()" *ngIf="store.count() > 0"><ion-icon name="trash-outline"></ion-icon></ion-button>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>

    <ion-content [fullscreen]="true">
      <div class="empty" *ngIf="store.count() === 0">
        <ion-icon name="people-outline"></ion-icon>
        <p>No faces enrolled yet.</p>
      </div>

      <ion-list *ngIf="store.count() > 0">
        <ion-item-sliding *ngFor="let p of people()">
          <ion-item>
            <ion-avatar slot="start"><img [src]="p.photo" /></ion-avatar>
            <ion-label>
              <h2>{{ p.name }}</h2>
              <p>{{ p.createdAt | date: 'medium' }}</p>
            </ion-label>
          </ion-item>
          <ion-item-options side="end">
            <ion-item-option color="danger" (click)="remove(p)">Delete</ion-item-option>
          </ion-item-options>
        </ion-item-sliding>
      </ion-list>
    </ion-content>
  `,
  styles: [`
    .empty { display:flex; flex-direction:column; align-items:center; gap:10px; padding:60px 20px; color: var(--ion-color-medium); }
    .empty ion-icon { font-size: 54px; }
    ion-avatar img { object-fit: cover; }
  `],
})
export class EnrolledPage {
  constructor(public store: FaceStore, private qsv: QsvService, private alerts: AlertController) {}

  people(): Person[] { return this.store.all(); }

  remove(p: Person) {
    this.store.remove(p.id);
    this.qsv.invalidateCache();
  }

  async clearAll() {
    const alert = await this.alerts.create({
      header: 'Delete all enrolled faces?',
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        { text: 'Delete all', role: 'destructive', handler: () => { this.store.clear(); this.qsv.invalidateCache(); } },
      ],
    });
    await alert.present();
  }
}
