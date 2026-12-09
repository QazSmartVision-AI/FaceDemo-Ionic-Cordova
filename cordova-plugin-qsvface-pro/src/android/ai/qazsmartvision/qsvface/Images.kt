package ai.qazsmartvision.qsvface

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.ImageDecoder
import android.graphics.Matrix
import android.os.Build
import androidx.exifinterface.media.ExifInterface
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.IOException
import java.nio.ByteBuffer
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/** Image decoding and cropping, shared by the plugin and the live camera. */
internal object Images {
  /** Decodes an upright ARGB bitmap no larger than maxEdge on its longest side. */
  fun decode(bytes: ByteArray, maxEdge: Int): Bitmap {
    val decoded = if (Build.VERSION.SDK_INT >= 28) {
      val source = ImageDecoder.createSource(ByteBuffer.wrap(bytes))
      ImageDecoder.decodeBitmap(source) { decoder, info, _ ->
        decoder.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
        val edge = max(info.size.width, info.size.height)
        if (maxEdge > 0 && edge > maxEdge) {
          val scale = maxEdge.toFloat() / edge
          decoder.setTargetSize(max(1, (info.size.width * scale).roundToInt()),
            max(1, (info.size.height * scale).roundToInt()))
        }
      }
    } else {
      decodeLegacy(bytes, maxEdge)
    }
    return if (decoded.config == Bitmap.Config.ARGB_8888) decoded
      else decoded.copy(Bitmap.Config.ARGB_8888, false).also { decoded.recycle() }
  }

  /** Android 7 to 8.1: BitmapFactory, then the EXIF orientation and the size limit. */
  private fun decodeLegacy(bytes: ByteArray, maxEdge: Int): Bitmap {
    val options = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeByteArray(bytes, 0, bytes.size, options)
    val edge = max(options.outWidth, options.outHeight)
    if (edge <= 0) throw IOException("The image could not be decoded.")
    options.inJustDecodeBounds = false
    while (maxEdge > 0 && edge / options.inSampleSize > maxEdge * 2) options.inSampleSize *= 2
    val image = BitmapFactory.decodeByteArray(bytes, 0, bytes.size, options)
      ?: throw IOException("The image could not be decoded.")
    val orientation = ExifInterface(ByteArrayInputStream(bytes))
      .getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL)
    val transform = Matrix()
    when (orientation) {
      ExifInterface.ORIENTATION_FLIP_HORIZONTAL -> transform.setScale(-1f, 1f)
      ExifInterface.ORIENTATION_ROTATE_180 -> transform.setRotate(180f)
      ExifInterface.ORIENTATION_FLIP_VERTICAL -> transform.setScale(1f, -1f)
      ExifInterface.ORIENTATION_TRANSPOSE -> { transform.setRotate(90f); transform.postScale(-1f, 1f) }
      ExifInterface.ORIENTATION_ROTATE_90 -> transform.setRotate(90f)
      ExifInterface.ORIENTATION_TRANSVERSE -> { transform.setRotate(-90f); transform.postScale(-1f, 1f) }
      ExifInterface.ORIENTATION_ROTATE_270 -> transform.setRotate(-90f)
    }
    val longest = max(image.width, image.height)
    if (maxEdge in 1 until longest) {
      val scale = maxEdge.toFloat() / longest
      transform.postScale(scale, scale)
    }
    if (transform.isIdentity) return image
    val result = Bitmap.createBitmap(image, 0, 0, image.width, image.height, transform, true)
    if (result != image) image.recycle()
    return result
  }

  /** Crops a region (clamped), scales it to size x size, mirrors if asked, encodes JPEG. */
  fun crop(image: Bitmap, l: Float, t: Float, r: Float, b: Float, size: Int, mirror: Boolean,
           quality: Int): ByteArray {
    val left = l.roundToInt().coerceIn(0, image.width - 1)
    val top = t.roundToInt().coerceIn(0, image.height - 1)
    val right = r.roundToInt().coerceIn(left + 1, image.width)
    val bottom = b.roundToInt().coerceIn(top + 1, image.height)
    val transform = Matrix().apply {
      setScale((if (mirror) -size else size).toFloat() / (right - left), size.toFloat() / (bottom - top))
    }
    val crop = Bitmap.createBitmap(image, left, top, right - left, bottom - top, transform, true)
    val out = ByteArrayOutputStream()
    crop.compress(Bitmap.CompressFormat.JPEG, min(100, max(1, quality)), out)
    if (crop != image) crop.recycle()
    return out.toByteArray()
  }
}
