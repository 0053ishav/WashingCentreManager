package expo.modules.directdownloads

import android.content.ContentValues
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import android.util.Base64
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class DirectDownloadsModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("DirectDownloads")

    AsyncFunction("saveToDownloads") { filename: String, mimeType: String, content: String, isBase64: Boolean ->
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
        throw IllegalStateException("Direct Downloads requires Android 10 or newer.")
      }

      val context = appContext.reactContext
        ?: throw IllegalStateException("Android application context is unavailable.")
      val resolver = context.contentResolver
      val values = ContentValues().apply {
        put(MediaStore.MediaColumns.DISPLAY_NAME, filename)
        put(MediaStore.MediaColumns.MIME_TYPE, mimeType)
        put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS)
        put(MediaStore.MediaColumns.IS_PENDING, 1)
      }

      val uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
        ?: throw IllegalStateException("Could not create the download file.")

      try {
        val bytes = if (isBase64) Base64.decode(content, Base64.DEFAULT) else content.toByteArray(Charsets.UTF_8)
        resolver.openOutputStream(uri)?.use { output ->
          output.write(bytes)
          output.flush()
        } ?: throw IllegalStateException("Could not open the download file.")

        val completed = ContentValues().apply {
          put(MediaStore.MediaColumns.IS_PENDING, 0)
        }
        resolver.update(uri, completed, null, null)
        uri.toString()
      } catch (error: Exception) {
        resolver.delete(uri, null, null)
        throw error
      }
    }
  }
}
