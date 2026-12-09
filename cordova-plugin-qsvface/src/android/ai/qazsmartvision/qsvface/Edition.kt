package ai.qazsmartvision.qsvface

import ai.qazsmartvision.facesdk.Face
import ai.qazsmartvision.facesdk.QsvFace
import android.graphics.Bitmap
import org.json.JSONObject

/** Face SDK (basic edition): no face attributes. */
internal object Edition {
  const val NAME = "basic"

  @Suppress("UNUSED_PARAMETER")
  fun analyzeAttributes(qsv: QsvFace, image: Bitmap, face: Face): JSONObject? = null
}
