package app.mediathang.companion

import android.Manifest
import android.annotation.SuppressLint
import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.text.InputType
import android.view.Gravity
import android.widget.Button
import android.widget.EditText
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat

/**
 * MediaThang Android 14 App.
 * Styled in the signature MediaThang icon palette (obsidian gunmetal, neon mint, ice cyan,
 * and electric violet). Handles Android 14 Bluetooth & Notification Listener permissions,
 * secure local Alpha Vantage API key entry, paired Car Thing selection, and SPP bridge controls.
 */
class MainActivity : AppCompatActivity() {

    private lateinit var statusLabel: TextView
    private lateinit var keyStatusLabel: TextView
    private lateinit var keyInput: EditText
    private lateinit var devicesContainer: LinearLayout
    private var keyVisible = false
    private var selectedAddress: String = ""

    private val permissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) {
        refreshPairedDevices()
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val root = ScrollView(this).apply {
            background = GradientDrawable(
                GradientDrawable.Orientation.TL_BR,
                intArrayOf(COLOR_BG_TOP, COLOR_BG_MAIN, COLOR_BG_BOTTOM)
            )
        }
        val content = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(48, 64, 48, 72)
        }

        // Brand Header with MediaThang Icon
        val headerRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            val lp = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )
            lp.setMargins(0, 0, 0, 24)
            layoutParams = lp
        }

        val iconSizePx = dp(60)
        val appIcon = ImageView(this).apply {
            setImageResource(R.drawable.ic_mediathang_launcher)
            scaleType = ImageView.ScaleType.FIT_CENTER
            val lp = LinearLayout.LayoutParams(iconSizePx, iconSizePx)
            lp.setMargins(0, 0, dp(14), 0)
            layoutParams = lp
        }

        val headerTextCol = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
        }
        val title = TextView(this).apply {
            text = "MediaThang"
            textSize = 26f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.WHITE)
        }
        val subtitle = TextView(this).apply {
            text = "Car Thing Bluetooth SPP Bridge · 8 Media Apps & Live Feeds"
            textSize = 13f
            setTextColor(COLOR_TEXT_MUTED)
        }
        headerTextCol.addView(title)
        headerTextCol.addView(subtitle)
        headerRow.addView(appIcon)
        headerRow.addView(headerTextCol)

        // Live Connection Status Card
        val statusCard = makeCard(borderColor = COLOR_CYAN_DIM)
        statusLabel = TextView(this).apply {
            text = "Bridge Status: ${BluetoothSppService.currentStatus}"
            textSize = 14f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(COLOR_CYAN)
        }
        statusCard.addView(statusLabel)

        // Setup Actions Card
        val setupCard = makeCard(borderColor = COLOR_BORDER)
        setupCard.addView(makeSectionTitle("Quick Setup", COLOR_MINT))
        setupCard.addView(makeButton("1. Grant Bluetooth & Notification Permissions", COLOR_CYAN_DIM) {
            requestRequiredPermissions()
        })
        setupCard.addView(makeButton("2. Enable Media Notification Access", COLOR_VIOLET_DIM) {
            startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))
        })
        setupCard.addView(makeButton("Stop Car Thing Bridge", COLOR_BORDER) {
            startService(Intent(this, BluetoothSppService::class.java).apply {
                action = BluetoothSppService.ACTION_STOP
            })
        })

        // Alpha Vantage API Key Card (Private Android SharedPreferences)
        val stockCard = makeCard(borderColor = COLOR_VIOLET_DIM)
        stockCard.addView(makeSectionTitle("Alpha Vantage Stock API Key", COLOR_VIOLET))
        stockCard.addView(TextView(this).apply {
            text = "Free key from alphavantage.co/support/#api-key. Saved privately on this phone so live stocks stream to your Car Thing."
            textSize = 12f
            setTextColor(COLOR_TEXT_MUTED)
            setPadding(0, 0, 0, dp(10))
        })

        keyStatusLabel = TextView(this).apply {
            textSize = 13f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(COLOR_MINT)
            setPadding(0, 0, 0, dp(10))
        }
        stockCard.addView(keyStatusLabel)

        keyInput = EditText(this).apply {
            hint = "Paste Alpha Vantage API Key"
            setHintTextColor(Color.parseColor("#64748B"))
            setTextColor(Color.WHITE)
            background = makeRoundedRect(COLOR_INPUT_BG, COLOR_BORDER, dp(10))
            setPadding(dp(14), dp(12), dp(14), dp(12))
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD
            val lp = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )
            lp.setMargins(0, 0, 0, dp(12))
            layoutParams = lp
        }
        stockCard.addView(keyInput)

        val keyButtonsRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )
        }
        val btnSaveKey = makeInlineButton("Save Key", COLOR_MINT_BG, COLOR_MINT_TEXT, COLOR_MINT) {
            saveAlphaVantageKey()
        }
        val btnToggleVis = makeInlineButton("Show", COLOR_BTN_BG, Color.WHITE, COLOR_CYAN_DIM) {
            keyVisible = !keyVisible
            keyInput.inputType = if (keyVisible) {
                InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD
            } else {
                InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD
            }
            keyInput.setSelection(keyInput.text?.length ?: 0)
        }
        val btnClearKey = makeInlineButton("Clear", COLOR_BTN_BG, COLOR_TEXT_MUTED, COLOR_BORDER) {
            clearAlphaVantageKey()
        }
        keyButtonsRow.addView(btnSaveKey)
        keyButtonsRow.addView(btnToggleVis)
        keyButtonsRow.addView(btnClearKey)
        stockCard.addView(keyButtonsRow)

        // Paired Car Thing Devices Card
        val devicesCard = makeCard(borderColor = COLOR_MINT_DIM)
        devicesCard.addView(makeSectionTitle("3. Connect to Paired Car Thing", COLOR_CYAN))
        devicesContainer = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
        }
        devicesCard.addView(devicesContainer)

        content.addView(headerRow)
        content.addView(statusCard)
        content.addView(setupCard)
        content.addView(stockCard)
        content.addView(devicesCard)
        root.addView(content)
        setContentView(root)

        BluetoothSppService.onStatusChanged = { msg ->
            runOnUiThread { statusLabel.text = "Bridge Status: $msg" }
        }

        refreshKeyStatus()
        requestRequiredPermissions()
    }

    override fun onResume() {
        super.onResume()
        statusLabel.text = "Bridge Status: ${BluetoothSppService.currentStatus}"
        refreshKeyStatus()
        refreshPairedDevices()
    }

    override fun onDestroy() {
        BluetoothSppService.onStatusChanged = null
        super.onDestroy()
    }

    private fun saveAlphaVantageKey() {
        val raw = keyInput.text?.toString().orEmpty().trim()
        if (!KEY_REGEX.matches(raw)) {
            keyStatusLabel.setTextColor(COLOR_VIOLET)
            keyStatusLabel.text = "Invalid key format (use letters, numbers, - or _)"
            return
        }
        val prefs = applicationContext.getSharedPreferences(InfoFeedsRelay.PREFS_NAME, Context.MODE_PRIVATE)
        prefs.edit().putString(InfoFeedsRelay.PREF_ALPHA_VANTAGE_KEY, raw).apply()
        BluetoothSppService.clearStocksCache()
        keyInput.setText("")
        refreshKeyStatus()
    }

    private fun clearAlphaVantageKey() {
        val prefs = applicationContext.getSharedPreferences(InfoFeedsRelay.PREFS_NAME, Context.MODE_PRIVATE)
        prefs.edit().remove(InfoFeedsRelay.PREF_ALPHA_VANTAGE_KEY).apply()
        BluetoothSppService.clearStocksCache()
        keyInput.setText("")
        refreshKeyStatus()
    }

    private fun refreshKeyStatus() {
        val prefs = applicationContext.getSharedPreferences(InfoFeedsRelay.PREFS_NAME, Context.MODE_PRIVATE)
        val saved = prefs.getString(InfoFeedsRelay.PREF_ALPHA_VANTAGE_KEY, "").orEmpty().trim()
        when {
            saved.isNotEmpty() -> {
                val tail = if (saved.length >= 4) saved.takeLast(4) else "****"
                keyStatusLabel.setTextColor(COLOR_MINT)
                keyStatusLabel.text = "Key Status: Saved on phone (••••$tail)"
            }
            BuildConfig.ALPHA_VANTAGE_API_KEY.isNotBlank() -> {
                keyStatusLabel.setTextColor(COLOR_CYAN)
                keyStatusLabel.text = "Key Status: Using key from GitHub Actions build"
            }
            else -> {
                keyStatusLabel.setTextColor(COLOR_TEXT_MUTED)
                keyStatusLabel.text = "Key Status: Not set (Stocks will run in preview mode)"
            }
        }
    }

    private fun requestRequiredPermissions() {
        val needed = mutableListOf<String>()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            needed.add(Manifest.permission.BLUETOOTH_CONNECT)
            needed.add(Manifest.permission.BLUETOOTH_SCAN)
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            needed.add(Manifest.permission.POST_NOTIFICATIONS)
        }
        val missing = needed.filter {
            ContextCompat.checkSelfPermission(this, it) != PackageManager.PERMISSION_GRANTED
        }
        if (missing.isNotEmpty()) {
            permissionLauncher.launch(missing.toTypedArray())
        } else {
            refreshPairedDevices()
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
                text = "Grant Bluetooth permission above to list paired devices."
                setTextColor(COLOR_TEXT_MUTED)
            })
            return
        }

        val btManager = getSystemService(Context.BLUETOOTH_SERVICE) as? BluetoothManager
        val bonded: List<BluetoothDevice> = btManager?.adapter?.bondedDevices
            ?.sortedByDescending {
                val n = it.name.orEmpty().lowercase()
                n.contains("car thing") || n.contains("nocturne") || n.contains("mediathang")
            }
            .orEmpty()

        if (bonded.isEmpty()) {
            devicesContainer.addView(TextView(this).apply {
                text = "No paired Bluetooth devices found. Pair your Car Thing in Android Settings first."
                setTextColor(COLOR_TEXT_MUTED)
            })
            return
        }

        for (device in bonded) {
            val name = device.name ?: "Unknown Device"
            val isCarThing = name.lowercase().let {
                it.contains("car thing") || it.contains("nocturne") || it.contains("mediathang")
            }
            val btn = makeButton(
                "Connect: $name (${device.address})",
                if (isCarThing) COLOR_MINT else COLOR_BORDER
            ) {
                selectedAddress = device.address
                val intent = Intent(this, BluetoothSppService::class.java).apply {
                    action = BluetoothSppService.ACTION_START
                    putExtra(BluetoothSppService.EXTRA_DEVICE_ADDRESS, selectedAddress)
                }
                ContextCompat.startForegroundService(this, intent)
            }
            devicesContainer.addView(btn)
        }
    }

    private fun dp(value: Int): Int = (value * resources.displayMetrics.density).toInt()

    private fun makeRoundedRect(fillColor: Int, strokeColor: Int, radiusPx: Int): GradientDrawable {
        return GradientDrawable().apply {
            shape = GradientDrawable.RECTANGLE
            cornerRadius = radiusPx.toFloat()
            setColor(fillColor)
            setStroke(dp(1), strokeColor)
        }
    }

    private fun makeCard(borderColor: Int): LinearLayout {
        return LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            background = makeRoundedRect(COLOR_CARD_BG, borderColor, dp(16))
            setPadding(dp(16), dp(16), dp(16), dp(16))
            val lp = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )
            lp.setMargins(0, 0, 0, dp(16))
            layoutParams = lp
        }
    }

    private fun makeSectionTitle(label: String, accentColor: Int): TextView {
        return TextView(this).apply {
            text = label
            textSize = 15f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(accentColor)
            setPadding(0, 0, 0, dp(10))
        }
    }

    private fun makeButton(label: String, borderColor: Int, onClick: () -> Unit): Button {
        return Button(this).apply {
            text = label
            isAllCaps = false
            gravity = Gravity.START or Gravity.CENTER_VERTICAL
            setTextColor(Color.WHITE)
            background = makeRoundedRect(COLOR_BTN_BG, borderColor, dp(12))
            setPadding(dp(14), dp(12), dp(14), dp(12))
            val lp = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )
            lp.setMargins(0, 0, 0, dp(10))
            layoutParams = lp
            setOnClickListener { onClick() }
        }
    }

    private fun makeInlineButton(
        label: String,
        bgColor: Int,
        textColor: Int,
        borderColor: Int,
        onClick: () -> Unit
    ): Button {
        return Button(this).apply {
            text = label
            isAllCaps = false
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(textColor)
            background = makeRoundedRect(bgColor, borderColor, dp(10))
            setPadding(dp(10), dp(10), dp(10), dp(10))
            val lp = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
            lp.setMargins(0, 0, dp(8), 0)
            layoutParams = lp
            setOnClickListener { onClick() }
        }
    }

    companion object {
        private val KEY_REGEX = Regex("^[A-Za-z0-9_\\-]{4,64}$")

        // Palette synced to MediaThang Signature theme (obsidian gunmetal + neon purple & ice cyan)
        private val COLOR_BG_TOP = Color.parseColor("#132028")
        private val COLOR_BG_MAIN = Color.parseColor("#10141D")
        private val COLOR_BG_BOTTOM = Color.parseColor("#1B122A")
        private val COLOR_CARD_BG = Color.parseColor("#182028")
        private val COLOR_INPUT_BG = Color.parseColor("#0F141A")
        private val COLOR_BTN_BG = Color.parseColor("#202B36")
        private val COLOR_BORDER = Color.parseColor("#2B3847")
        private val COLOR_TEXT_MUTED = Color.parseColor("#94A3B8")

        private val COLOR_MINT = Color.parseColor("#C054FF")
        private val COLOR_MINT_DIM = Color.parseColor("#6B2A9E")
        private val COLOR_MINT_BG = Color.parseColor("#2B1740")
        private val COLOR_MINT_TEXT = Color.parseColor("#F5E8FF")

        private val COLOR_CYAN = Color.parseColor("#2CE3F5")
        private val COLOR_CYAN_DIM = Color.parseColor("#1D5C70")

        private val COLOR_VIOLET = Color.parseColor("#C054FF")
        private val COLOR_VIOLET_DIM = Color.parseColor("#6B2A9E")
    }
}
