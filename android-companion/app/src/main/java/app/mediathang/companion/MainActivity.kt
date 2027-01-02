package app.mediathang.companion

import android.Manifest
import android.annotation.SuppressLint
import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.res.ColorStateList
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.text.InputType
import android.text.TextUtils
import android.view.Gravity
import android.view.View
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import com.google.android.material.button.MaterialButton
import com.google.android.material.button.MaterialButtonToggleGroup
import com.google.android.material.card.MaterialCardView
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import com.google.android.material.materialswitch.MaterialSwitch
import com.google.android.material.snackbar.Snackbar
import com.google.android.material.textfield.TextInputEditText
import com.google.android.material.textfield.TextInputLayout
import java.util.Locale

/**
 * MediaThang Android 14 Companion App (Material Design 3).
 * Manages Bluetooth RFCOMM/SPP connection, Android 13-15 permissions, live phone media relay,
 * and synced Car Thing settings for Stocks, Flights, Sports Scores, and News Feed.
 */
class MainActivity : AppCompatActivity() {

    private lateinit var rootLayout: LinearLayout
    private lateinit var statusBadge: TextView
    private lateinit var mediaStatusLabel: TextView
    private lateinit var navToggleGroup: MaterialButtonToggleGroup
    private var navConnectId = 0
    private var navFeedsId = 0

    private lateinit var connectTabContainer: LinearLayout
    private lateinit var feedsTabContainer: LinearLayout

    // Connect tab views
    private lateinit var devicesContainer: LinearLayout
    private lateinit var autoConnectSwitch: MaterialSwitch
    private lateinit var autoConnectSubtitle: TextView
    private lateinit var btPermStatus: TextView
    private lateinit var notifPermStatus: TextView
    private lateinit var gpsPermStatus: TextView

    // Weather Location views
    private lateinit var weatherCityLayout: TextInputLayout
    private lateinit var weatherCityInput: TextInputEditText

    // Stock Ticker views
    private lateinit var stocksEnabledSwitch: MaterialSwitch
    private lateinit var symbolsLayout: TextInputLayout
    private lateinit var symbolsInput: TextInputEditText
    private lateinit var stocksCadenceGroup: MaterialButtonToggleGroup
    private val stocksCadenceIds = linkedMapOf<Int, Int>()
    private lateinit var stocksMarketHoursSwitch: MaterialSwitch
    private lateinit var keyLayout: TextInputLayout
    private lateinit var keyInput: TextInputEditText

    // Flight Tracker views
    private lateinit var flightsEnabledSwitch: MaterialSwitch
    private lateinit var flightsTabGroup: MaterialButtonToggleGroup
    private var flightsNearbyId = 0
    private var flightsTrackId = 0
    private lateinit var flightCallsignLayout: TextInputLayout
    private lateinit var flightCallsignInput: TextInputEditText
    private lateinit var flightRadiusGroup: MaterialButtonToggleGroup
    private val flightRadiusIds = linkedMapOf<Int, Int>()

    // Sports Scores views
    private lateinit var sportsEnabledSwitch: MaterialSwitch
    private lateinit var sportsLeaguePickerBtn: MaterialButton
    private lateinit var sportsFavLayout: TextInputLayout
    private lateinit var sportsFavInput: TextInputEditText
    private lateinit var sportsRefreshGroup: MaterialButtonToggleGroup
    private val sportsRefreshIds = linkedMapOf<Int, Int>()

    // News Feed views
    private lateinit var rssEnabledSwitch: MaterialSwitch
    private lateinit var rssLocalModeSwitch: MaterialSwitch
    private lateinit var rssPresetPickerBtn: MaterialButton
    private lateinit var rssCustomUrlLayout: TextInputLayout
    private lateinit var rssCustomUrlInput: TextInputEditText
    private lateinit var rssAutoAdvanceGroup: MaterialButtonToggleGroup
    private val rssAutoAdvanceIds = linkedMapOf<Int, Int>()

    private var selectedAddress: String = ""
    private var isUpdatingUi = false

