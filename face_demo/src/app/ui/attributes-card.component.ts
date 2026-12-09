import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FaceAttributes } from '../sdk/qsvface';

/** Face SDK Pro attributes, shown as a labelled grid. */
@Component({
  standalone: true,
  selector: 'app-attributes-card',
  imports: [CommonModule],
  template: `
    <div class="card" *ngIf="attributes as a">
      <div class="title">Face attributes</div>
      <div class="grid">
        <div class="cell"><span class="k">Est. age</span><span class="v">{{ a.ageYears | number: '1.0-0' }}</span></div>
        <div class="cell"><span class="k">Gender</span><span class="v">{{ a.gender | titlecase }}</span></div>
        <div class="cell"><span class="k">Expression</span><span class="v">{{ a.emotion | titlecase }}</span></div>
        <div class="cell"><span class="k">Mask</span><span class="v">{{ a.hasMask ? 'Yes' : 'None' }}</span></div>
        <div class="cell"><span class="k">Eyewear</span><span class="v">{{ a.hasGlasses ? 'Glasses' : 'None' }}</span></div>
        <div class="cell"><span class="k">Eyes</span><span class="v">{{ eyes(a) }}</span></div>
        <div class="cell wide"><span class="k">Head pose</span>
          <span class="v">Y {{ a.yaw | number: '1.0-0' }}° · P {{ a.pitch | number: '1.0-0' }}° · R {{ a.roll | number: '1.0-0' }}°</span>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .card { background: var(--ion-color-light); border-radius: 14px; padding: 14px; margin: 10px 0; }
    .title { font-weight: 700; margin-bottom: 10px; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px 14px; }
    .cell { display: flex; flex-direction: column; } .cell.wide { grid-column: 1 / -1; }
    .k { font-size: .72rem; text-transform: uppercase; letter-spacing: .04em; color: var(--ion-color-medium); }
    .v { font-size: 1rem; font-weight: 600; }
  `],
})
export class AttributesCardComponent {
  @Input() attributes!: FaceAttributes;

  eyes(a: FaceAttributes): string {
    const l = a.isImageLeftEyeOpen, r = a.isImageRightEyeOpen;
    return l && r ? 'Open' : !l && !r ? 'Closed' : 'One open';
  }
}
