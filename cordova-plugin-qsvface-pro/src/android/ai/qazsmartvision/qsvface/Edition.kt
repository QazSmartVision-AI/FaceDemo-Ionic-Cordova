package ai.qazsmartvision.qsvface

import ai.qazsmartvision.facesdk.Face
import ai.qazsmartvision.facesdk.FaceAttributes
import ai.qazsmartvision.facesdk.QsvFace
import android.graphics.Bitmap
import org.json.JSONArray
import org.json.JSONObject

/** Face SDK Pro: adds face attributes. */
internal object Edition {
  const val NAME = "pro"

  fun analyzeAttributes(qsv: QsvFace, image: Bitmap, face: Face): JSONObject {
    val a = qsv.analyzeAttributes(image, face)
    val scores = JSONArray()
    for (emotion in FaceAttributes.Emotion.values()) scores.put(a.emotionScore(emotion).toDouble())
    return JSONObject()
      .put("yaw", a.yaw.toDouble())
      .put("pitch", a.pitch.toDouble())
      .put("roll", a.roll.toDouble())
      .put("ageYears", a.ageYears.toDouble())
      .put("femaleScore", a.femaleScore.toDouble())
      .put("maskScore", a.maskScore.toDouble())
      .put("glassesScore", a.glassesScore.toDouble())
      .put("imageLeftEyeClosureScore", a.imageLeftEyeClosureScore.toDouble())
      .put("imageRightEyeClosureScore", a.imageRightEyeClosureScore.toDouble())
      .put("emotionScores", scores)
  }
}
