import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { LIVENESS_THRESHOLD } from '../sdk/qsv.service';

/** Liveness and sharpness shown as two labelled pills. */
@Component({
  standalone: true,
  selector: 'app-score-pills',
  imports: [CommonModule],
  template: `
    <div class="pills">
      <div class="pill" [class.good]="liveness >= threshold" [class.bad]="liveness < threshold">
        <span class="k">Liveness</span>
        <span class="v">{{ (liveness * 100) | number: '1.0-0' }}%</span>
      </div>
      <div class="pill neutral">
        <span class="k">Sharpness</span>
        <span class="v">{{ sharpness | number: '1.0-0' }}</span>
      </div>
    </div>
  `,
  styles: [`
    .pills { display: flex; gap: 10px; justify-content: center; margin: 4px 0 10px; }
    .pill { flex: 1; max-width: 160px; border-radius: 12px; padding: 10px 12px; text-align: center;
      background: var(--ion-color-light); }
    .pill .k { display: block; font-size: .72rem; text-transform: uppercase; letter-spacing: .04em;
      color: var(--ion-color-medium); }
    .pill .v { display: block; font-size: 1.4rem; font-weight: 700; }
    .pill.good { background: rgba(45,211,111,.15); } .pill.good .v { color: var(--ion-color-success); }
    .pill.bad { background: rgba(235,68,90,.15); } .pill.bad .v { color: var(--ion-color-danger); }
    .pill.neutral .v { color: var(--ion-color-primary); }
  `],
})
export class ScorePillsComponent {
  @Input() liveness = 0;
  @Input() sharpness = 0;
  threshold = LIVENESS_THRESHOLD;
}
