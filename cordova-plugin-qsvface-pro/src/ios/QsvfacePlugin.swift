import AVFoundation
import CoreGraphics
import Cordova
import Foundation
import ImageIO
import QSVFacePro
import UIKit
import WebKit

/// Thread-safe registry of QsvFace engines, shared by the plugin and the live camera, so the
/// camera reuses the one engine (and its loaded models).
final class QsvfaceEngineStore {
  static let shared = QsvfaceEngineStore()
  private var engines: [Int: QsvFace] = [:]
  private var nextId = 1
  private let lock = NSLock()

  func register(_ engine: QsvFace) -> Int {
    lock.lock(); defer { lock.unlock() }
    let handle = nextId; nextId += 1; engines[handle] = engine; return handle
  }
  func get(_ handle: Int) -> QsvFace? { lock.lock(); defer { lock.unlock() }; return engines[handle] }
  func close(_ handle: Int) { lock.lock(); defer { lock.unlock() }; engines.removeValue(forKey: handle)?.close() }
  func closeAll() { lock.lock(); defer { lock.unlock() }; engines.values.forEach { $0.close() }; engines.removeAll() }
}

/// A bridge error, with the code named as in the JS FaceErrorCode.
struct BridgeError: Error {
  let code: String
  let message: String
  init(_ code: String, _ message: String) { self.code = code; self.message = message }
}

/// Cordova bridge to the Face SDK (XCFramework). Images and the faces detected in them stay on the
/// native side; JS refers to them by id. SDK calls run off the main thread; the live camera streams
/// face events through a kept callback.
@objc(QsvfacePlugin)
public class QsvfacePlugin: CDVPlugin, AVCaptureVideoDataOutputSampleBufferDelegate {

  private var nextId = 1
  private var images: [Int: ImageRecord] = [:]

  // Live camera
  private let session = AVCaptureSession()
  private var previewLayer: AVCaptureVideoPreviewLayer?
  private var previewContainer: UIView?
  private let cameraQueue = DispatchQueue(label: "ai.qazsmartvision.qsvface.camera")
  private var cameraCallbackId: String?
  private var cameraMirrored = false
  private var cameraHandle = 0
  private var busy = false

  private final class ImageRecord {
    let cgImage: CGImage
    var prepared: FaceImage?
    var faces: [Face] = []
    init(_ cgImage: CGImage) { self.cgImage = cgImage }
  }

  /// "basic" (overridden to "pro" in the Pro plugin via EDITION).
  var edition: String { "pro" }

  // MARK: - Dispatch helpers

  private func ok(_ command: CDVInvokedUrlCommand, _ value: Any?) {
    let result: CDVPluginResult
    switch value {
    case nil: result = CDVPluginResult(status: .ok)
    case let v as String: result = CDVPluginResult(status: .ok, messageAs: v)
    case let v as Double: result = CDVPluginResult(status: .ok, messageAs: v)
    case let v as Int: result = CDVPluginResult(status: .ok, messageAs: v)
    case let v as [Any]: result = CDVPluginResult(status: .ok, messageAs: v)
    case let v as [String: Any]: result = CDVPluginResult(status: .ok, messageAs: v)
    default: result = CDVPluginResult(status: .ok, messageAs: String(describing: value!))
    }
    commandDelegate.send(result, callbackId: command.callbackId)
  }

  private func fail(_ command: CDVInvokedUrlCommand, _ code: String, _ message: String) {
    let result = CDVPluginResult(status: .error, messageAs: ["code": code, "message": message])
    commandDelegate.send(result, callbackId: command.callbackId)
  }

  /// Runs `body` off the main thread and resolves/rejects with a Face SDK error code.
  private func run(_ command: CDVInvokedUrlCommand, _ body: @escaping () throws -> Any?) {
    commandDelegate.run {
      do {
        self.ok(command, try body())
      } catch let error as FaceError {
        self.fail(command, "\(error.code)", error.errorDescription ?? "\(error.code)")
      } catch let error as BridgeError {
        self.fail(command, error.code, error.message)
      } catch {
        self.fail(command, "unknown", error.localizedDescription)
      }
    }
  }

