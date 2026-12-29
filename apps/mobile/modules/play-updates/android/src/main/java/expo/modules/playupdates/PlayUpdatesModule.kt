package expo.modules.playupdates

import com.google.android.play.core.appupdate.AppUpdateManager
import com.google.android.play.core.appupdate.AppUpdateManagerFactory
import com.google.android.play.core.appupdate.AppUpdateOptions
import com.google.android.play.core.install.InstallStateUpdatedListener
import com.google.android.play.core.install.model.AppUpdateType
import com.google.android.play.core.install.model.InstallStatus
import com.google.android.play.core.install.model.UpdateAvailability
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class PlayUpdatesModule : Module() {
  private var updateManager: AppUpdateManager? = null
  private var installListener: InstallStateUpdatedListener? = null

  override fun definition() = ModuleDefinition {
    Name("PlayUpdates")

    AsyncFunction("checkForUpdate") { promise: Promise ->
      val context = appContext.reactContext
        ?: throw IllegalStateException("Android application context is unavailable.")
      val manager = AppUpdateManagerFactory.create(context)
      updateManager = manager

      manager.appUpdateInfo
        .addOnSuccessListener { info ->
          val available = info.updateAvailability() == UpdateAvailability.UPDATE_AVAILABLE ||
            info.updateAvailability() == UpdateAvailability.DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS
          promise.resolve(
            mapOf(
              "updateAvailable" to available,
              "storeVersion" to info.availableVersionCode(),
              "flexibleAllowed" to info.isUpdateTypeAllowed(AppUpdateType.FLEXIBLE),
              "immediateAllowed" to info.isUpdateTypeAllowed(AppUpdateType.IMMEDIATE),
              "updateInProgress" to (info.updateAvailability() == UpdateAvailability.DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS)
            )
          )
        }
        .addOnFailureListener { error -> promise.reject("ERR_CHECK_FOR_UPDATE", error.message, error) }
    }

    AsyncFunction("startFlexibleUpdate") { promise: Promise ->
      val activity = appContext.currentActivity
      if (activity == null) {
        promise.reject("ERR_NO_ACTIVITY", "The app activity is not available.", null)
        return@AsyncFunction
      }

      val manager = updateManager
      if (manager == null) {
        promise.reject("ERR_NOT_CHECKED", "Check for an update before starting it.", null)
        return@AsyncFunction
      }

      manager.appUpdateInfo
        .addOnSuccessListener { info ->
          if (info.updateAvailability() != UpdateAvailability.UPDATE_AVAILABLE ||
            !info.isUpdateTypeAllowed(AppUpdateType.FLEXIBLE)
          ) {
            promise.resolve(false)
            return@addOnSuccessListener
          }

          val listener = InstallStateUpdatedListener { state ->
            if (state.installStatus() == InstallStatus.DOWNLOADED) {
              manager.completeUpdate()
            }
            if (state.installStatus() == InstallStatus.INSTALLED ||
              state.installStatus() == InstallStatus.FAILED
            ) {
              installListener?.let(manager::unregisterListener)
              installListener = null
            }
          }
          installListener?.let(manager::unregisterListener)
          installListener = listener
          manager.registerListener(listener)

          try {
            val started = manager.startUpdateFlowForResult(
              info,
              activity,
              AppUpdateOptions.newBuilder(AppUpdateType.FLEXIBLE).build(),
              7102
            )
            promise.resolve(started)
          } catch (error: Exception) {
            installListener?.let(manager::unregisterListener)
            installListener = null
            promise.reject("ERR_START_UPDATE", error.message, error)
          }
        }
        .addOnFailureListener { error -> promise.reject("ERR_START_UPDATE", error.message, error) }
    }
  }
}
