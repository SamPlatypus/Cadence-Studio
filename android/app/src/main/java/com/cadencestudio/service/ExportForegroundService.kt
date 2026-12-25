package com.cadencestudio.service

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.media3.common.util.UnstableApi
import com.cadencestudio.engine.ExportProgressState
import com.cadencestudio.engine.Media3ExportEngine
import com.cadencestudio.engine.RenderProjectConfig
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/**
 * Background export Foreground Service (`mediaProcessing` type) ensuring
 * H.264/AAC MP4 renders survive screen locks and app switching.
 * Includes a persistent progress notification with an interactive Cancel button.
 */
@UnstableApi
class ExportForegroundService : Service() {

    private var exportEngine: Media3ExportEngine? = null
    private var wakeLock: PowerManager.WakeLock? = null

    override fun onCreate() {
        super.onCreate()
        createNotificationChannel()
        exportEngine = Media3ExportEngine(applicationContext)
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_CANCEL_EXPORT -> {
                handleCancel("Export cancelled from notification.")
                return START_NOT_STICKY
            }
            ACTION_START_EXPORT -> {
                val config = pendingConfig
                if (config == null) {
                    _progressState.value = ExportProgressState.Failed("Missing export configuration.")
                    stopSelf()
                    return START_NOT_STICKY
                }
                pendingConfig = null

                promoteToForeground(
                    title = "Exporting ${config.aspect.label} video…",
                    content = "Preparing ${config.aspect.width}×${config.aspect.height} at ${config.timing.exportFps} fps",
                    progress = 0,
                    indeterminate = true
                )
                acquireWakeLock()

                exportEngine?.startExport(config) { state ->
                    _progressState.value = state
                    when (state) {
                        is ExportProgressState.Preparing -> updateNotification(
                            title = "Exporting ${state.aspect.label} video…",
                            content = "Initializing hardware MediaCodec encoder",
                            progress = 0,
                            indeterminate = true
                        )
                        is ExportProgressState.Rendering -> updateNotification(
                            title = "Exporting ${state.aspect.label} (${state.progressPercent}%)",
                            content = String.format(
                                "%.1fs / %.1fs rendered",
                                state.currentSeconds,
                                state.totalSeconds
                            ),
                            progress = state.progressPercent,
                            indeterminate = false
                        )
                        is ExportProgressState.Completed -> {
                            showFinishedNotification(
                                title = "Export complete",
                                content = "${state.width}×${state.height} · ${state.fps} fps MP4 saved."
                            )
                            finishService()
                        }
                        is ExportProgressState.Cancelled -> {
                            showFinishedNotification(
                                title = "Export cancelled",
                                content = state.reason
                            )
                            finishService()
                        }
                        is ExportProgressState.Failed -> {
                            showFinishedNotification(
                                title = "Export failed",
                                content = state.message
                            )
                            finishService()
                        }
                        ExportProgressState.Idle -> Unit
                    }
                }
            }
        }
        return START_NOT_STICKY
    }

    /**
     * Required for Android 15 `mediaProcessing` foreground service time limit.
     */
    override fun onTimeout(startId: Int, fgsType: Int) {
        handleCancel("Export paused: system background processing time limit reached.")
    }

    override fun onDestroy() {
        exportEngine?.cancel()
        releaseWakeLock()
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    private fun handleCancel(reason: String) {
        exportEngine?.cancel()
        _progressState.value = ExportProgressState.Cancelled(reason)
        showFinishedNotification("Export cancelled", reason)
        finishService()
    }

    private fun finishService() {
        releaseWakeLock()
        ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
        stopSelf()
    }

    private fun promoteToForeground(
        title: String,
        content: String,
        progress: Int,
        indeterminate: Boolean
    ) {
        val notification = buildProgressNotification(title, content, progress, indeterminate)
        val fgsType = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.VANILLA_ICE_CREAM) {
            ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROCESSING
        } else {
            0
        }
        ServiceCompat.startForeground(this, NOTIFICATION_ID_PROGRESS, notification, fgsType)
    }

    private fun updateNotification(
        title: String,
        content: String,
        progress: Int,
        indeterminate: Boolean
    ) {
        val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        manager.notify(
            NOTIFICATION_ID_PROGRESS,
            buildProgressNotification(title, content, progress, indeterminate)
        )
    }

    private fun buildProgressNotification(
        title: String,
        content: String,
        progress: Int,
        indeterminate: Boolean
    ): Notification {
        val cancelIntent = Intent(this, ExportForegroundService::class.java).apply {
            action = ACTION_CANCEL_EXPORT
        }
        val cancelPendingIntent = PendingIntent.getService(
            this,
            0,
            cancelIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.stat_sys_upload)
            .setContentTitle(title)
            .setContentText(content)
            .setOnlyAlertOnce(true)
            .setOngoing(true)
            .setCategory(NotificationCompat.CATEGORY_PROGRESS)
            .setProgress(100, progress.coerceIn(0, 100), indeterminate)
            .addAction(
                android.R.drawable.ic_menu_close_clear_cancel,
                "Cancel",
                cancelPendingIntent
            )
            .build()
    }

    private fun showFinishedNotification(title: String, content: String) {
        val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        val done = NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.stat_sys_upload_done)
            .setContentTitle(title)
            .setContentText(content)
            .setAutoCancel(true)
            .build()
        manager.notify(NOTIFICATION_ID_RESULT, done)
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "Video Exports",
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = "Shows progress for offline MP4 video exports."
            }
            val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            manager.createNotificationChannel(channel)
        }
    }

    private fun acquireWakeLock() {
        releaseWakeLock()
        val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
        wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "CadenceStudio:ExportWakeLock").apply {
            acquire(30 * 60 * 1000L) // 30-minute safety cap
        }
    }

    private fun releaseWakeLock() {
        wakeLock?.let { if (it.isHeld) it.release() }
        wakeLock = null
    }

    companion object {
        const val ACTION_START_EXPORT = "com.cadencestudio.action.START_EXPORT"
        const val ACTION_CANCEL_EXPORT = "com.cadencestudio.action.CANCEL_EXPORT"

        private const val CHANNEL_ID = "cadence_video_exports"
        private const val NOTIFICATION_ID_PROGRESS = 4101
        private const val NOTIFICATION_ID_RESULT = 4102

        @Volatile
        private var pendingConfig: RenderProjectConfig? = null

        private val _progressState = MutableStateFlow<ExportProgressState>(ExportProgressState.Idle)
        val progressState: StateFlow<ExportProgressState> = _progressState.asStateFlow()

        fun startExport(context: Context, config: RenderProjectConfig) {
            pendingConfig = config
            val intent = Intent(context, ExportForegroundService::class.java).apply {
                action = ACTION_START_EXPORT
            }
            context.startForegroundService(intent)
        }

        fun cancelExport(context: Context) {
            val intent = Intent(context, ExportForegroundService::class.java).apply {
                action = ACTION_CANCEL_EXPORT
            }
            context.startService(intent)
        }
    }
}
