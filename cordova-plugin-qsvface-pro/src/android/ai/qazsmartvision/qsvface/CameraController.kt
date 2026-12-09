package ai.qazsmartvision.qsvface

import android.app.Activity
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.Matrix
import android.util.Base64
import android.util.Size
import android.view.View
import android.view.ViewGroup
import android.widget.FrameLayout
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.ImageProxy
import androidx.camera.core.Preview
import androidx.camera.core.resolutionselector.ResolutionSelector
import androidx.camera.core.resolutionselector.ResolutionStrategy
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.core.content.ContextCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleOwner
import androidx.lifecycle.LifecycleRegistry
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.util.concurrent.Executors

/**
 * Runs the Face SDK on each camera frame and streams an "faces" event to JS in real time — no
 * photo capture and no image round-trip over the bridge. The preview is a CameraX [PreviewView]
 * inserted *behind* the Cordova WebView (which is made transparent), so the web UI can draw the
 * face boxes on top. JS does the 1:N matching from the template in each event.
 */
class CameraController(
  private val activity: Activity,
  private val parent: ViewGroup,
  private val webViewView: View,
) : LifecycleOwner {

  private val registry = LifecycleRegistry(this)
  private val analysisExecutor = Executors.newSingleThreadExecutor()
  private var provider: ProcessCameraProvider? = null
  private var previewView: PreviewView? = null

  private var handle = 0
  private var useFront = true
  @Volatile private var busy = false
  private var onFaces: ((JSONObject) -> Unit)? = null

  override val lifecycle: Lifecycle get() = registry

  /** Shows the preview behind the WebView and starts analysis. Call on the UI thread. */
  fun start(handle: Int, useFront: Boolean, onFaces: (JSONObject) -> Unit) {
    this.handle = handle
    this.useFront = useFront
    this.onFaces = onFaces

    val preview = PreviewView(activity).apply {
      layoutParams = FrameLayout.LayoutParams(
        ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
      scaleType = PreviewView.ScaleType.FILL_CENTER
    }
    previewView = preview
    // Insert the preview at the back and let the (transparent) WebView float on top.
    parent.addView(preview, 0)
    webViewView.setBackgroundColor(Color.TRANSPARENT)
    webViewView.bringToFront()

    registry.currentState = Lifecycle.State.RESUMED
    val future = ProcessCameraProvider.getInstance(activity)
    future.addListener({
      provider = future.get()
      bind()
    }, ContextCompat.getMainExecutor(activity))
  }

  /** Removes the preview and restores the WebView. Call on the UI thread. */
  fun stop() {
    registry.currentState = Lifecycle.State.DESTROYED
    provider?.unbindAll()
    provider = null
    onFaces = null
    handle = 0
    previewView?.let { parent.removeView(it) }
    previewView = null
    webViewView.setBackgroundColor(Color.WHITE)
  }

  fun release() {
    stop()
    if (!analysisExecutor.isShutdown) analysisExecutor.shutdown()
  }

  private fun bind() {
    val provider = provider ?: return
    val preview = previewView ?: return
    if (handle == 0) return
    provider.unbindAll()
    val selector =
      if (useFront) CameraSelector.DEFAULT_FRONT_CAMERA else CameraSelector.DEFAULT_BACK_CAMERA
    val previewUseCase = Preview.Builder().build()
      .also { it.setSurfaceProvider(preview.surfaceProvider) }
    val analysis = ImageAnalysis.Builder()
      .setResolutionSelector(
        ResolutionSelector.Builder()
          .setResolutionStrategy(ResolutionStrategy(Size(720, 1280),
            ResolutionStrategy.FALLBACK_RULE_CLOSEST_HIGHER_THEN_LOWER))
          .build())
      .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
      .build()
    val mirrored = useFront
    analysis.setAnalyzer(analysisExecutor) { image -> analyze(image, mirrored) }
    try {
      provider.bindToLifecycle(this, selector, previewUseCase, analysis)
    } catch (_: Exception) {
    }
  }

  private fun analyze(image: ImageProxy, mirrored: Boolean) {
    val emit = onFaces
    if (busy || handle == 0 || emit == null) { image.close(); return }
    busy = true
    try {
      val rotation = image.imageInfo.rotationDegrees
      val bitmap = image.use { upright(it.toBitmap(), rotation) }
      val frameWidth = bitmap.width
      val frameHeight = bitmap.height
      val result = QsvfaceEngine.process(handle, bitmap)
      val faces = result.optJSONArray("faces") ?: JSONArray()
      val crop = if (faces.length() == 1)
        cropFaceJpeg(bitmap, faces.getJSONObject(0), mirrored) else null
      bitmap.recycle()

      val out = JSONArray()
      for (i in 0 until faces.length()) {
        val f = faces.getJSONObject(i)
        val m = JSONObject()
          .put("left", f.getDouble("left"))
          .put("top", f.getDouble("top"))
          .put("right", f.getDouble("right"))
          .put("bottom", f.getDouble("bottom"))
          .put("sharpness", f.getDouble("sharpness"))
        if (i == 0 && faces.length() == 1) {
          if (result.has("liveness")) m.put("liveness", result.getDouble("liveness"))
          if (result.has("template")) m.put("template", result.getString("template"))
          if (result.has("attributes")) m.put("attributes", result.getJSONObject("attributes"))
          if (crop != null) m.put("crop", crop)
        }
        out.put(m)
      }
      val event = JSONObject()
        .put("faces", out)
        .put("frameWidth", frameWidth)
        .put("frameHeight", frameHeight)
        .put("mirrored", mirrored)
      emit(event)
    } catch (_: Exception) {
    } finally {
      busy = false
    }
  }

  private fun upright(raw: Bitmap, rotation: Int): Bitmap {
    if (rotation % 360 == 0) return raw
    val m = Matrix().apply { postRotate(rotation.toFloat()) }
    val r = Bitmap.createBitmap(raw, 0, 0, raw.width, raw.height, m, true)
    if (r != raw) raw.recycle()
    return r
  }

  /** A square JPEG crop (as a data: URI) around the face, flipped for the front-camera preview. */
  private fun cropFaceJpeg(src: Bitmap, f: JSONObject, mirror: Boolean): String? = try {
    val left = f.getDouble("left").toInt()
    val top = f.getDouble("top").toInt()
    val right = f.getDouble("right").toInt()
    val bottom = f.getDouble("bottom").toInt()
    val cx = (left + right) / 2
    val cy = (top + bottom) / 2
    val half = (maxOf(right - left, bottom - top) * 0.7f).toInt().coerceAtLeast(1)
    val x = (cx - half).coerceIn(0, src.width - 1)
    val y = (cy - half).coerceIn(0, src.height - 1)
    val w = (half * 2).coerceAtMost(src.width - x)
    val h = (half * 2).coerceAtMost(src.height - y)
    if (w <= 0 || h <= 0) null else {
      val m = Matrix().apply { if (mirror) preScale(-1f, 1f) }
      val crop = Bitmap.createBitmap(src, x, y, w, h, m, true)
      val out = ByteArrayOutputStream()
      crop.compress(Bitmap.CompressFormat.JPEG, 85, out)
      crop.recycle()
      "data:image/jpeg;base64," + Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
    }
  } catch (_: Exception) { null }
}
