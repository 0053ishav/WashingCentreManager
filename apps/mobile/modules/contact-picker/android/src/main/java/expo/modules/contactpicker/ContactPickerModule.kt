package expo.modules.contactpicker

import android.app.Activity
import android.content.Intent
import android.provider.ContactsContract
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class ContactPickerModule : Module() {
  private var pendingPromise: Promise? = null
  private val requestCode = 7314

  override fun definition() = ModuleDefinition {
    Name("WcmContactPicker")

    AsyncFunction("pickPhoneContact") { promise: Promise ->
      val activity = appContext.currentActivity
      if (activity == null) {
        promise.reject("ERR_NO_ACTIVITY", "The app activity is not available.", null)
        return@AsyncFunction
      }
      if (pendingPromise != null) {
        promise.reject("ERR_PICKER_BUSY", "The contact picker is already open.", null)
        return@AsyncFunction
      }

      val intent = Intent(Intent.ACTION_PICK, ContactsContract.CommonDataKinds.Phone.CONTENT_URI)
      pendingPromise = promise
      try {
        activity.startActivityForResult(intent, requestCode)
      } catch (error: Exception) {
        pendingPromise = null
        promise.reject("ERR_OPEN_CONTACT_PICKER", error.message, error)
      }
    }

    OnActivityResult { activity, payload ->
      if (payload.requestCode != requestCode) {
        return@OnActivityResult
      }

      val promise = pendingPromise ?: return@OnActivityResult
      pendingPromise = null

      val uri = if (payload.resultCode == Activity.RESULT_OK) payload.data?.data else null
      if (uri == null) {
        promise.resolve(null)
        return@OnActivityResult
      }

      try {
        val projection = arrayOf(
          ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME,
          ContactsContract.CommonDataKinds.Phone.NUMBER
        )
        activity.contentResolver.query(uri, projection, null, null, null)?.use { cursor ->
          if (cursor.moveToFirst()) {
            val name = cursor.getString(0)?.trim().orEmpty()
            val phone = cursor.getString(1)?.trim().orEmpty()
            promise.resolve(mapOf("name" to name, "phone" to phone))
          } else {
            promise.resolve(null)
          }
        } ?: promise.resolve(null)
      } catch (error: Exception) {
        promise.reject("ERR_READ_CONTACT", error.message, error)
      }
    }

    OnDestroy {
      pendingPromise?.reject("ERR_PICKER_DESTROYED", "Contact picker was interrupted.", null)
      pendingPromise = null
    }
  }
}
