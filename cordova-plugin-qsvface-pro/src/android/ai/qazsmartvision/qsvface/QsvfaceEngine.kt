package ai.qazsmartvision.qsvface

import ai.qazsmartvision.facesdk.QsvFace
import android.graphics.Bitmap
import android.util.Base64
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicInteger

/**
 * Shared registry of QsvFace engines, keyed by the handle returned to JS. The plugin and the live
 * camera both use it, so the camera reuses the one engine (and its loaded models) instead of
 * creating a second.
 *
 * [process] runs the SDK on one upright frame and returns a plain JSON object, so the camera
 * analyzer can stream it to JS without any further conversion.
 */
object QsvfaceEngine {
  private val engines = ConcurrentHashMap<Int, QsvFace>()
  private val nextId = AtomicInteger(1)

  fun register(engine: QsvFace): Int {
    val handle = nextId.getAndIncrement()
    engines[handle] = engine
    return handle
  }

  fun get(handle: Int): QsvFace? = engines[handle]

  fun close(handle: Int) {
    engines.remove(handle)?.close()
  }

  fun closeAll() {
    engines.values.forEach { it.close() }
    engines.clear()
  }

  /**
   * Detects faces in an upright [bitmap] and, when exactly one face is present, also returns its
   * liveness, sharpness, template (base64) and — in Face SDK Pro — attributes:
   *   { faces: [{left,top,right,bottom,confidence,sharpness}], liveness, template, attributes? }
   */
  fun process(handle: Int, bitmap: Bitmap): JSONObject {
    val qsv = get(handle) ?: throw IllegalStateException("This QsvFace was closed.")
    val faces = qsv.detect(bitmap)
    val faceArray = JSONArray()
    for (face in faces) {
      val b = face.bounds()
      faceArray.put(JSONObject()
        .put("left", b.left.toDouble())
        .put("top", b.top.toDouble())
        .put("right", b.right.toDouble())
        .put("bottom", b.bottom.toDouble())
        .put("confidence", face.confidence.toDouble())
        .put("sharpness", face.sharpness.toDouble()))
    }
    val result = JSONObject().put("faces", faceArray)
    if (faces.size == 1) {
      val face = faces[0]
      result.put("liveness", qsv.checkLiveness(bitmap, face).score.toDouble())
      result.put("template",
        Base64.encodeToString(qsv.extractTemplate(bitmap, face).toByteArray(), Base64.NO_WRAP))
      Edition.analyzeAttributes(qsv, bitmap, face)?.let { result.put("attributes", it) }
    }
    return result
  }
}
