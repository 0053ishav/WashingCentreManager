package expo.modules.contactpicker

import android.app.Activity
import android.content.Intent
import android.provider.ContactsContract
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import com.facebook.react.bridge.BaseActivityEventListener

class ContactPickerModule : Module() {
  private var pendingPromise: Promise? = null
  private val requestCode = 7314

  private val activityEventListener = object : BaseActivityEventListener() {
    override fun onActivityResult(activity: Activity, requestCode: Int, resultCode: Int, data: Intent?) {
      if (requestCode != this@ContactPickerModule.requestCode) return
      val promise = pendingPromise ?: return
      pendingPromise = null

      if (resultCode != Activity.RESULT_OK || data?.data == null) {
        promise.resolve(null)
        return
      }

      try {
        val uri = data.data!!
        val projection = arrayOf(
          ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME,
          ContactsContract.CommonDataKinds.Phone.NUMBER
        )
        val cursor = activity.contentResolver.query(uri, projection, null, null, null)
        cursor?.use {
          if (it.moveToFirst()) {
            val name = it.getString(0)?.trim().orEmpty()
            val phone = it.getString(1)?.trim().orEmpty()
            promise.resolve(mapOf("name" to name, "phone" to phone))
          } else {
            promise.resolve(null)
          }
        } ?: promise.resolve(null)
      } catch (error: Exception) {
        promise.reject("ERR_READ_CONTACT", error.message, error)
      }
    }
  }

  override fun definition() = ModuleDefinition {
    Name("WcmContactPicker")

    OnCreate {
      appContext.reactContext?.addActivityEventListener(activityEventListener)
    }

    OnDestroy {
      appContext.reactContext?.removeActivityEventListener(activityEventListener)
      pendingPromise?.reject("ERR_PICKER_DESTROYED", "Contact picker was interrupted.", null)
      pendingPromise = null
    }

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
  }
}