  // MARK: - API

  @objc(edition:) func edition(_ command: CDVInvokedUrlCommand) { ok(command, edition) }

  @objc(applicationId:) func applicationId(_ command: CDVInvokedUrlCommand) {
    ok(command, Bundle.main.bundleIdentifier ?? "")
  }

  @objc(create:) func create(_ command: CDVInvokedUrlCommand) {
    run(command) {
      let license = command.arguments[0] as? String ?? ""
      let engine = try QsvFace(license: license)
      let handle = QsvfaceEngineStore.shared.register(engine)
      return ["handle": handle, "edition": self.edition]
    }
  }

  @objc(close:) func close(_ command: CDVInvokedUrlCommand) {
    run(command) { QsvfaceEngineStore.shared.close(self.int(command, 0)); return nil }
  }

  @objc(imageFromFile:) func imageFromFile(_ command: CDVInvokedUrlCommand) {
    run(command) {
      let path = command.arguments[0] as? String ?? ""
      guard let image = UIImage(contentsOfFile: path) else {
        throw BridgeError("invalidImage", "The image could not be read.")
      }
      return self.add(try Images.upright(image, maxEdge: self.int(command, 1)))
    }
  }

  @objc(imageFromBase64:) func imageFromBase64(_ command: CDVInvokedUrlCommand) {
    run(command) {
      let base64 = command.arguments[0] as? String ?? ""
      guard let data = Data(base64Encoded: base64), let image = UIImage(data: data) else {
        throw BridgeError("invalidImage", "The image could not be decoded.")
      }
      return self.add(try Images.upright(image, maxEdge: self.int(command, 1)))
    }
  }

  @objc(imageDispose:) func imageDispose(_ command: CDVInvokedUrlCommand) {
    run(command) { self.images.removeValue(forKey: self.int(command, 0)); return nil }
  }

  @objc(imageCrop:) func imageCrop(_ command: CDVInvokedUrlCommand) {
    run(command) {
      let record = try self.image(self.int(command, 0))
      let left = self.dbl(command, 1), top = self.dbl(command, 2)
      let right = self.dbl(command, 3), bottom = self.dbl(command, 4)
      let region = CGRect(x: left, y: top, width: right - left, height: bottom - top)
      let jpeg = try Images.crop(record.cgImage, region: region, size: self.int(command, 5),
                                 mirror: command.arguments[6] as? Bool ?? false,
                                 quality: self.int(command, 7))
      return jpeg.base64EncodedString()
    }
  }

  @objc(detect:) func detect(_ command: CDVInvokedUrlCommand) {
    run(command) {
      let engine = try self.engine(self.int(command, 0))
      let record = try self.image(self.int(command, 1))
      record.faces = try engine.detect(self.prepared(record))
      return record.faces.map { Self.faceDict($0) }
    }
  }

  @objc(checkLiveness:) func checkLiveness(_ command: CDVInvokedUrlCommand) {
    run(command) {
      let (engine, image, face) = try self.faceCall(command)
      return Double(try engine.checkLiveness(image, face: face).score)
    }
  }

  @objc(extractTemplate:) func extractTemplate(_ command: CDVInvokedUrlCommand) {
    run(command) {
      let (engine, image, face) = try self.faceCall(command)
      return try engine.extractTemplate(image, face: face).serialized().base64EncodedString()
    }
  }

  @objc(analyzeAttributes:) func analyzeAttributes(_ command: CDVInvokedUrlCommand) {
    run(command) {
      guard let attributes = try self.attributes(command) else {
        throw BridgeError("unsupported", "Face attributes need Face SDK Pro.")
      }
      return attributes
    }
  }

