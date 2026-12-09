package ai.qazsmartvision.qsvface

import ai.qazsmartvision.facesdk.Face
import ai.qazsmartvision.facesdk.FaceException
import ai.qazsmartvision.facesdk.QsvFace
import android.Manifest
import android.graphics.Bitmap
import android.util.Base64
import android.view.ViewGroup
import org.apache.cordova.CallbackContext
import org.apache.cordova.CordovaPlugin
import org.apache.cordova.PluginResult
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.IOException
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicInteger

/**
 * Cordova bridge to the Face SDK (AAR). Images and the faces detected in them stay on the native
 * side; JS refers to them by id. SDK calls run on one background thread. The live camera streams
 * face events through a kept callback (see [CameraController]).
 */
class QsvfacePlugin : CordovaPlugin() {

  private val worker: ExecutorService = Executors.newSingleThreadExecutor()
  private val nextId = AtomicInteger(1)
  private val images = HashMap<Int, ImageRecord>()

  private var camera: CameraController? = null
  private var cameraCallback: CallbackContext? = null
  private var pendingCameraArgs: JSONArray? = null

  private class ImageRecord(val bitmap: Bitmap) {
    var faces: List<Face> = emptyList()
  }

  private class CallError(val code: String, message: String) : Exception(message)

  override fun onDestroy() {
    worker.execute {
      QsvfaceEngine.closeAll()
      images.values.forEach { it.bitmap.recycle() }
      images.clear()
    }
    cordova.activity.runOnUiThread { camera?.release(); camera = null }
    worker.shutdown()
    super.onDestroy()
  }

  override fun execute(action: String, args: JSONArray, callback: CallbackContext): Boolean {
    when (action) {
      "edition" -> run(callback) { Edition.NAME }
      "applicationId" -> run(callback) { cordova.activity.packageName }
      "create" -> run(callback) {
        val qsv = QsvFace.create(cordova.activity.applicationContext, args.getString(0))
        val handle = QsvfaceEngine.register(qsv)
        JSONObject().put("handle", handle).put("edition", Edition.NAME)
      }
      "close" -> run(callback) { QsvfaceEngine.close(args.getInt(0)); JSONObject.NULL }
      "imageFromFile" -> run(callback) {
        add(Images.decode(File(args.getString(0)).readBytes(), args.getInt(1)))
      }
      "imageFromBase64" -> run(callback) {
        add(Images.decode(Base64.decode(args.getString(0), Base64.DEFAULT), args.getInt(1)))
      }
      "imageDispose" -> run(callback) {
        images.remove(args.getInt(0))?.bitmap?.recycle(); JSONObject.NULL
      }
      "imageCrop" -> run(callback) {
        val bitmap = image(args.getInt(0)).bitmap
        val jpeg = Images.crop(bitmap, args.getDouble(1).toFloat(), args.getDouble(2).toFloat(),
          args.getDouble(3).toFloat(), args.getDouble(4).toFloat(), args.getInt(5),
          args.getBoolean(6), args.getInt(7))
        Base64.encodeToString(jpeg, Base64.NO_WRAP)
      }
      "detect" -> run(callback) {
        val record = image(args.getInt(1))
        record.faces = engine(args.getInt(0)).detect(record.bitmap)
        val array = JSONArray()
        for (face in record.faces) {
          val box = face.bounds()
          array.put(JSONObject()
            .put("left", box.left.toDouble()).put("top", box.top.toDouble())
            .put("right", box.right.toDouble()).put("bottom", box.bottom.toDouble())
            .put("confidence", face.confidence.toDouble())
            .put("sharpness", face.sharpness.toDouble()))
        }
        array
      }
      "checkLiveness" -> run(callback) {
        val record = image(args.getInt(1))
        engine(args.getInt(0)).checkLiveness(record.bitmap, face(record, args.getInt(2))).score.toDouble()
      }
      "extractTemplate" -> run(callback) {
        val record = image(args.getInt(1))
        val template = engine(args.getInt(0)).extractTemplate(record.bitmap, face(record, args.getInt(2)))
        Base64.encodeToString(template.toByteArray(), Base64.NO_WRAP)
      }
      "analyzeAttributes" -> run(callback) {
        val record = image(args.getInt(1))
        Edition.analyzeAttributes(engine(args.getInt(0)), record.bitmap, face(record, args.getInt(2)))
          ?: throw CallError("unsupported", "Face attributes need Face SDK Pro.")
      }
      "cameraStart" -> startCamera(args, callback)
      "cameraStop" -> stopCamera(callback)
      else -> return false
    }
    return true
  }

