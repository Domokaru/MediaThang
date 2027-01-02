plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

val alphaVantageKey: String = (System.getenv("ALPHA_VANTAGE_API_KEY") ?: "")
    .replace("\\", "")
    .replace("\"", "")
    .trim()

val ciVersionCode: Int = (System.getenv("MEDIATHANG_VERSION_CODE") ?: "1")
    .trim()
    .toIntOrNull()
    ?.coerceAtLeast(1) ?: 1

val ciVersionName: String = (System.getenv("MEDIATHANG_VERSION_NAME") ?: "1.0.$ciVersionCode")
    .trim()
    .ifBlank { "1.0.$ciVersionCode" }

val keystorePath: String = (System.getenv("MEDIATHANG_KEYSTORE_PATH") ?: "").trim()
val keystorePassword: String = System.getenv("MEDIATHANG_KEYSTORE_PASSWORD") ?: ""
val keyAliasEnv: String = (System.getenv("MEDIATHANG_KEY_ALIAS") ?: "mediathang").trim()
val keyPasswordEnv: String = System.getenv("MEDIATHANG_KEY_PASSWORD") ?: keystorePassword
val hasReleaseKeystore: Boolean = keystorePath.isNotEmpty() && file(keystorePath).exists()

android {
    namespace = "app.mediathang.companion"
    compileSdk = 34

    defaultConfig {
        applicationId = "app.mediathang.companion"
        minSdk = 29
        targetSdk = 34
        versionCode = ciVersionCode
        versionName = ciVersionName

        buildConfigField("String", "ALPHA_VANTAGE_API_KEY", "\"$alphaVantageKey\"")
    }

    signingConfigs {
        if (hasReleaseKeystore) {
            create("release") {
                storeFile = file(keystorePath)
                storePassword = keystorePassword
                keyAlias = keyAliasEnv
                keyPassword = keyPasswordEnv
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            if (hasReleaseKeystore) {
                signingConfig = signingConfigs.getByName("release")
            }
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }

    buildFeatures {
        buildConfig = true
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("com.google.android.material:material:1.12.0")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.8.1")
}