  func attributes(_ command: CDVInvokedUrlCommand) throws -> [String: Any]? {
    let (engine, image, face) = try faceCall(command)
    return Self.attributesDict(try engine.analyzeAttributes(image, face: face))
  }

  static func attributesDict(_ a: FaceAttributes) -> [String: Any] {
    ["yaw": Double(a.yaw), "pitch": Double(a.pitch), "roll": Double(a.roll),
     "ageYears": Double(a.ageYears), "femaleScore": Double(a.femaleScore),
     "maskScore": Double(a.maskScore), "glassesScore": Double(a.glassesScore),
     "imageLeftEyeClosureScore": Double(a.imageLeftEyeClosureScore),
     "imageRightEyeClosureScore": Double(a.imageRightEyeClosureScore),
     "emotionScores": FaceAttributes.Emotion.allCases.map { Double(a.emotionScore($0)) }]
  }

  // MARK: - Live camera

  @objc(cameraStart:) func cameraStart(_ command: CDVInvokedUrlCommand) {
    cameraHandle = int(command, 0)
    cameraMirrored = (command.arguments.count > 1 ? command.arguments[1] as? String : "front") != "back"
    cameraCallbackId = command.callbackId

    AVCaptureDevice.requestAccess(for: .video) { granted in
      guard granted else { self.fail(command, "unknown", "Camera permission was denied."); return }
      DispatchQueue.main.async { self.startSession(command) }
    }
  }

  private func startSession(_ command: CDVInvokedUrlCommand) {
    let position: AVCaptureDevice.Position = cameraMirrored ? .front : .back
    guard let device = AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: position),
          let input = try? AVCaptureDeviceInput(device: device) else {
      fail(command, "unknown", "Could not open the camera."); return
    }
    session.beginConfiguration()
    session.sessionPreset = .high
    session.inputs.forEach { session.removeInput($0) }
    session.outputs.forEach { session.removeOutput($0) }
    if session.canAddInput(input) { session.addInput(input) }
    let output = AVCaptureVideoDataOutput()
    output.alwaysDiscardsLateVideoFrames = true
    output.videoSettings = [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA]
    output.setSampleBufferDelegate(self, queue: cameraQueue)
    if session.canAddOutput(output) { session.addOutput(output) }
    if let connection = output.connection(with: .video), connection.isVideoOrientationSupported {
      connection.videoOrientation = .portrait
      if connection.isVideoMirroringSupported { connection.isVideoMirrored = cameraMirrored }
    }
    session.commitConfiguration()

    // Preview behind the (transparent) WebView.
    let container = UIView(frame: webView.bounds)
    container.autoresizingMask = [.flexibleWidth, .flexibleHeight]
    let layer = AVCaptureVideoPreviewLayer(session: session)
    layer.videoGravity = .resizeAspectFill
    layer.frame = container.bounds
    container.layer.addSublayer(layer)
    previewLayer = layer
    previewContainer = container
    webView.superview?.insertSubview(container, belowSubview: webView)
    webView.isOpaque = false
    webView.backgroundColor = .clear
    (webView as? WKWebView)?.scrollView.backgroundColor = .clear

