package expo.modules.directdownloads

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import android.util.Base64
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import expo.modules.interfaces.permissions.Permissions
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class DirectDownloadsModule : Module() {
  companion object {
    private const val CHANNEL_ID = "wcm-downloads"
  }

  override fun definition() = ModuleDefinition {
    Name("DirectDownloads")

    AsyncFunction("requestNotificationPermission") { promise: Promise ->
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
        promise.resolve(mapOf("granted" to true))
      } else {
        val permissionsManager = appContext.permissions
          ?: throw IllegalStateException("Android permissions manager is unavailable.")
        Permissions.askForPermissionsWithPermissionsManager(
          permissionsManager,
          promise,
          Manifest.permission.POST_NOTIFICATIONS
        )
      }
    }

    AsyncFunction("saveToDownloads") { filename: String, mimeType: String, content: String, isBase64: Boolean, showNotification: Boolean = true ->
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

        if (showNotification && NotificationManagerCompat.from(context).areNotificationsEnabled()) {
          postDownloadNotification(context, filename, mimeType, uri)
        }

        uri.toString()
      } catch (error: Exception) {
        resolver.delete(uri, null, null)
        throw error
      }
    }
  }

  private fun postDownloadNotification(context: Context, filename: String, mimeType: String, fileUri: android.net.Uri) {
    val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      manager.createNotificationChannel(
        NotificationChannel(CHANNEL_ID, "Downloads", NotificationManager.IMPORTANCE_DEFAULT).apply {
          description = "Notifications when exported wash files are saved."
        }
      )
    }

    val openFileIntent = Intent(Intent.ACTION_VIEW).apply {
      setDataAndType(fileUri, mimeType)
      addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
    }
    val pendingIntent = PendingIntent.getActivity(
      context,
      filename.hashCode(),
      openFileIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or
        (if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) PendingIntent.FLAG_IMMUTABLE else 0)
    )

    val notification = NotificationCompat.Builder(context, CHANNEL_ID)
      .setSmallIcon(android.R.drawable.stat_sys_download_done)
      .setContentTitle("Download complete")
      .setContentText("$filename saved. Tap to open.")
      .setAutoCancel(true)
      .setPriority(NotificationCompat.PRIORITY_DEFAULT)
      .setContentIntent(pendingIntent)
      .build()

    manager.notify(filename.hashCode(), notification)
  }
}
