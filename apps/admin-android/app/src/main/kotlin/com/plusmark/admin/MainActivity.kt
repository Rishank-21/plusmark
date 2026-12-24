package com.plusmark.admin

import android.Manifest
import android.content.Intent
import android.graphics.Color as AndroidColor
import android.os.Build
import android.os.Bundle
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Badge
import androidx.compose.material3.BadgedBox
import androidx.compose.material3.Icon
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.lifecycleScope
import com.plusmark.admin.alerts.AlertPoller
import com.plusmark.admin.alerts.FcmTokenSync
import com.plusmark.admin.alerts.NotificationHelper
import com.plusmark.admin.alerts.OrderAlertService
import com.plusmark.admin.alerts.OrderAlertWorker
import com.plusmark.admin.data.AdminConfig
import com.plusmark.admin.data.AdminNotification
import com.plusmark.admin.data.AdminTab
import com.plusmark.admin.data.AlertPreferences
import com.plusmark.admin.data.AlertSettings
import com.plusmark.admin.data.OrderFilterRequest
import com.plusmark.admin.data.PollResult
import com.plusmark.admin.data.SupabaseAdminApi
import com.plusmark.admin.data.extractOrderIdFromHref
import com.plusmark.admin.ui.AlertsScreen
import com.plusmark.admin.ui.AuthScreen
import com.plusmark.admin.ui.DashboardScreen
import com.plusmark.admin.ui.LiveScreen
import com.plusmark.admin.ui.MoreScreen
import com.plusmark.admin.ui.OrderDetailScreen
import com.plusmark.admin.ui.OrdersScreen
import com.plusmark.admin.ui.theme.PlusmarkAdminTheme
import com.plusmark.admin.ui.theme.PlusmarkMuted
import com.plusmark.admin.ui.theme.PlusmarkNavy
import com.plusmark.admin.ui.theme.PlusmarkOrange
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

class MainActivity : ComponentActivity() {
  private lateinit var prefs: AlertPreferences

  private val activeTabState = mutableStateOf(AdminTab.DASHBOARD)
  private val selectedOrderIdState = mutableStateOf<String?>(null)
  private val ordersFilterState = mutableStateOf(OrderFilterRequest())
  private val lowStockTriggerState = mutableIntStateOf(0)
  private val notificationPermGranted = mutableStateOf(true)
  private val notificationsState = mutableStateOf<List<AdminNotification>>(emptyList())
  private val settingsState = mutableStateOf(AlertSettings())
  private val syncingState = mutableStateOf(false)
  private val statusMessageState = mutableStateOf<String?>(null)
  private val lastCheckedLabelState = mutableStateOf("Never")
  private val fcmStatusState = mutableStateOf("Initializing…")

  private val notificationPermLauncher = registerForActivityResult(
    ActivityResultContracts.RequestPermission()
  ) { granted ->
    notificationPermGranted.value = granted
    if (granted) Toast.makeText(this, "Order alerts enabled!", Toast.LENGTH_SHORT).show()
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge(
      statusBarStyle = SystemBarStyle.light(AndroidColor.WHITE, AndroidColor.WHITE),
      navigationBarStyle = SystemBarStyle.light(AndroidColor.WHITE, AndroidColor.WHITE)
    )
    super.onCreate(savedInstanceState)
    prefs = AlertPreferences(this)
    notificationPermGranted.value = NotificationHelper.hasPostPermission(this)
    settingsState.value = prefs.getSettings()
    notificationsState.value = prefs.loadCachedNotifications()
    lastCheckedLabelState.value = formatCheckedTime(prefs.getLastCheckedAtMs())
    statusMessageState.value = prefs.getLastError()
    fcmStatusState.value = prefs.getFcmSyncStatus()

    handleTargetIntent(intent)

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && !notificationPermGranted.value) {
      notificationPermLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
    }

    onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
      override fun handleOnBackPressed() {
        when {
          selectedOrderIdState.value != null -> selectedOrderIdState.value = null
          activeTabState.value != AdminTab.DASHBOARD -> activeTabState.value = AdminTab.DASHBOARD
          else -> {
            isEnabled = false
            onBackPressedDispatcher.onBackPressed()
          }
        }
      }
    })

    setContent {
      PlusmarkAdminTheme {
        val hasSession by prefs.hasSession.collectAsState()
        val unreadCount by prefs.unreadCount.collectAsState()
        val activeTab by activeTabState
        val selectedOrderId by selectedOrderIdState
        val ordersFilter by ordersFilterState
        val lowStockTrigger by lowStockTriggerState
        val hasPerm by notificationPermGranted
        val items by notificationsState
        val settings by settingsState
        val isSyncing by syncingState
        val statusMessage by statusMessageState
        val lastChecked by lastCheckedLabelState
        val fcmStatus by fcmStatusState
        val scope = rememberCoroutineScope()

        if (!hasSession) {
          AuthScreen(
            onAuthenticated = { tokens, _ ->
              prefs.saveSession(tokens)
              if (prefs.getSettings().backgroundPollingEnabled) {
                OrderAlertWorker.schedule(this@MainActivity)
              }
              FcmTokenSync.fetchAndRegister(this@MainActivity) { status ->
                fcmStatusState.value = status
              }
              refreshAlerts(notifyNew = true)
            }
          )
          return@PlusmarkAdminTheme
        }

        LaunchedEffect(Unit) {
          FcmTokenSync.fetchAndRegister(this@MainActivity) { status ->
            fcmStatusState.value = status
          }
          refreshAlerts(notifyNew = true)
        }

        fun signOutNow() {
          val access = prefs.getSession()?.accessToken
          val savedFcmToken = prefs.getFcmToken()
          OrderAlertService.stop(this@MainActivity)
          OrderAlertWorker.cancel(this@MainActivity)
          prefs.clearSession()
          selectedOrderIdState.value = null
          activeTabState.value = AdminTab.DASHBOARD
          fcmStatusState.value = "Signed out"
          if (access != null) {
            scope.launch(Dispatchers.IO) {
              FcmTokenSync.unregisterBlocking(access, savedFcmToken)
              SupabaseAdminApi().signOut(access)
            }
          }
        }

        // Keep the main Scaffold mounted beneath OrderDetailScreen so Orders search,
        // active filters, and list scroll position survive opening and closing an order.
        Box(modifier = Modifier.fillMaxSize()) {
          Scaffold(
            contentWindowInsets = WindowInsets(0, 0, 0, 0),
            bottomBar = {
              NavigationBar(containerColor = Color.White, tonalElevation = 0.dp) {
                AdminTab.entries.forEach { tab ->
                  val selected = activeTab == tab
                  val iconRes = when (tab) {
                    AdminTab.DASHBOARD -> R.drawable.ic_nav_home
                    AdminTab.ORDERS -> R.drawable.ic_nav_orders
                    AdminTab.LIVE -> R.drawable.ic_nav_live
                    AdminTab.ALERTS -> R.drawable.ic_nav_alerts
                    AdminTab.MORE -> R.drawable.ic_nav_more
                  }
                  NavigationBarItem(
                    selected = selected,
                    onClick = {
                      activeTabState.value = tab
                      if (tab == AdminTab.ALERTS) refreshAlerts(notifyNew = false)
                    },
                    icon = {
                      if (tab == AdminTab.ALERTS && unreadCount > 0) {
                        BadgedBox(
                          badge = {
                            Badge(containerColor = PlusmarkOrange, contentColor = Color.White) {
                              Text(if (unreadCount > 9) "9+" else unreadCount.toString(), fontSize = 9.sp)
                            }
                          }
                        ) {
                          Icon(
                            painter = painterResource(iconRes),
                            contentDescription = tab.label,
                            modifier = Modifier.size(21.dp)
                          )
                        }
                      } else {
                        Icon(
                          painter = painterResource(iconRes),
                          contentDescription = tab.label,
                          modifier = Modifier.size(21.dp)
                        )
                      }
                    },
                    label = {
                      Text(
                        text = tab.label,
                        fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                        fontSize = 11.sp,
                        maxLines = 1,
                        softWrap = false
                      )
                    },
                    colors = NavigationBarItemDefaults.colors(
                      selectedIconColor = PlusmarkNavy,
                      selectedTextColor = PlusmarkNavy,
                      unselectedIconColor = PlusmarkMuted,
                      unselectedTextColor = PlusmarkMuted,
                      indicatorColor = Color(0xFFE8EEF8)
                    )
                  )
                }
              }
            }
          ) { innerPadding ->
            Box(modifier = Modifier.fillMaxSize().padding(innerPadding)) {
              when (activeTab) {
                AdminTab.DASHBOARD -> DashboardScreen(
                  prefs = prefs,
                  onOpenOrder = { id -> selectedOrderIdState.value = id },
                  onOpenOrdersFilter = { req ->
                    ordersFilterState.value = req.copy(nonce = ordersFilterState.value.nonce + 1)
                    activeTabState.value = AdminTab.ORDERS
                  },
                  onOpenLowStock = {
                    lowStockTriggerState.intValue += 1
                    activeTabState.value = AdminTab.MORE
                  },
                  onOpenLiveTab = { activeTabState.value = AdminTab.LIVE },
                  onAuthLost = { signOutNow() }
                )

                AdminTab.ORDERS -> OrdersScreen(
                  prefs = prefs,
                  filterRequest = ordersFilter,
                  onFilterChanged = { updated -> ordersFilterState.value = updated },
                  onOpenOrder = { id -> selectedOrderIdState.value = id },
                  onAuthLost = { signOutNow() }
                )

                AdminTab.LIVE -> LiveScreen(
                  prefs = prefs,
                  onAuthLost = { signOutNow() }
                )

                AdminTab.ALERTS -> AlertsScreen(
                  hasSession = hasSession,
                  hasNotificationPermission = hasPerm,
                  notifications = items,
                  settings = settings,
                  isSyncing = isSyncing,
                  lastCheckedLabel = lastChecked,
                  statusMessage = statusMessage,
                  fcmStatus = fcmStatus,
                  onRefresh = { refreshAlerts(notifyNew = true) },
                  onRequestPermission = {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                      notificationPermLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
                    }
                  },
                  onToggleLiveMonitor = { enabled ->
                    prefs.setLiveMonitorEnabled(enabled)
                    settingsState.value = prefs.getSettings()
                    if (enabled) OrderAlertService.start(this@MainActivity)
                    else OrderAlertService.stop(this@MainActivity)
                  },
                  onToggleBackgroundPolling = { enabled ->
                    prefs.setBackgroundPollingEnabled(enabled)
                    settingsState.value = prefs.getSettings()
                    if (enabled) OrderAlertWorker.schedule(this@MainActivity)
                    else OrderAlertWorker.cancel(this@MainActivity)
                  },
                  onToggleSound = { enabled ->
                    prefs.setSoundEnabled(enabled)
                    settingsState.value = prefs.getSettings()
                  },
                  onSendTestAlert = {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && !NotificationHelper.hasPostPermission(this@MainActivity)) {
                      notificationPermLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
                    } else {
                      NotificationHelper.postTestAlert(this@MainActivity, prefs.getSettings().soundEnabled)
                      Toast.makeText(this@MainActivity, "Test alert sent!", Toast.LENGTH_SHORT).show()
                    }
                  },
                  onMarkAllRead = {
                    scope.launch {
                      val ok = withContext(Dispatchers.IO) { AlertPoller.markRead(this@MainActivity, null) }
                      if (ok) notificationsState.value = prefs.loadCachedNotifications()
                      else Toast.makeText(this@MainActivity, "Could not mark alerts read.", Toast.LENGTH_SHORT).show()
                    }
                  },
                  onOpenNotification = { item ->
                    if (item.isUnread) {
                      scope.launch {
                        withContext(Dispatchers.IO) { AlertPoller.markRead(this@MainActivity, listOf(item.id)) }
                        notificationsState.value = prefs.loadCachedNotifications()
                      }
                    }
                    val oid = item.orderId ?: extractOrderIdFromHref(item.actionHref)
                    if (oid != null) {
                      selectedOrderIdState.value = oid
                    } else {
                      activeTabState.value = AdminTab.ORDERS
                    }
                  }
                )

                AdminTab.MORE -> MoreScreen(
                  prefs = prefs,
                  openLowStockTrigger = lowStockTrigger,
                  onSignOut = { signOutNow() },
                  onAuthLost = { signOutNow() }
                )
              }
            }
          }

          AnimatedVisibility(
            visible = selectedOrderId != null,
            enter = slideInHorizontally { it / 2 } + fadeIn(),
            exit = slideOutHorizontally { it / 2 } + fadeOut()
          ) {
            selectedOrderId?.let { oid ->
              OrderDetailScreen(
                prefs = prefs,
                orderId = oid,
                onBack = { selectedOrderIdState.value = null },
                onAuthLost = { signOutNow() }
              )
            }
          }
        }
      }
    }
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    setIntent(intent)
    handleTargetIntent(intent)
  }

  override fun onResume() {
    super.onResume()
    notificationPermGranted.value = NotificationHelper.hasPostPermission(this)
    if (prefs.getSession() != null) refreshAlerts(notifyNew = true)
  }

  private fun handleTargetIntent(intent: Intent?) {
    if (intent == null) return
    val rawOrderId = intent.getStringExtra("order_id")?.takeIf { it.isNotBlank() }
    val path = intent.getStringExtra(AdminConfig.EXTRA_TARGET_PATH)
      ?: intent.getStringExtra("action_href")
      ?: rawOrderId?.let { "/admin/orders/$it" }
      ?: return
    val safePath = AdminConfig.sanitizeAdminPath(path)
    val orderId = extractOrderIdFromHref(safePath)
    if (orderId != null) {
      selectedOrderIdState.value = orderId
    } else if (safePath.startsWith("/admin/live")) {
      activeTabState.value = AdminTab.LIVE
    } else if (safePath == "/admin") {
      activeTabState.value = AdminTab.DASHBOARD
    } else {
      activeTabState.value = AdminTab.ORDERS
    }
  }

  private fun refreshAlerts(notifyNew: Boolean) {
    if (syncingState.value) return
    syncingState.value = true
    lifecycleScope.launch {
      val result = withContext(Dispatchers.IO) {
        AlertPoller.poll(applicationContext, notifyNew = notifyNew)
      }
      syncingState.value = false
      lastCheckedLabelState.value = formatCheckedTime(prefs.getLastCheckedAtMs())
      when (result) {
        is PollResult.Ok -> {
          notificationsState.value = result.items
          statusMessageState.value = null
        }
        is PollResult.NotSignedIn -> statusMessageState.value = "Please sign in again."
        is PollResult.NotAdminOrMfaRequired -> statusMessageState.value = "Complete authenticator (MFA) verification."
        is PollResult.Error -> statusMessageState.value = prefs.getLastError() ?: result.message
      }
    }
  }

  private fun formatCheckedTime(ms: Long): String {
    if (ms <= 0L) return "Never"
    return SimpleDateFormat("h:mm a", Locale.getDefault()).format(Date(ms))
  }
}