  /** Runs [body] on the worker and resolves/rejects [callback] with a Face SDK error code. */
  private fun run(callback: CallbackContext, body: () -> Any?) {
    worker.execute {
      try {
        resolve(callback, body())
      } catch (error: FaceException) {
        reject(callback, codeName(error.code), error.message ?: "Face SDK error")
      } catch (error: CallError) {
        reject(callback, error.code, error.message ?: "error")
      } catch (error: IOException) {
        reject(callback, "invalidImage", error.message ?: "The image could not be read.")
      } catch (error: Exception) {
        reject(callback, "unknown", error.message ?: error.toString())
      }
    }
  }

  private fun resolve(callback: CallbackContext, value: Any?) {
    when (value) {
      null, JSONObject.NULL -> callback.success()
      is JSONObject -> callback.success(value)
      is JSONArray -> callback.success(value)
      is String -> callback.success(value)
      is Double -> callback.sendPluginResult(PluginResult(PluginResult.Status.OK, value.toFloat()))
      is Int -> callback.success(value)
      is Boolean -> callback.sendPluginResult(PluginResult(PluginResult.Status.OK, value))
      else -> callback.success(value.toString())
    }
  }

  /** Mirrors the JS FaceError so the same { code, message } shape arrives on the JS side. */
  private fun reject(callback: CallbackContext, code: String, message: String) {
    callback.error(JSONObject().put("code", code).put("message", message))
  }

  private fun add(bitmap: Bitmap): JSONObject {
    val id = nextId.getAndIncrement()
    images[id] = ImageRecord(bitmap)
    return JSONObject().put("id", id).put("width", bitmap.width).put("height", bitmap.height)
  }

  private fun engine(handle: Int): QsvFace =
    QsvfaceEngine.get(handle) ?: throw CallError("closed", "This QsvFace was closed.")

  private fun image(id: Int): ImageRecord =
    images[id] ?: throw CallError("closed", "This FaceImage was disposed.")

  private fun face(record: ImageRecord, faceIndex: Int): Face =
    record.faces.getOrNull(faceIndex)
      ?: throw CallError("invalidImage", "The face was not detected in this image.")

  // --- Live camera -----------------------------------------------------------------------------

  private fun startCamera(args: JSONArray, callback: CallbackContext) {
    if (!cordova.hasPermission(Manifest.permission.CAMERA)) {
      pendingCameraArgs = args
      cameraCallback = callback
      cordova.requestPermission(this, CAMERA_REQUEST, Manifest.permission.CAMERA)
      return
    }
    launchCamera(args, callback)
  }

  private fun launchCamera(args: JSONArray, callback: CallbackContext) {
    val handle = args.getInt(0)
    val useFront = args.optString(1, "front") != "back"
    cameraCallback = callback
    cordova.activity.runOnUiThread {
      try {
        val webViewVic = webView.view
        val parent = webViewVic.parent as ViewGroup
        val controller = CameraController(cordova.activity, parent, webViewVic)
        camera = controller
        controller.start(handle, useFront) { event ->
          val result = PluginResult(PluginResult.Status.OK, event)
          result.keepCallback = true
          callback.sendPluginResult(result)
        }
      } catch (error: Exception) {
        reject(callback, "unknown", error.message ?: "Could not start the camera.")
      }
    }
  }

  private fun stopCamera(callback: CallbackContext) {
    cordova.activity.runOnUiThread {
      camera?.stop()
      camera = null
      cameraCallback?.sendPluginResult(PluginResult(PluginResult.Status.NO_RESULT).also {
        it.keepCallback = false
      })
      cameraCallback = null
      callback.success()
    }
  }

  override fun onRequestPermissionResult(requestCode: Int, permissions: Array<out String>,
                                         grantResults: IntArray) {
    if (requestCode != CAMERA_REQUEST) return
    val args = pendingCameraArgs
    val callback = cameraCallback
    pendingCameraArgs = null
    if (grantResults.isNotEmpty() && grantResults[0] == android.content.pm.PackageManager.PERMISSION_GRANTED
      && args != null && callback != null) {
      launchCamera(args, callback)
    } else {
      callback?.let { reject(it, "unknown", "Camera permission was denied.") }
    }
  }

  companion object {
    private const val CAMERA_REQUEST = 7301

    /** LICENSE_APP_MISMATCH -> licenseAppMismatch, matching the JS FaceErrorCode. */
    fun codeName(code: FaceException.Code): String {
      val parts = code.name.lowercase().split('_')
      return parts.first() + parts.drop(1).joinToString("") { it.replaceFirstChar(Char::uppercaseChar) }
    }
  }
}
