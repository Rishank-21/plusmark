plugins {
  alias(libs.plugins.android.application)
  alias(libs.plugins.compose.compiler)
  alias(libs.plugins.google.services)
}

fun parseDotEnvText(raw: String): Map<String, String> =
  raw.lineSequence()
    .map { it.trim() }
    .filter { it.isNotEmpty() && !it.startsWith("#") && it.contains("=") }
    .associate { line ->
      val idx = line.indexOf('=')
      val key = line.substring(0, idx).trim()
      val value = line.substring(idx + 1).trim().trim('"', '\'')
      key to value
    }

val localPropsText = providers.fileContents(layout.projectDirectory.file("../local.properties")).asText.orElse("")
val rootEnvText = providers.fileContents(layout.projectDirectory.file("../../../.env.local")).asText.orElse("")

val mergedEnv = parseDotEnvText(rootEnvText.get()) + parseDotEnvText(localPropsText.get())

val supabaseUrl = mergedEnv["PLUSMARK_SUPABASE_URL"]
  ?: mergedEnv["NEXT_PUBLIC_SUPABASE_URL"]
  ?: "https://tlosrpkmkomdxfbjivvu.supabase.co"
val supabaseAnonKey = mergedEnv["PLUSMARK_SUPABASE_ANON_KEY"]
  ?: mergedEnv["NEXT_PUBLIC_SUPABASE_ANON_KEY"]
  ?: ""
require(supabaseAnonKey.isNotBlank()) {
  "Missing NEXT_PUBLIC_SUPABASE_ANON_KEY in repo root .env.local (or PLUSMARK_SUPABASE_ANON_KEY in apps/admin-android/local.properties)."
}
val adminBaseUrl = mergedEnv["PLUSMARK_ADMIN_URL"]
  ?: mergedEnv["NEXT_PUBLIC_ADMIN_APP_URL"]
  ?: "https://plusmark-admin.palhariom698.workers.dev"

fun String.asBuildConfigString(): String =
  "\"" + replace("\\", "\\\\").replace("\"", "\\\"") + "\""

android {
  namespace = "com.plusmark.admin"
  compileSdk = 36

  defaultConfig {
    applicationId = "com.plusmark.admin"
    minSdk = 26
    targetSdk = 36
    versionCode = 1
    versionName = "1.0.0"

    buildConfigField("String", "SUPABASE_URL", supabaseUrl.trimEnd('/').asBuildConfigString())
    buildConfigField("String", "SUPABASE_ANON_KEY", supabaseAnonKey.asBuildConfigString())
    buildConfigField("String", "ADMIN_BASE_URL", adminBaseUrl.trimEnd('/').asBuildConfigString())
  }

  buildTypes {
    release {
      isMinifyEnabled = false
      proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
    }
  }

  compileOptions {
    sourceCompatibility = JavaVersion.VERSION_17
    targetCompatibility = JavaVersion.VERSION_17
  }

  buildFeatures {
    compose = true
    aidl = false
    buildConfig = true
    shaders = false
  }

  packaging {
    resources {
      excludes += "/META-INF/{AL2.0,LGPL2.1}"
    }
  }
}

kotlin {
  jvmToolchain(17)
}

dependencies {
  val composeBom = platform(libs.androidx.compose.bom)
  implementation(composeBom)
  androidTestImplementation(composeBom)

  implementation(libs.androidx.core.ktx)
  implementation(libs.androidx.lifecycle.runtime.ktx)
  implementation(libs.androidx.lifecycle.runtime.compose)
  implementation(libs.androidx.lifecycle.viewmodel.compose)
  implementation(libs.androidx.activity.compose)
  implementation(libs.androidx.work.runtime.ktx)
  implementation(libs.androidx.swiperefreshlayout)

  implementation(platform(libs.firebase.bom))
  implementation(libs.firebase.messaging)

  implementation(libs.androidx.compose.ui)
  implementation(libs.androidx.compose.ui.tooling.preview)
  implementation(libs.androidx.compose.material3)

  debugImplementation(libs.androidx.compose.ui.tooling)
  debugImplementation(libs.androidx.compose.ui.test.manifest)

  testImplementation(libs.junit)
  testImplementation(libs.kotlinx.coroutines.test)

  androidTestImplementation(libs.androidx.compose.ui.test.junit4)
  androidTestImplementation(libs.androidx.test.core)
  androidTestImplementation(libs.androidx.test.ext.junit)
  androidTestImplementation(libs.androidx.test.runner)
  androidTestImplementation(libs.androidx.test.espresso.core)
}
