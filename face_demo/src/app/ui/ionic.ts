// Shared Ionic standalone components and icon registration, so each page can do
// `imports: [CommonModule, ...IONIC]` instead of listing every component.
import {
  IonApp, IonRouterOutlet, IonHeader, IonToolbar, IonTitle, IonButtons, IonBackButton, IonButton,
  IonContent, IonList, IonItem, IonLabel, IonIcon, IonChip, IonSpinner, IonInput, IonAvatar,
  IonItemSliding, IonItemOptions, IonItemOption,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  alertCircleOutline, personAddOutline, searchOutline, videocamOutline, peopleOutline,
  cameraOutline, imagesOutline, checkmarkOutline, warningOutline, arrowForwardOutline,
  helpOutline, trashOutline, cameraReverseOutline, chevronForwardOutline,
  checkmarkCircleOutline, closeOutline, bookOutline,
} from 'ionicons/icons';

export const IONIC = [
  IonApp, IonRouterOutlet, IonHeader, IonToolbar, IonTitle, IonButtons, IonBackButton, IonButton,
  IonContent, IonList, IonItem, IonLabel, IonIcon, IonChip, IonSpinner, IonInput, IonAvatar,
  IonItemSliding, IonItemOptions, IonItemOption,
];

/** Registers the ionicons the app uses (call once at bootstrap). */
export function registerAppIcons(): void {
  addIcons({
    alertCircleOutline, personAddOutline, searchOutline, videocamOutline, peopleOutline,
    cameraOutline, imagesOutline, checkmarkOutline, warningOutline, arrowForwardOutline,
    helpOutline, trashOutline, cameraReverseOutline, chevronForwardOutline,
    checkmarkCircleOutline, closeOutline, bookOutline,
  });
}