    cameraQueue.async { self.session.startRunning() }
  }

  @objc(cameraStop:) func cameraStop(_ command: CDVInvokedUrlCommand) {
    cameraQueue.async { self.session.stopRunning() }
    DispatchQueue.main.async {
      self.previewContainer?.removeFromSuperview()
      self.previewContainer = nil
      self.previewLayer = nil
      self.webView.isOpaque = true
      self.webView.backgroundColor = .white
      (self.webView as? WKWebView)?.scrollView.backgroundColor = .white
      if let id = self.cameraCallbackId {
        self.commandDelegate.send(CDVPluginResult(status: .noResult), callbackId: id)
      }
      self.cameraCallbackId = nil
      self.cameraHandle = 0
      self.ok(command, nil)
    }
  }

  public func captureOutput(_ output: AVCaptureOutput, didOutput sampleBuffer: CMSampleBuffer,
                            from connection: AVCaptureConnection) {
    guard !busy, cameraHandle != 0, let callbackId = cameraCallbackId,
          let pixelBuffer = CMSampleBufferGetImageBuffer(sampleBuffer) else { return }
    busy = true
    defer { busy = false }
    let ciImage = CIImage(cvPixelBuffer: pixelBuffer)
    guard let cgImage = CIContext().createCGImage(ciImage, from: ciImage.extent) else { return }
    guard let result = Self.processFrame(cameraHandle, cgImage: cgImage) else { return }

    var faces = (result["faces"] as? [[String: Any]]) ?? []
    for i in faces.indices {
      if i == 0 && faces.count == 1 {
        if let v = result["liveness"] { faces[i]["liveness"] = v }
        if let v = result["template"] { faces[i]["template"] = v }
        if let v = result["attributes"] { faces[i]["attributes"] = v }
        if let crop = Self.cropFaceJpeg(cgImage, faces[i], mirror: cameraMirrored) {
          faces[i]["crop"] = crop
        }
      }
    }
    let event: [String: Any] = ["faces": faces, "frameWidth": cgImage.width,
                                "frameHeight": cgImage.height, "mirrored": cameraMirrored]
    let pluginResult = CDVPluginResult(status: .ok, messageAs: event)
    pluginResult.keepCallback = true
    commandDelegate.send(pluginResult, callbackId: callbackId)
  }

  // MARK: - Frame processing (also used internally)

  static func faceDict(_ face: Face) -> [String: Any] {
    ["left": Double(face.bounds.minX), "top": Double(face.bounds.minY),
     "right": Double(face.bounds.maxX), "bottom": Double(face.bounds.maxY),
     "confidence": Double(face.confidence), "sharpness": Double(face.sharpness)]
  }

  static func processFrame(_ handle: Int, cgImage: CGImage) -> [String: Any]? {
    guard let qsv = QsvfaceEngineStore.shared.get(handle) else { return nil }
    do {
      let image = try FaceImage(cgImage)
      let faces = try qsv.detect(image)
      var result: [String: Any] = ["faces": faces.map { faceDict($0) }]
      if faces.count == 1, let face = faces.first {
        result["liveness"] = Double(try qsv.checkLiveness(image, face: face).score)
        result["template"] = try qsv.extractTemplate(image, face: face).serialized().base64EncodedString()
        if let attrs = processAttributes(qsv, image, face) { result["attributes"] = attrs }
      }
      return result
    } catch {
      return nil
    }
  }

  static func processAttributes(_ qsv: QsvFace, _ image: FaceImage, _ face: Face) -> [String: Any]? {
    guard let a = try? qsv.analyzeAttributes(image, face: face) else { return nil }
    return attributesDict(a)
  }

  static func cropFaceJpeg(_ src: CGImage, _ f: [String: Any], mirror: Bool) -> String? {
    guard let left = (f["left"] as? Double), let top = (f["top"] as? Double),
          let right = (f["right"] as? Double), let bottom = (f["bottom"] as? Double) else { return nil }
    let cx = (left + right) / 2, cy = (top + bottom) / 2
    let half = max(1.0, Double(max(right - left, bottom - top)) * 0.7)
    let region = CGRect(x: cx - half, y: cy - half, width: half * 2, height: half * 2)
    guard let data = try? Images.crop(src, region: region, size: 320, mirror: mirror, quality: 85)
    else { return nil }
    return "data:image/jpeg;base64," + data.base64EncodedString()
  }

  // MARK: - Lifecycle & helpers

  public override func onMemoryWarning() { super.onMemoryWarning() }

  public override func dispose() {
    QsvfaceEngineStore.shared.closeAll()
    images.removeAll()
    super.dispose()
  }

  private func int(_ command: CDVInvokedUrlCommand, _ i: Int) -> Int {
    (command.arguments[i] as? NSNumber)?.intValue ?? 0
  }
  private func dbl(_ command: CDVInvokedUrlCommand, _ i: Int) -> Double {
    (command.arguments[i] as? NSNumber)?.doubleValue ?? 0
  }

  private func newId() -> Int { defer { nextId += 1 }; return nextId }

  private func add(_ image: CGImage) -> [String: Int] {
    let id = newId()
    images[id] = ImageRecord(image)
    return ["id": id, "width": image.width, "height": image.height]
  }

  private func engine(_ handle: Int) throws -> QsvFace {
    guard let engine = QsvfaceEngineStore.shared.get(handle) else {
      throw BridgeError("closed", "This QsvFace was closed.")
    }
    return engine
  }

  private func image(_ id: Int) throws -> ImageRecord {
    guard let record = images[id] else { throw BridgeError("closed", "This FaceImage was disposed.") }
    return record
  }

  private func prepared(_ record: ImageRecord) throws -> FaceImage {
    if let prepared = record.prepared { return prepared }
    let prepared = try FaceImage(record.cgImage)
    record.prepared = prepared
    return prepared
  }

  private func faceCall(_ command: CDVInvokedUrlCommand) throws -> (QsvFace, FaceImage, Face) {
    let engine = try engine(int(command, 0))
    let record = try image(int(command, 1))
    let faceIndex = int(command, 2)
    guard faceIndex >= 0, faceIndex < record.faces.count else {
      throw BridgeError("invalidImage", "The face was not detected in this image.")
    }
    return (engine, try prepared(record), record.faces[faceIndex])
  }
}

