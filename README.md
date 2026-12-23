<div align="center">

<img src="https://github.com/user-attachments/assets/68c41b0f-2298-420b-b847-31165faaa502" alt="QazSmartVision.AI" width="480">

# Face SDK — Ionic / Cordova samples

**Face detection, face sharpness, passive liveness and face recognition for Ionic + Apache Cordova, on Android and iOS.**<br>
**Face SDK Pro** adds face attribute analysis. Everything runs on the device, with no network connection.

![Ionic](https://img.shields.io/badge/Ionic-7-3880FF?logo=ionic&logoColor=white)
![Angular](https://img.shields.io/badge/Angular-standalone-DD0031?logo=angular&logoColor=white)
![Cordova](https://img.shields.io/badge/Apache%20Cordova-13-E8E8E8?logo=apachecordova&logoColor=black)
![Android 7.0+](https://img.shields.io/badge/Android-7.0%2B%20(API%2024)-3DDC84?logo=android&logoColor=white)
![iOS 16+](https://img.shields.io/badge/iOS-16%2B-000000?logo=apple&logoColor=white)
![On-device](https://img.shields.io/badge/runs-100%25%20on--device-success)

[Sample apps](#sample-apps) · [SDK editions](#sdk-editions) · [Build and run](#build-and-run) · [Using the SDK](#using-the-sdk-in-your-app) · [Licenses](#licenses)

</div>

## Sample app screenshots

<p align="center">
  <a href="https://github.com/user-attachments/assets/b6e38496-fb37-43be-a431-814100a86ef7"><img src="https://github.com/user-attachments/assets/b6e38496-fb37-43be-a431-814100a86ef7" width="24%" 
  alt="Home"></a>
  <a href="https://github.com/user-attachments/assets/445e9266-2214-499d-ac1a-68bed3b86bbb"><img src="https://github.com/user-attachments/assets/445e9266-2214-499d-ac1a-68bed3b86bbb" width="24%" 
  alt="Enroll"></a>
  <a href="https://github.com/user-attachments/assets/7ea9efa7-92b3-4957-9e48-7dbd846261a6"><img src="https://github.com/user-attachments/assets/7ea9efa7-92b3-4957-9e48-7dbd846261a6" width="24%" alt="Identify"></a>
  <a href="https://github.com/user-attachments/assets/f9ca379a-3b99-404b-b3fc-d52dd58477cd"><img src="https://github.com/user-attachments/assets/f9ca379a-3b99-404b-b3fc-d52dd58477cd" width="24%" 
  alt="Quickstart"></a><br>
  <em>The sample app’s Home, Enroll, Identify, and Quickstart screens.</em>
</p>

## Sample apps

This repository contains two Cordova plugins, one per SDK edition, each with the prebuilt SDK
inside it, and the Face Demo sample app (Ionic, Angular, standalone), in a **Basic** and a **Pro**
version.

```text
FaceDemo-Ionic-Cordova/
├── cordova-plugin-qsvface/       Face SDK plugin: the JS/TS API, Android AAR, iOS XCFramework
├── cordova-plugin-qsvface-pro/   Face SDK Pro plugin: the same API, plus face attributes
├── face_demo/                    Face Demo (uses cordova-plugin-qsvface)
└── face_demo_pro/                Face Demo Pro (uses cordova-plugin-qsvface-pro)
```

Both plugins expose the same `window.qsvface` API, so a Basic app and its Pro version share the
same code. Only the plugin each app depends on, its application id, its license, and the
Quickstart's attribute step differ.

**Face Demo:** enroll faces from the camera or the gallery, identify from a photo or the **live
camera**, and browse or delete enrolled faces.

The Face Demo live camera renders a native CameraX / AVFoundation preview behind the (transparent)
WebView and draws the face boxes in the web layer. **Stop on match** stops as soon as a live,
enrolled person is recognized and shows the camera face next to the enrolled photo.

## SDK editions

| | Face SDK (`cordova-plugin-qsvface`) | Face SDK Pro (`cordova-plugin-qsvface-pro`) |
|---|---|---|
| Face detection, landmarks, sharpness | ✅ | ✅ |
| Passive liveness | ✅ | ✅ |
| Face recognition (templates, 1:1 & 1:N) | ✅ | ✅ |
| Real-time live camera | ✅ | ✅ |
| Face attributes (age, gender, expression, mask, glasses, eye state, head pose) | — | ✅ |

An app links exactly one plugin. `QsvFace.linkedEdition()` reports which (`'basic'` or `'pro'`).

## Build and run

### Prerequisites

- **Node.js** 18+ and npm
- **Cordova** and the **Ionic CLI**: `npm i -g cordova @ionic/cli`
- **Android:** Android SDK (compile/target 36), a JDK (17 or 21), and a Gradle 8.x on your `PATH`
  the first time (Cordova uses it to generate the Gradle wrapper)
- **iOS:** Xcode 15+, CocoaPods, a Mac

The Face SDK includes **arm64-v8a**, **armeabi-v7a**, **x86** and **x86_64** Android libraries, so it
runs on ARM devices and on x86 and x86_64 emulators. The iOS SDK includes device and Simulator
builds, so the iOS apps run on a device or in the iOS Simulator on an Apple silicon Mac.

### Run an app (Android)

```bash
cd face_demo            # or face_demo_pro
npm install             # also links the sibling plugin via its file: dependency
ionic cordova platform add android
ionic build             # builds the Angular web app into www/
cordova build android   # packages the APK (add --release for a release build)
```

Install the APK on a connected device:

```bash
adb install -r -g platforms/android/app/build/outputs/apk/debug/app-debug.apk
```

> **Note.** `ionic build` compiles the Angular app into `www/`; `cordova build android` then
> packages it. These samples drive Cordova directly (rather than `ionic cordova build`) because the
> Angular application builder has no Cordova build target.

### Run an app (iOS)

```bash
cd face_demo
npm install
ionic cordova platform add ios
ionic build
cordova build ios
```

Open `platforms/ios/*.xcworkspace` in Xcode, set your signing team, and run on a device.

### Change detection

These apps run **zoneless** (Angular's current default) and call `ChangeDetectorRef.detectChanges()`
after each asynchronous SDK call, because Cordova delivers plugin results outside Angular's zone.

## Using the SDK in your app

Add a plugin to your own Cordova/Ionic app:

```bash
cordova plugin add /path/to/cordova-plugin-qsvface        # or -pro
```

The plugin publishes `window.qsvface`. Wait for Cordova's `deviceready`, then:

```ts
const { QsvFace, FaceImage, FaceTemplate } = window.qsvface;

const qsv   = await QsvFace.create(license);          // checks the license, loads the models
const image = await FaceImage.fromBase64(photoBase64); // or FaceImage.fromFile(path)
const faces = await qsv.detect(image);                 // largest face first
if (faces.length === 1) {
  const { score } = await qsv.checkLiveness(image, faces[0]);   // 0..1, your threshold
  const template  = await qsv.extractTemplate(faces[0] && image, faces[0]);
  // const attrs  = await qsv.analyzeAttributes(image, faces[0]); // Pro only
}
await image.dispose();

// Compare two templates (1:1). For 1:N, compare against every enrolled template.
const similarity = FaceTemplate.verify(templateA, templateB);   // 0..1
```

Live camera (one preview frame at a time, in real time):

```ts
qsv.startCamera({
  lensFacing: 'front',
  onFaces: (event) => {
    // event.faces: [{ left, top, right, bottom, sharpness, liveness?, template?, crop?, attributes? }]
    // event.frameWidth / frameHeight / mirrored — map box coordinates to the screen
  },
});
// ...later
await qsv.stopCamera();
```

Make the page transparent while the camera runs so the native preview shows through (see
`face_demo`'s live page and `src/global.scss`). Declare the camera permission in `config.xml`.

TypeScript definitions ship with each plugin (`types/index.d.ts`).

## Licenses

Each app includes a **development license** for its application id, valid through
**December 31, 2027** (see `src/app/sdk/licenses.ts`). The development license doesn't unlock your
own app. A license covers one SDK edition, one platform, and one or more application ids (Android)
or bundle identifiers (iOS).

### Get a license

Licenses are per platform. If you ship on both Android and iOS, get one license for each.

**Free 30-day trial (self-service).** Sign up at [lic.qazsmartvision.com](https://lic.qazsmartvision.com/)
with your company name and work email. The sign-in code arrives by email. Then:

1. Choose **Face SDK** or **Face SDK Pro**, and **Android** or **iOS**.
2. Enter your application id or bundle identifier, for example `com.yourcompany.yourapp`. You can
   enter several, one per line or separated by commas, or a prefix ending in `.*` to cover every
   id under it.
3. Click **Generate trial license**. The key appears in a dialog. Copy it, and it stays under
   **License history**. Download the `.txt` file if you prefer.

Android application ids use only letters, digits and underscores, and each part starts with a
letter, so a hyphen is rejected. iOS bundle identifiers use letters, digits, hyphens and dots, and
must not contain underscores. Use the ids from your project's Android `applicationId` and iOS
bundle identifier.

**Perpetual license (paid).** For a license with no expiry date, or for longer terms, email
[info@qazsmartvision.com](mailto:info@qazsmartvision.com) with your company, the platforms you need,
and your application IDs. Our team issues the license after payment.

### Use your license

Replace the entry for your app in `src/app/sdk/licenses.ts`, under the platform and id of your app,
then rebuild.

## Support

Questions about the SDK, licenses or the samples: [info@qazsmartvision.com](mailto:info@qazsmartvision.com).