    private val permissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) {
        refreshPermissionStatus()
        refreshPairedDevices()
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        rootLayout = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            fitsSystemWindows = true
            setBackgroundColor(COLOR_SURFACE)
        }

        // Sticky Material 3 Top Header & Navigation Bar
        val topChrome = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(COLOR_SURFACE_CONTAINER_LOW)
            setPadding(dp(20), dp(18), dp(20), dp(14))
        }

        val brandRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { bottomMargin = dp(12) }
        }

        val appIcon = ImageView(this).apply {
            setImageResource(R.drawable.ic_mediathang_launcher_full)
            scaleType = ImageView.ScaleType.CENTER_CROP
            background = GradientDrawable().apply {
                shape = GradientDrawable.RECTANGLE
                cornerRadius = dp(12).toFloat()
            }
            clipToOutline = true
            layoutParams = LinearLayout.LayoutParams(dp(44), dp(44)).apply {
                marginEnd = dp(12)
            }
        }

        val titleCol = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
        }
        titleCol.addView(TextView(this).apply {
            text = "MediaThang"
            textSize = 21f
            typeface = Typeface.create("sans-serif-medium", Typeface.BOLD)
            setTextColor(COLOR_ON_SURFACE)
        })
        titleCol.addView(TextView(this).apply {
            text = "Car Thing Companion"
            textSize = 12f
            setTextColor(COLOR_ON_SURFACE_VARIANT)
        })

        statusBadge = TextView(this).apply {
            textSize = 11f
            typeface = Typeface.create("sans-serif-medium", Typeface.BOLD)
            setPadding(dp(10), dp(5), dp(10), dp(5))
            maxLines = 1
            ellipsize = TextUtils.TruncateAt.END
            maxWidth = dp(156)
        }

        brandRow.addView(appIcon)
        brandRow.addView(titleCol)
        brandRow.addView(statusBadge)
        topChrome.addView(brandRow)

        // Compact Live Now Playing Bar
        mediaStatusLabel = TextView(this).apply {
            textSize = 12f
            setTextColor(COLOR_ON_SURFACE_VARIANT)
            maxLines = 1
            ellipsize = TextUtils.TruncateAt.END
            background = makePillBg(COLOR_SURFACE_CONTAINER, COLOR_OUTLINE_VARIANT, dp(12))
            setPadding(dp(12), dp(8), dp(12), dp(8))
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { bottomMargin = dp(12) }
        }
        topChrome.addView(mediaStatusLabel)

        // Material 3 Segmented Tab Switcher (Connect | Car Thing Feeds)
        navConnectId = View.generateViewId()
        navFeedsId = View.generateViewId()
        navToggleGroup = makeSegmentedGroup(
            options = listOf(navConnectId to "Connect", navFeedsId to "Car Thing Feeds"),
            bottomMarginDp = 0
        ) { checkedId ->
            if (!::connectTabContainer.isInitialized || !::feedsTabContainer.isInitialized) return@makeSegmentedGroup
            val showConnect = checkedId == navConnectId
            connectTabContainer.visibility = if (showConnect) View.VISIBLE else View.GONE
            feedsTabContainer.visibility = if (showConnect) View.GONE else View.VISIBLE
        }
        topChrome.addView(navToggleGroup)

        val divider = View(this).apply {
            setBackgroundColor(COLOR_OUTLINE_VARIANT)
            layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(1))
        }

        // Scrollable Body
        val scroll = ScrollView(this).apply {
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                0,
                1f
            )
            isFillViewport = true
        }
        val body = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(16), dp(16), dp(16), dp(32))
        }

        connectTabContainer = buildConnectTab()
        feedsTabContainer = buildFeedsTab().apply {
            visibility = View.GONE
        }

        // Check default tab only AFTER both tab containers are initialized
        navToggleGroup.check(navConnectId)

        body.addView(connectTabContainer)
        body.addView(feedsTabContainer)
        scroll.addView(body)

        rootLayout.addView(topChrome)
        rootLayout.addView(divider)
        rootLayout.addView(scroll)
        setContentView(rootLayout)

        BluetoothSppService.onStatusChanged = { msg ->
            runOnUiThread { updateStatusBadge(msg) }
        }
        BluetoothSppService.onMediaChanged = { snap ->
            runOnUiThread { updateMediaPreview(snap) }
        }

        updateStatusBadge(BluetoothSppService.currentStatus)
        refreshPermissionStatus()
        refreshKeyStatus()
        refreshCompanionSettingsUi()
        updateMediaPreview(MediaSessionRelay.lastSnapshot)
        requestRequiredPermissions()
    }

    private fun buildConnectTab(): LinearLayout {
        val col = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
        }

        // Card 1: Paired Car Thing Devices
        val (devicesCard, devicesBody) = makeM3Card(
            title = "Paired Car Thing",
            subtitle = "Tap your paired Car Thing to start the Bluetooth bridge."
        )
        devicesContainer = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
        }
        devicesBody.addView(devicesContainer)

        val autoRow = makeSwitchRow(
            title = "Auto-Connect on Car Start",
            subtitle = "Reconnect automatically when Bluetooth links",
            onChecked = { checked ->
                prefs().edit().putBoolean(MediaSessionRelay.PREF_AUTO_CONNECT, checked).apply()
                refreshPermissionStatus()
            }
        )
        autoConnectSwitch = autoRow.second
        autoConnectSubtitle = autoRow.third
        devicesBody.addView(makeHairlineDivider())
        devicesBody.addView(autoRow.first)

        devicesBody.addView(makeTonalButton(
            label = "Stop Bluetooth Bridge",
            bgColor = COLOR_SURFACE_CONTAINER_HIGHEST,
            textColor = COLOR_ON_SURFACE
        ) {
            runCatching {
                startService(Intent(this, BluetoothSppService::class.java).apply {
                    action = BluetoothSppService.ACTION_STOP
                })
            }
            showToast("Car Thing bridge stopped")
        })
        col.addView(devicesCard)

        // Card 2: Permissions & Android 14 Setup
        val (permCard, permBody) = makeM3Card(
            title = "Permissions & Setup",
            subtitle = "Required once for Bluetooth relay, Now Playing, and GPS."
        )
        btPermStatus = makeStatusRow("Bluetooth & Notifications")
        notifPermStatus = makeStatusRow("Media Notification Access")
        gpsPermStatus = makeStatusRow("Phone GPS (Weather, Radar & Flights)")
        permBody.addView(btPermStatus)
        permBody.addView(notifPermStatus)
        permBody.addView(gpsPermStatus)

        permBody.addView(makeFilledButton("1. Grant Bluetooth & GPS Permissions") {
            requestRequiredPermissions()
        })
        permBody.addView(makeTonalButton(
            label = "2. Enable Media Notification Access",
            bgColor = COLOR_SECONDARY_CONTAINER,
            textColor = COLOR_ON_SECONDARY_CONTAINER
        ) {
            runCatching {
                startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))
            }.onFailure {
                showToast("Open Android Settings → Notification access → MediaThang")
            }
        })

        val helpRow = makeHorizontalRow()
        helpRow.addView(makeOutlinedButton("App Info (Restricted)", weight = 1.2f, endMarginDp = 8) {
            openAppInfoSettings()
        })
        helpRow.addView(makeOutlinedButton("Setup Help", weight = 0.8f, endMarginDp = 0) {
            showRestrictedSettingsHelpDialog()
        })
        permBody.addView(helpRow)
        col.addView(permCard)

        return col
    }

    private fun buildFeedsTab(): LinearLayout {
        val col = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
        }

        col.addView(TextView(this).apply {
            text = "All changes save locally and sync live to your Car Thing."
            textSize = 12f
            setTextColor(COLOR_ON_SURFACE_VARIANT)
            setPadding(dp(4), 0, dp(4), dp(12))
        })

        col.addView(buildWeatherCard())
        col.addView(buildStocksCard())
        col.addView(buildFlightsCard())
        col.addView(buildSportsCard())
        col.addView(buildNewsCard())

        return col
    }

    private fun buildWeatherCard(): MaterialCardView {
        val (card, body) = makeM3Card(
            title = "Weather Location",
            subtitle = "Search any city or use automatic phone GPS"
        )

        val (cityTil, cityEdit) = makeTextField(
            hint = "Search any city (e.g. Portland, London, Tokyo)",
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_CAP_WORDS,
            endIcon = TextInputLayout.END_ICON_CLEAR_TEXT
        )
        weatherCityLayout = cityTil
        weatherCityInput = cityEdit
        body.addView(cityTil)

        val btnRow = makeHorizontalRow()
        btnRow.addView(makeTonalButton(
            label = "Set City",
            bgColor = COLOR_PRIMARY_CONTAINER,
            textColor = COLOR_ON_PRIMARY_CONTAINER,
            weight = 1f,
            endMarginDp = 8
        ) {
            searchAndSetWeatherCity()
        })
        btnRow.addView(makeOutlinedButton("Use Phone GPS", weight = 1f, endMarginDp = 0) {
            resetWeatherToPhoneGps()
        })
        body.addView(btnRow)

        return card
    }

    private fun buildStocksCard(): MaterialCardView {
        val (card, body, enabledSwitch) = makeM3ToggleCard(
            title = "Stock Ticker",
            subtitle = "Watchlist quotes & Alpha Vantage key"
        ) { checked ->
            prefs().edit().putBoolean(InfoFeedsRelay.PREF_STOCKS_ENABLED, checked).apply()
            syncToCarThing("Stock Ticker ${if (checked) "enabled" else "hidden"}")
        }
        stocksEnabledSwitch = enabledSwitch

        val (symTil, symEdit) = makeTextField(
            hint = "Watchlist tickers (up to 6, comma-separated)",
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_CAP_CHARACTERS,
            endIcon = TextInputLayout.END_ICON_CLEAR_TEXT
        )
        symbolsLayout = symTil
        symbolsInput = symEdit
        body.addView(symTil)

        body.addView(makeTonalButton(
            label = "Save Watchlist Tickers",
            bgColor = COLOR_PRIMARY_CONTAINER,
            textColor = COLOR_ON_PRIMARY_CONTAINER
        ) {
            saveStockSymbols()
        })

        body.addView(makeFieldLabel("Quote Refresh Cadence"))
        stocksCadenceIds.clear()
        val cadenceOptions = listOf(15, 30, 60).map { min ->
            val id = View.generateViewId()
            stocksCadenceIds[min] = id
            id to "${min}m"
        }
        stocksCadenceGroup = makeSegmentedGroup(cadenceOptions) { checkedId ->
            val min = stocksCadenceIds.entries.firstOrNull { it.value == checkedId }?.key ?: return@makeSegmentedGroup
            prefs().edit().putInt(InfoFeedsRelay.PREF_STOCKS_REFRESH_MIN, min).apply()
            syncToCarThing("Stocks refresh set to ${min}m")
        }
        body.addView(stocksCadenceGroup)

        val mktRow = makeSwitchRow(
            title = "Market Hours Only",
            subtitle = "Refresh 9:30 AM – 4:00 PM ET weekdays"
        ) { checked ->
            prefs().edit().putBoolean(InfoFeedsRelay.PREF_STOCKS_MARKET_HOURS, checked).apply()
            syncToCarThing("Market hours filter ${if (checked) "on" else "off"}")
        }
        stocksMarketHoursSwitch = mktRow.second
        body.addView(mktRow.first)

        body.addView(makeHairlineDivider())

        val (kTil, kEdit) = makeTextField(
            hint = "Alpha Vantage API Key",
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD,
            endIcon = TextInputLayout.END_ICON_PASSWORD_TOGGLE
        )
        keyLayout = kTil
        keyInput = kEdit
        body.addView(kTil)

        val keyRow = makeHorizontalRow()
        keyRow.addView(makeTonalButton(
            label = "Save Key",
            bgColor = COLOR_TERTIARY_CONTAINER,
            textColor = COLOR_ON_TERTIARY_CONTAINER,
            weight = 1f,
            endMarginDp = 8
        ) {
            saveAlphaVantageKey()
        })
        keyRow.addView(makeOutlinedButton("Clear Key", weight = 1f, endMarginDp = 0) {
            clearAlphaVantageKey()
        })
        body.addView(keyRow)

        return card
    }

    private fun buildFlightsCard(): MaterialCardView {
        val (card, body, enabledSwitch) = makeM3ToggleCard(
            title = "Flight Tracker",
            subtitle = "Live ADS-B overhead radar & callsign tracking"
        ) { checked ->
            prefs().edit().putBoolean(InfoFeedsRelay.PREF_FLIGHTS_ENABLED, checked).apply()
            syncToCarThing("Flight Tracker ${if (checked) "enabled" else "hidden"}")
        }
        flightsEnabledSwitch = enabledSwitch

        body.addView(makeFieldLabel("Default Screen View"))
        flightsNearbyId = View.generateViewId()
        flightsTrackId = View.generateViewId()
        flightsTabGroup = makeSegmentedGroup(
            listOf(flightsNearbyId to "Overhead Radar", flightsTrackId to "Track Flight")
        ) { checkedId ->
            val mode = if (checkedId == flightsTrackId) "track" else "nearby"
            prefs().edit().putString(InfoFeedsRelay.PREF_FLIGHTS_DEFAULT_TAB, mode).apply()
            syncToCarThing("Flight view set to ${if (mode == "track") "Track Flight" else "Overhead Radar"}")
        }
        body.addView(flightsTabGroup)

        val (csTil, csEdit) = makeTextField(
            hint = "Search & Track Callsign (e.g. DAL131, UAL218)",
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_CAP_CHARACTERS,
            endIcon = TextInputLayout.END_ICON_CLEAR_TEXT
        )
        flightCallsignLayout = csTil
        flightCallsignInput = csEdit
        body.addView(csTil)

        val csRow = makeHorizontalRow()
        csRow.addView(makeTonalButton(
            label = "Search & Track Now",
            bgColor = COLOR_PRIMARY_CONTAINER,
            textColor = COLOR_ON_PRIMARY_CONTAINER,
            weight = 1.25f,
            endMarginDp = 8
        ) {
            searchAndTrackFlightCallsign()
        })
        csRow.addView(makeOutlinedButton("Overhead Mode", weight = 0.85f, endMarginDp = 0) {
            prefs().edit().putString(InfoFeedsRelay.PREF_FLIGHTS_DEFAULT_TAB, "nearby").apply()
            refreshCompanionSettingsUi()
            syncToCarThing("Switched Car Thing to Overhead Radar")
        })
        body.addView(csRow)

        body.addView(makeFieldLabel("Overhead Radar Radius"))
        flightRadiusIds.clear()
        val radiusOptions = listOf(15, 25, 40, 60, 75).map { nm ->
            val id = View.generateViewId()
            flightRadiusIds[nm] = id
            id to "${nm}nm"
        }
        flightRadiusGroup = makeSegmentedGroup(radiusOptions, bottomMarginDp = 2) { checkedId ->
            val nm = flightRadiusIds.entries.firstOrNull { it.value == checkedId }?.key ?: return@makeSegmentedGroup
            prefs().edit().putInt(InfoFeedsRelay.PREF_FLIGHTS_RADIUS_NM, nm).apply()
            syncToCarThing("Radar radius set to ${nm}nm")
        }
        body.addView(flightRadiusGroup)

        return card
    }

    private fun buildSportsCard(): MaterialCardView {
        val (card, body, enabledSwitch) = makeM3ToggleCard(
            title = "Sports Scores",
            subtitle = "Default league, favorite team & live refresh"
        ) { checked ->
            prefs().edit().putBoolean(InfoFeedsRelay.PREF_SPORTS_ENABLED, checked).apply()
            syncToCarThing("Sports Scores ${if (checked) "enabled" else "hidden"}")
        }
        sportsEnabledSwitch = enabledSwitch

        body.addView(makeFieldLabel("Default League"))
        sportsLeaguePickerBtn = makeOutlinedButton("League: NBA · Tap to change", fullWidth = true) {
            showSportsLeaguePicker()
        }
        body.addView(sportsLeaguePickerBtn)

        val (favTil, favEdit) = makeTextField(
            hint = "Favorite Team (e.g. SEA, LAL, KC)",
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_CAP_CHARACTERS,
            endIcon = TextInputLayout.END_ICON_CLEAR_TEXT
        )
        sportsFavLayout = favTil
        sportsFavInput = favEdit
        body.addView(favTil)

        val favRow = makeHorizontalRow()
        favRow.addView(makeTonalButton(
            label = "Save Favorite",
            bgColor = COLOR_PRIMARY_CONTAINER,
            textColor = COLOR_ON_PRIMARY_CONTAINER,
            weight = 1f,
            endMarginDp = 8
        ) {
            saveSportsFavoriteTeam()
        })
        favRow.addView(makeOutlinedButton("Clear", weight = 0.7f, endMarginDp = 0) {
            prefs().edit().putString(InfoFeedsRelay.PREF_SPORTS_FAVORITE_TEAM, "").apply()
            sportsFavInput.setText("")
            refreshCompanionSettingsUi()
            syncToCarThing("Cleared favorite team")
        })
        body.addView(favRow)

        body.addView(makeFieldLabel("Live Score Refresh"))
        sportsRefreshIds.clear()
        val refreshOptions = listOf(45, 60, 120).map { sec ->
            val id = View.generateViewId()
            sportsRefreshIds[sec] = id
            id to if (sec == 120) "2m" else "${sec}s"
        }
        sportsRefreshGroup = makeSegmentedGroup(refreshOptions, bottomMarginDp = 2) { checkedId ->
            val sec = sportsRefreshIds.entries.firstOrNull { it.value == checkedId }?.key ?: return@makeSegmentedGroup
            prefs().edit().putInt(InfoFeedsRelay.PREF_SPORTS_REFRESH_SEC, sec).apply()
            syncToCarThing("Sports refresh set to ${if (sec == 120) "2m" else "${sec}s"}")
        }
        body.addView(sportsRefreshGroup)

        return card
    }

    private fun buildNewsCard(): MaterialCardView {
        val (card, body, enabledSwitch) = makeM3ToggleCard(
            title = "News Feed",
            subtitle = "Built-in RSS sources, local GPS & auto-advance"
        ) { checked ->
            prefs().edit().putBoolean(InfoFeedsRelay.PREF_RSS_ENABLED, checked).apply()
            syncToCarThing("News Feed ${if (checked) "enabled" else "hidden"}")
        }
        rssEnabledSwitch = enabledSwitch

        val localRow = makeSwitchRow(
            title = "Hyperlocal Phone GPS News",
            subtitle = "Use city headlines from your current location"
        ) { checked ->
            prefs().edit().putBoolean(InfoFeedsRelay.PREF_RSS_LOCAL_MODE, checked).apply()
            syncToCarThing("Local GPS news ${if (checked) "on" else "off"}")
        }
        rssLocalModeSwitch = localRow.second
        body.addView(localRow.first)

        body.addView(makeFieldLabel("Built-In News RSS Feed"))
        rssPresetPickerBtn = makeOutlinedButton("Feed: NPR Top News · Tap to change", fullWidth = true) {
            showRssPresetPicker()
        }
        body.addView(rssPresetPickerBtn)

        val (urlTil, urlEdit) = makeTextField(
            hint = "Custom HTTPS RSS URL (optional)",
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI,
            endIcon = TextInputLayout.END_ICON_CLEAR_TEXT
        )
        rssCustomUrlLayout = urlTil
        rssCustomUrlInput = urlEdit
        body.addView(urlTil)

        val customRow = makeHorizontalRow()
        customRow.addView(makeTonalButton(
            label = "Save Custom URL",
            bgColor = COLOR_PRIMARY_CONTAINER,
            textColor = COLOR_ON_PRIMARY_CONTAINER,
            weight = 1.1f,
            endMarginDp = 8
        ) {
            saveCustomRssUrl()
        })
        customRow.addView(makeOutlinedButton("Use Built-In", weight = 0.9f, endMarginDp = 0) {
            val currentPreset = prefs().getString(InfoFeedsRelay.PREF_RSS_PRESET_ID, "npr").orEmpty()
            val restoredPreset = if (currentPreset == "custom" || currentPreset.isBlank()) "npr" else currentPreset
            prefs().edit()
                .putString(InfoFeedsRelay.PREF_RSS_CUSTOM_URL, "")
                .putString(InfoFeedsRelay.PREF_RSS_PRESET_ID, restoredPreset)
                .apply()
            rssCustomUrlInput.setText("")
            rssCustomUrlLayout.error = null
            refreshCompanionSettingsUi()
            syncToCarThing("Switched back to built-in RSS feed")
        })
        body.addView(customRow)

        body.addView(makeFieldLabel("Headline Auto-Advance"))
        rssAutoAdvanceIds.clear()
        val advOptions = listOf(10, 15, 30).map { sec ->
            val id = View.generateViewId()
            rssAutoAdvanceIds[sec] = id
            id to "${sec}s"
        }
        rssAutoAdvanceGroup = makeSegmentedGroup(advOptions, bottomMarginDp = 2) { checkedId ->
            val sec = rssAutoAdvanceIds.entries.firstOrNull { it.value == checkedId }?.key ?: return@makeSegmentedGroup
            prefs().edit().putInt(InfoFeedsRelay.PREF_RSS_AUTO_ADVANCE_SEC, sec).apply()
            syncToCarThing("Headlines advance every ${sec}s")
        }
        body.addView(rssAutoAdvanceGroup)

        return card
    }

    private fun showRestrictedSettingsHelpDialog() {
        MaterialAlertDialogBuilder(this)
            .setTitle("Allow Restricted Settings (Android 13–15)")
            .setMessage(
                "Android blocks Notification Access on sideloaded APKs with 'App was denied access'.\n\n" +
                    "1. Tap 'Enable Media Notification Access' once.\n" +
                    "2. Tap 'App Info (Restricted)' to open MediaThang's App Info screen.\n" +
                    "3. Tap the ⋮ menu in the top-right corner → Allow restricted settings.\n" +
                    "4. Return and enable MediaThang under Notification Access."
            )
            .setPositiveButton("Open App Info") { _, _ -> openAppInfoSettings() }
            .setNegativeButton("Close", null)
            .show()
    }

    private fun showSportsLeaguePicker() {
        val options = InfoFeedsRelay.SPORTS_LEAGUE_OPTIONS
        val labels = options.map { it.second }.toTypedArray()
        val currentId = prefs().getString(InfoFeedsRelay.PREF_SPORTS_LEAGUE, "nba").orEmpty()
        val checkedIdx = options.indexOfFirst { it.first == currentId }.coerceAtLeast(0)

        MaterialAlertDialogBuilder(this)
            .setTitle("Select Default Sports League")
            .setSingleChoiceItems(labels, checkedIdx) { dialog, which ->
                val picked = options[which]
                prefs().edit().putString(InfoFeedsRelay.PREF_SPORTS_LEAGUE, picked.first).apply()
                refreshCompanionSettingsUi()
                syncToCarThing("Default league set to ${picked.second}")
                dialog.dismiss()
            }
            .setNegativeButton("Cancel", null)
            .show()
    }

    private fun showRssPresetPicker() {
        val options = InfoFeedsRelay.RSS_PRESET_OPTIONS
        val labels = options.map { it.second }.toTypedArray()
        val currentId = prefs().getString(InfoFeedsRelay.PREF_RSS_PRESET_ID, "npr").orEmpty()
        val checkedIdx = options.indexOfFirst { it.first == currentId }.coerceAtLeast(0)

        MaterialAlertDialogBuilder(this)
            .setTitle("Select Built-In News Feed")
            .setSingleChoiceItems(labels, checkedIdx) { dialog, which ->
                val picked = options[which]
                prefs().edit()
                    .putString(InfoFeedsRelay.PREF_RSS_PRESET_ID, picked.first)
                    .putString(InfoFeedsRelay.PREF_RSS_CUSTOM_URL, "")
                    .putBoolean(InfoFeedsRelay.PREF_RSS_LOCAL_MODE, false)
                    .apply()
                rssCustomUrlInput.setText("")
                rssCustomUrlLayout.error = null
                refreshCompanionSettingsUi()
                syncToCarThing("News feed set to ${picked.second}")
                dialog.dismiss()
            }
            .setNegativeButton("Cancel", null)
            .show()
    }

    private fun searchAndSetWeatherCity() {
        val clean = weatherCityInput.text?.toString().orEmpty().trim().take(64)
        if (clean.isEmpty()) {
            weatherCityLayout.error = "Enter a city name (e.g. Seattle, Tokyo, Paris)"
            return
        }
        weatherCityLayout.error = null
        weatherCityLayout.helperText = "Searching Open-Meteo for \"$clean\"..."

        Thread {
            val relay = BluetoothSppService.getSharedFeedsRelay(applicationContext)
            val outcome = runCatching {
                val res = relay.handleRpc(
                    "feeds.geocode",
                    org.json.JSONObject().put("query", clean)
                )
                val results = res.optJSONArray("results")
                if (results == null || results.length() == 0) {
                    null
                } else {
                    val hit = results.getJSONObject(0)
                    val lat = hit.optDouble("latitude", Double.NaN)
                    val lon = hit.optDouble("longitude", Double.NaN)
                    if (!lat.isFinite() || !lon.isFinite()) {
                        null
                    } else {
                        val name = hit.optString("name", clean).trim().ifEmpty { clean }
                        val admin1 = hit.optString("admin1", "").trim()
                        val country = hit.optString("country_code", "").trim()
                        val region = admin1.ifEmpty { country }
                        Triple(name, region, Pair(lat, lon))
                    }
                }
            }

            runOnUiThread {
                if (isFinishing || isDestroyed) return@runOnUiThread
                outcome.onSuccess { resolved ->
                    if (resolved == null) {
                        weatherCityLayout.error = "City \"$clean\" not found"
                        refreshCompanionSettingsUi()
                    } else {
                        val (name, region, coords) = resolved
                        prefs().edit()
                            .putBoolean(InfoFeedsRelay.PREF_WEATHER_MANUAL_MODE, true)
                            .putString(InfoFeedsRelay.PREF_WEATHER_CITY_NAME, name)
                            .putString(InfoFeedsRelay.PREF_WEATHER_CITY_REGION, region)
                            .putString(InfoFeedsRelay.PREF_WEATHER_LAT, coords.first.toString())
                            .putString(InfoFeedsRelay.PREF_WEATHER_LON, coords.second.toString())
                            .apply()
                        val label = if (region.isNotEmpty()) "$name, $region" else name
                        weatherCityInput.setText(label)
                        weatherCityLayout.error = null
                        weatherCityLayout.helperText = "Manual city: $label · Synced to Car Thing"
                        BluetoothSppService.pushWeatherLocation(this, useGpsReset = false)
                        showToast("Weather set to $label · Synced")
                    }
                }.onFailure { err ->
                    weatherCityLayout.error = err.message ?: "City lookup failed"
                    refreshCompanionSettingsUi()
                }
            }
        }.start()
    }

    private fun resetWeatherToPhoneGps() {
        weatherCityLayout.error = null
        prefs().edit()
            .putBoolean(InfoFeedsRelay.PREF_WEATHER_MANUAL_MODE, false)
            .apply()
        weatherCityInput.setText("")
        refreshCompanionSettingsUi()
        BluetoothSppService.pushWeatherLocation(this, useGpsReset = true)
        showToast("Weather switched to Phone GPS · Synced")
    }

    private fun saveStockSymbols() {
        val raw = symbolsInput.text?.toString().orEmpty()
        val parsed = raw.split(",", " ", "\n")
            .map { it.trim().uppercase(Locale.US) }
            .filter { InfoFeedsRelay.SYMBOL_REGEX.matches(it) }
            .distinct()
            .take(6)
        if (parsed.isEmpty()) {
            symbolsLayout.error = "Enter 1–6 valid tickers (e.g. AAPL, MSFT, NVDA, SPY)"
            return
        }
        symbolsLayout.error = null
        prefs().edit().putString(InfoFeedsRelay.PREF_STOCKS_SYMBOLS, parsed.joinToString(",")).apply()
        symbolsInput.setText(parsed.joinToString(", "))
        symbolsLayout.helperText = "Active: ${parsed.joinToString(" · ")}"
        BluetoothSppService.clearStocksCache()
        syncToCarThing("Watchlist synced (${parsed.size} tickers)")
    }

    private fun searchAndTrackFlightCallsign() {
        val clean = flightCallsignInput.text?.toString().orEmpty()
            .trim()
            .uppercase(Locale.US)
            .replace(Regex("[^A-Z0-9]"), "")
            .take(10)
        if (!InfoFeedsRelay.CALLSIGN_REGEX.matches(clean)) {
            flightCallsignLayout.error = "Use 2–10 letters/numbers (e.g. DAL131)"
            return
        }
        flightCallsignLayout.error = null
        prefs().edit()
            .putString(InfoFeedsRelay.PREF_FLIGHTS_CALLSIGN, clean)
            .putString(InfoFeedsRelay.PREF_FLIGHTS_DEFAULT_TAB, "track")
            .apply()
        flightCallsignInput.setText(clean)
        refreshCompanionSettingsUi()
        flightCallsignLayout.helperText = "Searching live ADS-B for $clean..."
        syncToCarThing("Tracking $clean on Car Thing")

        // Run a live non-blocking lookup on the shared cached InfoFeedsRelay so the phone confirms flight status immediately
        Thread {
            val relay = BluetoothSppService.getSharedFeedsRelay(applicationContext)
            val summary = runCatching {
                val res = relay.handleRpc(
                    "feeds.flights.callsign",
                    org.json.JSONObject().put("code", clean)
                )
                val fl = res.optJSONObject("flight")
                if (fl == null) {
                    "Synced $clean · Not currently airborne on ADS-B"
                } else {
                    val orig = fl.optString("originIata", "")
                    val dest = fl.optString("destinationIata", "")
                    val route = if (orig.isNotEmpty() && dest.isNotEmpty()) "$orig → $dest · " else ""
                    val alt = if (!fl.isNull("altitudeFt")) "${fl.optInt("altitudeFt")} ft" else "Airborne"
                    "Live: $clean · $route$alt · Synced"
                }
            }.getOrElse { "Tracking $clean · Synced to Car Thing" }
            runOnUiThread {
                if (!isFinishing && !isDestroyed) {
                    flightCallsignLayout.helperText = summary
                }
            }
        }.start()
    }

    private fun saveSportsFavoriteTeam() {
        val clean = sportsFavInput.text?.toString().orEmpty()
            .trim()
            .uppercase(Locale.US)
            .replace(Regex("[^A-Z0-9 ]"), "")
            .take(18)
        sportsFavLayout.error = null
        prefs().edit().putString(InfoFeedsRelay.PREF_SPORTS_FAVORITE_TEAM, clean).apply()
        sportsFavInput.setText(clean)
        refreshCompanionSettingsUi()
        syncToCarThing(
            if (clean.isNotEmpty()) "Favorite team pinned: $clean" else "Showing all games"
        )
    }

    private fun saveCustomRssUrl() {
        val url = rssCustomUrlInput.text?.toString().orEmpty().trim()
        if (url.isNotEmpty() && !url.startsWith("https://")) {
            rssCustomUrlLayout.error = "Custom RSS URL must start with https://"
            return
        }
        rssCustomUrlLayout.error = null
        val editor = prefs().edit()
            .putString(InfoFeedsRelay.PREF_RSS_CUSTOM_URL, url)
            .putBoolean(InfoFeedsRelay.PREF_RSS_LOCAL_MODE, false)
        if (url.isNotEmpty()) {
            editor.putString(InfoFeedsRelay.PREF_RSS_PRESET_ID, "custom")
        } else {
            val cur = prefs().getString(InfoFeedsRelay.PREF_RSS_PRESET_ID, "npr").orEmpty()
            if (cur == "custom" || cur.isBlank()) {
                editor.putString(InfoFeedsRelay.PREF_RSS_PRESET_ID, "npr")
            }
        }
        editor.apply()
        refreshCompanionSettingsUi()
        syncToCarThing(if (url.isNotEmpty()) "Custom RSS feed synced" else "Using built-in RSS feed")
    }

    private fun saveAlphaVantageKey() {
        val raw = keyInput.text?.toString().orEmpty().trim()
        if (!KEY_REGEX.matches(raw)) {
            keyLayout.error = "Invalid key format (letters, numbers, - or _)"
            return
        }
        keyLayout.error = null
        prefs().edit().putString(InfoFeedsRelay.PREF_ALPHA_VANTAGE_KEY, raw).apply()
        BluetoothSppService.clearStocksCache()
        BluetoothSppService.pushCompanionConfig(this)
        keyInput.setText("")
        refreshKeyStatus()
        showToast("Alpha Vantage key saved · Synced to Car Thing")
    }

    private fun clearAlphaVantageKey() {
        keyLayout.error = null
        prefs().edit().remove(InfoFeedsRelay.PREF_ALPHA_VANTAGE_KEY).apply()
        BluetoothSppService.clearStocksCache()
        BluetoothSppService.pushCompanionConfig(this)
        keyInput.setText("")
        refreshKeyStatus()
        showToast("Alpha Vantage key cleared · Synced")
    }

    private fun syncToCarThing(toastMessage: String) {
        BluetoothSppService.pushCompanionConfig(this)
        showToast("$toastMessage · Synced")
    }

    private fun showToast(message: String) {
        runCatching {
            Snackbar.make(rootLayout, message, Snackbar.LENGTH_SHORT)
                .setBackgroundTint(COLOR_SURFACE_CONTAINER_HIGHEST)
                .setTextColor(COLOR_ON_SURFACE)
                .show()
        }.onFailure {
            Toast.makeText(this, message, Toast.LENGTH_SHORT).show()
        }
    }

    private fun refreshCompanionSettingsUi() {
        isUpdatingUi = true
        try {
            val p = prefs()

            // Weather Location
            val manualWeather = p.getBoolean(InfoFeedsRelay.PREF_WEATHER_MANUAL_MODE, false)
            val savedCity = p.getString(InfoFeedsRelay.PREF_WEATHER_CITY_NAME, "").orEmpty().trim()
            val savedRegion = p.getString(InfoFeedsRelay.PREF_WEATHER_CITY_REGION, "").orEmpty().trim()
            if (manualWeather && savedCity.isNotEmpty()) {
                val cityLabel = if (savedRegion.isNotEmpty()) "$savedCity, $savedRegion" else savedCity
                if (weatherCityInput.text.isNullOrBlank()) {
                    weatherCityInput.setText(cityLabel)
                }
                weatherCityLayout.helperText = "Manual city: $cityLabel (synced to Car Thing)"
            } else {
                weatherCityLayout.helperText = "Active: Automatic Phone GPS"
            }

            // Stocks
            stocksEnabledSwitch.isChecked = p.getBoolean(InfoFeedsRelay.PREF_STOCKS_ENABLED, true)
            val savedSymbols = p.getString(InfoFeedsRelay.PREF_STOCKS_SYMBOLS, "AAPL,MSFT,NVDA,SPY").orEmpty()
            if (symbolsInput.text.isNullOrBlank()) {
                symbolsInput.setText(savedSymbols.split(",").joinToString(", "))
            }
            symbolsLayout.helperText = "Active: ${savedSymbols.replace(",", " · ")}"
            val cadence = p.getInt(InfoFeedsRelay.PREF_STOCKS_REFRESH_MIN, 30)
            stocksCadenceIds[cadence]?.let { stocksCadenceGroup.check(it) }
                ?: stocksCadenceIds[30]?.let { stocksCadenceGroup.check(it) }
            stocksMarketHoursSwitch.isChecked = p.getBoolean(InfoFeedsRelay.PREF_STOCKS_MARKET_HOURS, true)

            // Flights
            flightsEnabledSwitch.isChecked = p.getBoolean(InfoFeedsRelay.PREF_FLIGHTS_ENABLED, true)
            val defTab = p.getString(InfoFeedsRelay.PREF_FLIGHTS_DEFAULT_TAB, "nearby")
            flightsTabGroup.check(if (defTab == "track") flightsTrackId else flightsNearbyId)
            val savedCallsign = p.getString(InfoFeedsRelay.PREF_FLIGHTS_CALLSIGN, "DAL402").orEmpty()
            if (flightCallsignInput.text.isNullOrBlank()) {
                flightCallsignInput.setText(savedCallsign)
            }
            flightCallsignLayout.helperText = "Tracked callsign: $savedCallsign"
            val radius = p.getInt(InfoFeedsRelay.PREF_FLIGHTS_RADIUS_NM, 25)
            flightRadiusIds[radius]?.let { flightRadiusGroup.check(it) }
                ?: flightRadiusIds[25]?.let { flightRadiusGroup.check(it) }

            // Sports
            sportsEnabledSwitch.isChecked = p.getBoolean(InfoFeedsRelay.PREF_SPORTS_ENABLED, true)
            val leagueId = p.getString(InfoFeedsRelay.PREF_SPORTS_LEAGUE, "nba").orEmpty()
            val leagueLabel = InfoFeedsRelay.SPORTS_LEAGUE_OPTIONS
                .firstOrNull { it.first == leagueId }?.second ?: "NBA"
            sportsLeaguePickerBtn.text = "Default League: $leagueLabel · Tap to change"
            val favTeam = p.getString(InfoFeedsRelay.PREF_SPORTS_FAVORITE_TEAM, "").orEmpty()
            if (sportsFavInput.text.isNullOrBlank() && favTeam.isNotBlank()) {
                sportsFavInput.setText(favTeam)
            }
            sportsFavLayout.helperText = if (favTeam.isNotBlank()) {
                "Pinned team: $favTeam (shown first)"
            } else {
                "Optional: pin a team abbreviation or name to the top"
            }
            val sportsRefresh = p.getInt(InfoFeedsRelay.PREF_SPORTS_REFRESH_SEC, 60)
            sportsRefreshIds[sportsRefresh]?.let { sportsRefreshGroup.check(it) }
                ?: sportsRefreshIds[60]?.let { sportsRefreshGroup.check(it) }

            // News
            rssEnabledSwitch.isChecked = p.getBoolean(InfoFeedsRelay.PREF_RSS_ENABLED, true)
            rssLocalModeSwitch.isChecked = p.getBoolean(InfoFeedsRelay.PREF_RSS_LOCAL_MODE, false)
            val presetId = p.getString(InfoFeedsRelay.PREF_RSS_PRESET_ID, "npr").orEmpty()
            val customUrl = p.getString(InfoFeedsRelay.PREF_RSS_CUSTOM_URL, "").orEmpty()
            val presetLabel = InfoFeedsRelay.RSS_PRESET_OPTIONS
                .firstOrNull { it.first == presetId }?.second ?: "NPR Top News"
            rssPresetPickerBtn.text = if (customUrl.isNotBlank()) {
                "Feed: Custom HTTPS · Tap for built-in"
            } else {
                "Built-In Feed: $presetLabel · Tap to change"
            }
            if (rssCustomUrlInput.text.isNullOrBlank() && customUrl.isNotBlank()) {
                rssCustomUrlInput.setText(customUrl)
            }
            rssCustomUrlLayout.helperText = if (customUrl.isNotBlank()) {
                "Using custom HTTPS feed"
            } else {
                "Using built-in feed: $presetLabel"
            }
            val autoAdv = p.getInt(InfoFeedsRelay.PREF_RSS_AUTO_ADVANCE_SEC, 15).let {
                if (it == 10 || it == 15 || it == 30) it else 15
            }
            rssAutoAdvanceIds[autoAdv]?.let { rssAutoAdvanceGroup.check(it) }
        } finally {
            isUpdatingUi = false
        }
    }

    private fun refreshKeyStatus() {
        val saved = prefs().getString(InfoFeedsRelay.PREF_ALPHA_VANTAGE_KEY, "").orEmpty().trim()
        keyLayout.helperText = when {
            saved.isNotEmpty() -> {
                val tail = if (saved.length >= 4) saved.takeLast(4) else "****"
                "Saved on phone (••••$tail)"
            }
            BuildConfig.ALPHA_VANTAGE_API_KEY.isNotBlank() ->
                "Using key embedded at build time"
            else ->
                "Free key from alphavantage.co/support/#api-key"
        }
    }

    private fun updateStatusBadge(message: String) {
        val lower = message.lowercase(Locale.US).trim()
        val isConnected = lower.startsWith("connected")
        val isWorking = lower.startsWith("connecting") || lower.startsWith("reconnecting")
        val isStopped = lower == "stopped" || lower.startsWith("disconnected")
        val isAttention = lower.contains("permission") || lower.contains("failed") || lower.contains("error")
        statusBadge.text = when {
            isConnected -> "● Connected"
            isWorking -> "● Connecting"
            isAttention -> "● Setup Needed"
            isStopped -> "● Stopped"
            else -> "● Idle"
        }
        val (bg, stroke, fg) = when {
            isConnected -> Triple(COLOR_TERTIARY_CONTAINER, COLOR_TERTIARY, COLOR_ON_TERTIARY_CONTAINER)
            isWorking -> Triple(COLOR_PRIMARY_CONTAINER, COLOR_PRIMARY, COLOR_ON_PRIMARY_CONTAINER)
            isAttention -> Triple(COLOR_SECONDARY_CONTAINER, COLOR_SECONDARY, COLOR_ON_SECONDARY_CONTAINER)
            else -> Triple(COLOR_SURFACE_CONTAINER_HIGH, COLOR_OUTLINE, COLOR_ON_SURFACE_VARIANT)
        }
        statusBadge.background = makePillBg(bg, stroke, dp(999))
        statusBadge.setTextColor(fg)
    }

    private fun updateMediaPreview(snap: org.json.JSONObject?) {
        if (snap == null) {
            mediaStatusLabel.text = "Now Playing: Waiting for active phone media..."
            mediaStatusLabel.setTextColor(COLOR_ON_SURFACE_VARIANT)
            return
        }
        val title = snap.optString("title", "Unknown")
        val artist = snap.optString("artist", "")
        val app = snap.optString("appLabel", snap.optString("provider", ""))
        val state = if (snap.optBoolean("isPlaying", false)) "Playing" else "Paused"
        val artistPart = if (artist.isNotBlank()) " — $artist" else ""
        mediaStatusLabel.text = "$state · $app · $title$artistPart"
        mediaStatusLabel.setTextColor(COLOR_ON_SURFACE)
    }

    override fun onResume() {
        super.onResume()
        updateStatusBadge(BluetoothSppService.currentStatus)
        refreshPermissionStatus()
        refreshKeyStatus()
        refreshCompanionSettingsUi()
        updateMediaPreview(MediaSessionRelay.instance?.buildSnapshotJson() ?: MediaSessionRelay.lastSnapshot)
        refreshPairedDevices()
    }

    override fun onDestroy() {
        BluetoothSppService.onStatusChanged = null
        BluetoothSppService.onMediaChanged = null
        super.onDestroy()
    }

    private fun prefs() =
        applicationContext.getSharedPreferences(InfoFeedsRelay.PREFS_NAME, Context.MODE_PRIVATE)

    private fun requestRequiredPermissions() {
        val needed = mutableListOf<String>()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            needed.add(Manifest.permission.BLUETOOTH_CONNECT)
            needed.add(Manifest.permission.BLUETOOTH_SCAN)
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            needed.add(Manifest.permission.POST_NOTIFICATIONS)
        }
        needed.add(Manifest.permission.ACCESS_COARSE_LOCATION)
        val missing = needed.filter {
            ContextCompat.checkSelfPermission(this, it) != PackageManager.PERMISSION_GRANTED
        }
        if (missing.isNotEmpty()) {
            permissionLauncher.launch(missing.toTypedArray())
        } else {
            refreshPermissionStatus()
            refreshPairedDevices()
        }
    }

    private fun openAppInfoSettings() {
        runCatching {
            val intent = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
                data = Uri.fromParts("package", packageName, null)
            }
            startActivity(intent)
        }.onFailure {
            showToast("Open Settings → Apps → MediaThang")
        }
    }

    private fun refreshPermissionStatus() {
        val btGranted = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            ContextCompat.checkSelfPermission(this, Manifest.permission.BLUETOOTH_CONNECT) ==
                PackageManager.PERMISSION_GRANTED
        } else {
            true
        }
        val notifAccessGranted = NotificationManagerCompat
            .getEnabledListenerPackages(this)
            .contains(packageName)
        val gpsGranted = ContextCompat.checkSelfPermission(
            this,
            Manifest.permission.ACCESS_COARSE_LOCATION
        ) == PackageManager.PERMISSION_GRANTED

        btPermStatus.text = if (btGranted) "✓  Bluetooth Permissions · Granted" else "○  Bluetooth Permissions · Required"
        btPermStatus.setTextColor(if (btGranted) COLOR_TERTIARY else COLOR_SECONDARY)

        notifPermStatus.text = if (notifAccessGranted) "✓  Media Notification Access · Enabled" else "○  Media Notification Access · Required"
        notifPermStatus.setTextColor(if (notifAccessGranted) COLOR_TERTIARY else COLOR_SECONDARY)

        gpsPermStatus.text = if (gpsGranted) "✓  Phone GPS Relay · Enabled" else "○  Phone GPS Relay · Optional"
        gpsPermStatus.setTextColor(if (gpsGranted) COLOR_PRIMARY else COLOR_ON_SURFACE_VARIANT)

        isUpdatingUi = true
        try {
            val p = prefs()
            val autoOn = p.getBoolean(MediaSessionRelay.PREF_AUTO_CONNECT, true)
            val savedName = p.getString(MediaSessionRelay.PREF_LAST_DEVICE_NAME, "").orEmpty()
            autoConnectSwitch.isChecked = autoOn
            autoConnectSubtitle.text = if (savedName.isNotBlank()) {
                "Last connected: $savedName"
            } else {
                "Reconnect automatically when Bluetooth links"
            }
        } finally {
            isUpdatingUi = false
        }
    }

    @SuppressLint("MissingPermission")
    private fun refreshPairedDevices() {
        devicesContainer.removeAllViews()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S &&
            ContextCompat.checkSelfPermission(this, Manifest.permission.BLUETOOTH_CONNECT)
            != PackageManager.PERMISSION_GRANTED
        ) {
            devicesContainer.addView(TextView(this).apply {
                text = "Grant Bluetooth permission below to list paired Car Thing devices."
                textSize = 13f
                setTextColor(COLOR_ON_SURFACE_VARIANT)
                setPadding(0, dp(4), 0, dp(8))
            })
            return
        }

        val btManager = getSystemService(Context.BLUETOOTH_SERVICE) as? BluetoothManager
        val bonded: List<BluetoothDevice> = btManager?.adapter?.bondedDevices
            ?.sortedByDescending {
                val n = it.name.orEmpty().lowercase(Locale.US)
                n.contains("car thing") || n.contains("nocturne") || n.contains("mediathang")
            }
            .orEmpty()

        if (bonded.isEmpty()) {
            devicesContainer.addView(TextView(this).apply {
                text = "No paired Bluetooth devices found. Pair your Car Thing in Android Bluetooth settings first."
                textSize = 13f
                setTextColor(COLOR_ON_SURFACE_VARIANT)
                setPadding(0, dp(4), 0, dp(8))
            })
            return
        }

        for (device in bonded) {
            val name = device.name ?: "Unknown Device"
            val isCarThing = name.lowercase(Locale.US).let {
                it.contains("car thing") || it.contains("nocturne") || it.contains("mediathang")
            }
            val action: () -> Unit = {
                selectedAddress = device.address
                val intent = Intent(this, BluetoothSppService::class.java).apply {
                    action = BluetoothSppService.ACTION_START
                    putExtra(BluetoothSppService.EXTRA_DEVICE_ADDRESS, selectedAddress)
                }
                runCatching {
                    ContextCompat.startForegroundService(this, intent)
                    showToast("Connecting to $name...")
                }.onFailure {
                    showToast("Grant Bluetooth permission first, then tap $name again")
                }
            }
            val btn = if (isCarThing) {
                makeFilledButton("Connect · $name (${device.address})", action)
            } else {
                makeOutlinedButton("Connect · $name (${device.address})", fullWidth = true, onClick = action)
            }
            devicesContainer.addView(btn)
        }
    }

    // -------------------------------------------------------------------------
    // Material Design 3 Component Builders
    // -------------------------------------------------------------------------

    private fun dp(value: Int): Int = (value * resources.displayMetrics.density).toInt()

    private fun makePillBg(fillColor: Int, strokeColor: Int, radiusPx: Int): GradientDrawable {
        return GradientDrawable().apply {
            shape = GradientDrawable.RECTANGLE
            cornerRadius = radiusPx.toFloat()
            setColor(fillColor)
            setStroke(dp(1), strokeColor)
        }
    }

    private fun makeM3Card(title: String, subtitle: String): Pair<MaterialCardView, LinearLayout> {
        val card = MaterialCardView(this).apply {
            radius = dp(20).toFloat()
            setCardBackgroundColor(COLOR_SURFACE_CONTAINER)
            strokeColor = COLOR_OUTLINE_VARIANT
            strokeWidth = dp(1)
            cardElevation = 0f
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { bottomMargin = dp(16) }
        }
        val inner = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(18), dp(16), dp(18), dp(16))
        }
        inner.addView(TextView(this).apply {
            text = title
            textSize = 17f
            typeface = Typeface.create("sans-serif-medium", Typeface.BOLD)
            setTextColor(COLOR_ON_SURFACE)
        })
        inner.addView(TextView(this).apply {
            text = subtitle
            textSize = 12f
            setTextColor(COLOR_ON_SURFACE_VARIANT)
            setPadding(0, dp(2), 0, dp(14))
        })
        card.addView(inner)
        return card to inner
    }

    private fun makeM3ToggleCard(
        title: String,
        subtitle: String,
        onToggle: (Boolean) -> Unit
    ): Triple<MaterialCardView, LinearLayout, MaterialSwitch> {
        val card = MaterialCardView(this).apply {
            radius = dp(20).toFloat()
            setCardBackgroundColor(COLOR_SURFACE_CONTAINER)
            strokeColor = COLOR_OUTLINE_VARIANT
            strokeWidth = dp(1)
            cardElevation = 0f
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { bottomMargin = dp(16) }
        }
        val inner = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(18), dp(16), dp(18), dp(16))
        }

        val headerRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { bottomMargin = dp(12) }
        }
        val titleCol = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
        }
        titleCol.addView(TextView(this).apply {
            text = title
            textSize = 17f
            typeface = Typeface.create("sans-serif-medium", Typeface.BOLD)
            setTextColor(COLOR_ON_SURFACE)
        })
        titleCol.addView(TextView(this).apply {
            text = subtitle
            textSize = 12f
            setTextColor(COLOR_ON_SURFACE_VARIANT)
            setPadding(0, dp(2), 0, 0)
        })
        val sw = MaterialSwitch(this).apply {
            setOnCheckedChangeListener { _, checked ->
                if (!isUpdatingUi) onToggle(checked)
            }
        }
        headerRow.addView(titleCol)
        headerRow.addView(sw)
        inner.addView(headerRow)

        card.addView(inner)
        return Triple(card, inner, sw)
    }

    private fun makeSwitchRow(
        title: String,
        subtitle: String,
        onChecked: (Boolean) -> Unit
    ): Triple<LinearLayout, MaterialSwitch, TextView> {
        val row = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(0, dp(8), 0, dp(10))
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )
        }
        val textCol = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f).apply {
                marginEnd = dp(12)
            }
        }
        textCol.addView(TextView(this).apply {
            text = title
            textSize = 14f
            typeface = Typeface.create("sans-serif-medium", Typeface.NORMAL)
            setTextColor(COLOR_ON_SURFACE)
        })
        val subTv = TextView(this).apply {
            text = subtitle
            textSize = 12f
            setTextColor(COLOR_ON_SURFACE_VARIANT)
            setPadding(0, dp(2), 0, 0)
        }
        textCol.addView(subTv)
        val sw = MaterialSwitch(this).apply {
            setOnCheckedChangeListener { _, checked ->
                if (!isUpdatingUi) onChecked(checked)
            }
        }
        row.addView(textCol)
        row.addView(sw)
        return Triple(row, sw, subTv)
    }

    private fun makeStatusRow(label: String): TextView {
        return TextView(this).apply {
            text = label
            textSize = 13f
            typeface = Typeface.create("sans-serif-medium", Typeface.NORMAL)
            setPadding(0, dp(4), 0, dp(6))
        }
    }

    private fun makeFieldLabel(label: String): TextView {
        return TextView(this).apply {
            text = label
            textSize = 12f
            typeface = Typeface.create("sans-serif-medium", Typeface.BOLD)
            setTextColor(COLOR_ON_SURFACE_VARIANT)
            setPadding(0, dp(6), 0, dp(6))
        }
    }

    private fun makeHairlineDivider(): View {
        return View(this).apply {
            setBackgroundColor(COLOR_OUTLINE_VARIANT)
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                dp(1)
            ).apply {
                topMargin = dp(8)
                bottomMargin = dp(10)
            }
        }
    }

    private fun makeTextField(
        hint: String,
        inputType: Int,
        endIcon: Int = TextInputLayout.END_ICON_NONE
    ): Pair<TextInputLayout, TextInputEditText> {
        val til = TextInputLayout(this).apply {
            boxBackgroundMode = TextInputLayout.BOX_BACKGROUND_OUTLINE
            val r = dp(14).toFloat()
            setBoxCornerRadii(r, r, r, r)
            boxStrokeColor = COLOR_PRIMARY
            setHint(hint)
            setHelperTextColor(ColorStateList.valueOf(COLOR_ON_SURFACE_VARIANT))
            isHelperTextEnabled = true
            isErrorEnabled = false
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { bottomMargin = dp(10) }
        }
        val edit = TextInputEditText(til.context).apply {
            this.inputType = inputType
            setTextColor(COLOR_ON_SURFACE)
            textSize = 14f
            maxLines = 1
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )
        }
        til.addView(edit)
        til.endIconMode = endIcon
        return til to edit
    }

    private fun makeSegmentedGroup(
        options: List<Pair<Int, String>>,
        bottomMarginDp: Int = 10,
        onSelected: (Int) -> Unit
    ): MaterialButtonToggleGroup {
        val checkedStates = arrayOf(
            intArrayOf(android.R.attr.state_checked),
            intArrayOf()
        )
        val bgTint = ColorStateList(
            checkedStates,
            intArrayOf(COLOR_PRIMARY_CONTAINER, COLOR_SURFACE_CONTAINER_HIGH)
        )
        val txtTint = ColorStateList(
            checkedStates,
            intArrayOf(COLOR_ON_PRIMARY_CONTAINER, COLOR_ON_SURFACE_VARIANT)
        )

        val group = MaterialButtonToggleGroup(this).apply {
            isSingleSelection = true
            isSelectionRequired = true
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { bottomMargin = dp(bottomMarginDp) }
        }

        for ((id, label) in options) {
            val btn = MaterialButton(this).apply {
                this.id = id
                text = label
                isAllCaps = false
                isCheckable = true
                textSize = 12.5f
                insetTop = 0
                insetBottom = 0
                minHeight = dp(42)
                cornerRadius = dp(14)
                backgroundTintList = bgTint
                setTextColor(txtTint)
                strokeColor = ColorStateList.valueOf(COLOR_OUTLINE)
                strokeWidth = dp(1)
                setPadding(dp(6), dp(8), dp(6), dp(8))
                layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
            }
            group.addView(btn)
        }

        group.addOnButtonCheckedListener { _, checkedId, isChecked ->
            if (isChecked && !isUpdatingUi) {
                onSelected(checkedId)
            }
        }
        return group
    }

    private fun makeFilledButton(label: String, onClick: () -> Unit): MaterialButton {
        return MaterialButton(this).apply {
            text = label
            isAllCaps = false
            textSize = 13.5f
            typeface = Typeface.create("sans-serif-medium", Typeface.BOLD)
            cornerRadius = dp(14)
            insetTop = 0
            insetBottom = 0
            minHeight = dp(46)
            backgroundTintList = ColorStateList.valueOf(COLOR_PRIMARY)
            setTextColor(COLOR_ON_PRIMARY)
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { bottomMargin = dp(10) }
            setOnClickListener { onClick() }
        }
    }

    private fun makeTonalButton(
        label: String,
        bgColor: Int,
        textColor: Int,
        weight: Float? = null,
        endMarginDp: Int = 0,
        onClick: () -> Unit
    ): MaterialButton {
        return MaterialButton(this).apply {
            text = label
            isAllCaps = false
            textSize = 13f
            typeface = Typeface.create("sans-serif-medium", Typeface.BOLD)
            cornerRadius = dp(14)
            insetTop = 0
            insetBottom = 0
            minHeight = dp(44)
            backgroundTintList = ColorStateList.valueOf(bgColor)
            setTextColor(textColor)
            layoutParams = if (weight != null) {
                LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, weight).apply {
                    marginEnd = dp(endMarginDp)
                }
            } else {
                LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.MATCH_PARENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT
                ).apply { bottomMargin = dp(10) }
            }
            setOnClickListener { onClick() }
        }
    }

    private fun makeOutlinedButton(
        label: String,
        fullWidth: Boolean = false,
        weight: Float? = null,
        endMarginDp: Int = 0,
        onClick: () -> Unit
    ): MaterialButton {
        return MaterialButton(this).apply {
            text = label
            isAllCaps = false
            textSize = 13f
            typeface = Typeface.create("sans-serif-medium", Typeface.NORMAL)
            cornerRadius = dp(14)
            insetTop = 0
            insetBottom = 0
            minHeight = dp(44)
            backgroundTintList = ColorStateList.valueOf(COLOR_SURFACE_CONTAINER_LOW)
            strokeColor = ColorStateList.valueOf(COLOR_OUTLINE)
            strokeWidth = dp(1)
            setTextColor(COLOR_ON_SURFACE)
            layoutParams = when {
                weight != null -> LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, weight).apply {
                    marginEnd = dp(endMarginDp)
                }
                fullWidth -> LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.MATCH_PARENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT
                ).apply { bottomMargin = dp(10) }
                else -> LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.WRAP_CONTENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT
                )
            }
            setOnClickListener { onClick() }
        }
    }

    private fun makeHorizontalRow(): LinearLayout {
        return LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { bottomMargin = dp(10) }
        }
    }

    companion object {
        private val KEY_REGEX = Regex("^[A-Za-z0-9_\\-]{4,64}$")

        // Material Design 3 Dark Surface & Accent Tokens (matching themes.xml)
        private val COLOR_SURFACE = Color.parseColor("#0E1218")
        private val COLOR_SURFACE_CONTAINER_LOW = Color.parseColor("#131922")
        private val COLOR_SURFACE_CONTAINER = Color.parseColor("#171F2A")
        private val COLOR_SURFACE_CONTAINER_HIGH = Color.parseColor("#1E2734")
        private val COLOR_SURFACE_CONTAINER_HIGHEST = Color.parseColor("#263140")

        private val COLOR_ON_SURFACE = Color.parseColor("#E6EDF6")
        private val COLOR_ON_SURFACE_VARIANT = Color.parseColor("#96A6BA")
        private val COLOR_OUTLINE = Color.parseColor("#445468")
        private val COLOR_OUTLINE_VARIANT = Color.parseColor("#273342")

        private val COLOR_PRIMARY = Color.parseColor("#45D9F8")
        private val COLOR_ON_PRIMARY = Color.parseColor("#003542")
        private val COLOR_PRIMARY_CONTAINER = Color.parseColor("#004E5F")
        private val COLOR_ON_PRIMARY_CONTAINER = Color.parseColor("#B8F0FF")

        private val COLOR_SECONDARY = Color.parseColor("#D28BFF")
        private val COLOR_SECONDARY_CONTAINER = Color.parseColor("#571E7E")
        private val COLOR_ON_SECONDARY_CONTAINER = Color.parseColor("#F3DAFF")

        private val COLOR_TERTIARY = Color.parseColor("#36F29A")
        private val COLOR_TERTIARY_CONTAINER = Color.parseColor("#005232")
        private val COLOR_ON_TERTIARY_CONTAINER = Color.parseColor("#B6FCD2")
    }
}