enum Images {
  static func upright(_ image: UIImage, maxEdge: Int) throws -> CGImage {
    let size = image.size
    let longest = max(size.width, size.height)
    guard longest > 0 else { throw BridgeError("invalidImage", "The image is empty.") }
    let scale = maxEdge > 0 && longest > CGFloat(maxEdge) ? CGFloat(maxEdge) / longest : 1
    let target = CGSize(width: max(1, (size.width * scale).rounded()),
                        height: max(1, (size.height * scale).rounded()))
    guard let context = context(Int(target.width), Int(target.height)) else {
      throw BridgeError("invalidImage", "The image could not be drawn.")
    }
    UIGraphicsPushContext(context)
    context.translateBy(x: 0, y: target.height)
    context.scaleBy(x: 1, y: -1)
    image.draw(in: CGRect(origin: .zero, size: target))
    UIGraphicsPopContext()
    guard let result = context.makeImage() else {
      throw BridgeError("invalidImage", "The image could not be drawn.")
    }
    return result
  }

  static func crop(_ image: CGImage, region: CGRect, size: Int, mirror: Bool, quality: Int) throws -> Data {
    let bounds = CGRect(x: 0, y: 0, width: image.width, height: image.height)
    let clamped = region.integral.intersection(bounds)
    guard !clamped.isEmpty, let cropped = image.cropping(to: clamped), let context = context(size, size)
    else { throw BridgeError("invalidImage", "The region is outside the image.") }
    context.interpolationQuality = .high
    if mirror { context.translateBy(x: CGFloat(size), y: 0); context.scaleBy(x: -1, y: 1) }
    context.draw(cropped, in: CGRect(x: 0, y: 0, width: size, height: size))
    guard let out = context.makeImage(),
          let data = UIImage(cgImage: out).jpegData(compressionQuality: CGFloat(quality) / 100) else {
      throw BridgeError("invalidImage", "The image could not be encoded.")
    }
    return data
  }

  private static func context(_ width: Int, _ height: Int) -> CGContext? {
    CGContext(data: nil, width: width, height: height, bitsPerComponent: 8, bytesPerRow: 0,
              space: CGColorSpaceCreateDeviceRGB(),
              bitmapInfo: CGImageAlphaInfo.premultipliedFirst.rawValue
                | CGBitmapInfo.byteOrder32Little.rawValue)
  }
}
