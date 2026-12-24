package com.plusmark.admin.ui

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.widget.Toast
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.plusmark.admin.data.AdminSessionTokens
import com.plusmark.admin.data.ApiResponse
import com.plusmark.admin.data.SupabaseAdminApi
import com.plusmark.admin.data.TotpEnrollment
import com.plusmark.admin.ui.theme.PlusmarkCard
import com.plusmark.admin.ui.theme.PlusmarkInk
import com.plusmark.admin.ui.theme.PlusmarkMuted
import com.plusmark.admin.ui.theme.PlusmarkNavy
import com.plusmark.admin.ui.theme.PlusmarkOrange
import com.plusmark.admin.ui.theme.PlusmarkRose
import com.plusmark.admin.ui.theme.PlusmarkSurface
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

private enum class AuthStep { PASSWORD, TOTP_VERIFY, TOTP_ENROLL }

@Composable
fun AuthScreen(
  onAuthenticated: (AdminSessionTokens, String) -> Unit
) {
  val context = LocalContext.current
  val scope = rememberCoroutineScope()
  val api = remember { SupabaseAdminApi() }

  var step by remember { mutableStateOf(AuthStep.PASSWORD) }
  var email by remember { mutableStateOf("") }
  var password by remember { mutableStateOf("") }
  var code by remember { mutableStateOf("") }
  var pendingSession by remember { mutableStateOf<AdminSessionTokens?>(null) }
  var factorId by remember { mutableStateOf("") }
  var enrollment by remember { mutableStateOf<TotpEnrollment?>(null) }
  var error by remember { mutableStateOf<String?>(null) }
  var busy by remember { mutableStateOf(false) }

  fun submitPassword() {
    val cleanEmail = email.trim().lowercase()
    if (cleanEmail.isBlank() || !cleanEmail.contains("@") || password.isBlank()) {
      error = "Enter your admin email and password."
      return
    }
    error = null
    busy = true
    scope.launch {
      val signRes = withContext(Dispatchers.IO) { api.signInWithPassword(cleanEmail, password) }
      when (signRes) {
        is ApiResponse.Success -> {
          val tokens = signRes.value
          val userRes = withContext(Dispatchers.IO) { api.getUserSummary(tokens.accessToken) }
          when (userRes) {
            is ApiResponse.Success -> {
              val user = userRes.value
              val roleRes = withContext(Dispatchers.IO) { api.getProfileRole(tokens.accessToken, user.id) }
              val role = (roleRes as? ApiResponse.Success)?.value
              if (role != "admin") {
                withContext(Dispatchers.IO) { api.signOut(tokens.accessToken) }
                error = "This account does not have admin access."
                busy = false
                return@launch
              }
              if (user.aal == "aal2") {
                busy = false
                onAuthenticated(tokens, user.email)
                return@launch
              }
              pendingSession = tokens
              val existingFactor = user.verifiedTotpFactorId
              if (existingFactor != null) {
                factorId = existingFactor
                step = AuthStep.TOTP_VERIFY
              } else {
                val enrollRes = withContext(Dispatchers.IO) { api.enrollTotp(tokens.accessToken) }
                when (enrollRes) {
                  is ApiResponse.Success -> {
                    enrollment = enrollRes.value
                    factorId = enrollRes.value.factorId
                    step = AuthStep.TOTP_ENROLL
                  }
                  is ApiResponse.HttpError -> error = enrollRes.message
                  is ApiResponse.NetworkError -> error = enrollRes.message
                }
              }
            }
            is ApiResponse.HttpError -> error = userRes.message
            is ApiResponse.NetworkError -> error = userRes.message
          }
        }
        is ApiResponse.HttpError -> error = signRes.message
        is ApiResponse.NetworkError -> error = signRes.message
      }
      busy = false
    }
  }

  fun submitTotp() {
    val cleanCode = code.filter { it.isDigit() }
    val session = pendingSession ?: run {
      step = AuthStep.PASSWORD
      return
    }
    if (cleanCode.length != 6) {
      error = "Enter the 6-digit code from your authenticator app."
      return
    }
    error = null
    busy = true
    scope.launch {
      val res = withContext(Dispatchers.IO) {
        api.challengeAndVerifyTotp(session.accessToken, factorId, cleanCode)
      }
      when (res) {
        is ApiResponse.Success -> {
          onAuthenticated(res.value, email.trim().lowercase())
        }
        is ApiResponse.HttpError -> {
          error = "Code rejected: ${res.message}"
          code = ""
        }
        is ApiResponse.NetworkError -> error = res.message
      }
      busy = false
    }
  }

  Column(
    modifier = Modifier
      .fillMaxSize()
      .background(PlusmarkSurface)
      .safeDrawingPadding()
      .verticalScroll(rememberScrollState())
      .imePadding()
      .padding(horizontal = 18.dp, vertical = 24.dp),
    verticalArrangement = Arrangement.Center,
    horizontalAlignment = Alignment.CenterHorizontally
  ) {
    // Plusmark Brand Header
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
      Box(
        modifier = Modifier.size(48.dp).clip(RoundedCornerShape(14.dp)).background(PlusmarkNavy),
        contentAlignment = Alignment.Center
      ) {
        Text("P", color = Color.White, fontWeight = FontWeight.ExtraBold, fontSize = 26.sp)
        Box(
          modifier = Modifier
            .align(Alignment.BottomEnd)
            .padding(end = 9.dp, bottom = 9.dp)
            .size(7.dp)
            .clip(CircleShape)
            .background(PlusmarkOrange)
        )
      }
      Column {
        Text("Plusmark Admin", fontSize = 22.sp, fontWeight = FontWeight.ExtraBold, color = PlusmarkInk)
        Text("Native Operations Desk", fontSize = 12.sp, color = PlusmarkMuted)
      }
    }

    Spacer(modifier = Modifier.height(28.dp))

    Card(
      modifier = Modifier.fillMaxWidth(),
      shape = RoundedCornerShape(22.dp),
      colors = CardDefaults.cardColors(containerColor = PlusmarkCard)
    ) {
      Column(
        modifier = Modifier.fillMaxWidth().padding(22.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
      ) {
        when (step) {
          AuthStep.PASSWORD -> {
            Text("Sign in", fontSize = 20.sp, fontWeight = FontWeight.Bold, color = PlusmarkInk)
            Text(
              "Direct encrypted connection to Plusmark Supabase — no browser lag, instant order alerts.",
              fontSize = 13.sp,
              color = PlusmarkMuted
            )
            OutlinedTextField(
              value = email,
              onValueChange = { email = it; error = null },
              label = { Text("Admin Email") },
              singleLine = true,
              keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email),
              modifier = Modifier.fillMaxWidth(),
              shape = RoundedCornerShape(14.dp)
            )
            OutlinedTextField(
              value = password,
              onValueChange = { password = it; error = null },
              label = { Text("Password") },
              singleLine = true,
              visualTransformation = PasswordVisualTransformation(),
              keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password),
              modifier = Modifier.fillMaxWidth(),
              shape = RoundedCornerShape(14.dp)
            )
            error?.let {
              Text(it, color = PlusmarkRose, fontSize = 13.sp, fontWeight = FontWeight.Medium)
            }
            Button(
              onClick = { submitPassword() },
              enabled = !busy,
              modifier = Modifier.fillMaxWidth().height(50.dp),
              shape = RoundedCornerShape(999.dp),
              colors = ButtonDefaults.buttonColors(containerColor = PlusmarkNavy)
            ) {
              if (busy) {
                CircularProgressIndicator(modifier = Modifier.size(20.dp), color = Color.White, strokeWidth = 2.dp)
              } else {
                Text("Continue", fontWeight = FontWeight.Bold, fontSize = 15.sp)
              }
            }
          }

          AuthStep.TOTP_VERIFY -> {
            Text("Authenticator code", fontSize = 20.sp, fontWeight = FontWeight.Bold, color = PlusmarkInk)
            Text(
              "Enter the 6-digit code from your authenticator app to unlock admin access.",
              fontSize = 13.sp,
              color = PlusmarkMuted
            )
            OutlinedTextField(
              value = code,
              onValueChange = { code = it.filter { c -> c.isDigit() }.take(6); error = null },
              label = { Text("6-digit TOTP code") },
              singleLine = true,
              keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword),
              modifier = Modifier.fillMaxWidth(),
              shape = RoundedCornerShape(14.dp)
            )
            error?.let {
              Text(it, color = PlusmarkRose, fontSize = 13.sp, fontWeight = FontWeight.Medium)
            }
            Button(
              onClick = { submitTotp() },
              enabled = !busy,
              modifier = Modifier.fillMaxWidth().height(50.dp),
              shape = RoundedCornerShape(999.dp),
              colors = ButtonDefaults.buttonColors(containerColor = PlusmarkNavy)
            ) {
              if (busy) {
                CircularProgressIndicator(modifier = Modifier.size(20.dp), color = Color.White, strokeWidth = 2.dp)
              } else {
                Text("Verify & Open Admin", fontWeight = FontWeight.Bold, fontSize = 15.sp)
              }
            }
            TextButton(
              onClick = { step = AuthStep.PASSWORD; code = ""; error = null },
              modifier = Modifier.align(Alignment.CenterHorizontally)
            ) {
              Text("Use a different account", color = PlusmarkMuted)
            }
          }

          AuthStep.TOTP_ENROLL -> {
            Text("Set up Authenticator", fontSize = 20.sp, fontWeight = FontWeight.Bold, color = PlusmarkInk)
            Text(
              "Copy this setup key into Google Authenticator / Authy, then enter the 6-digit code.",
              fontSize = 13.sp,
              color = PlusmarkMuted
            )
            val secret = enrollment?.secret.orEmpty()
            Card(
              shape = RoundedCornerShape(12.dp),
              colors = CardDefaults.cardColors(containerColor = Color(0xFFF1F5F9))
            ) {
              Row(
                modifier = Modifier.fillMaxWidth().padding(12.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
              ) {
                Text(
                  text = secret,
                  fontFamily = FontFamily.Monospace,
                  fontSize = 12.sp,
                  fontWeight = FontWeight.Bold,
                  color = PlusmarkInk,
                  modifier = Modifier.weight(1f)
                )
                OutlinedButton(
                  onClick = {
                    val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                    cm.setPrimaryClip(ClipData.newPlainText("Plusmark TOTP Secret", secret))
                    Toast.makeText(context, "Key copied!", Toast.LENGTH_SHORT).show()
                  },
                  shape = RoundedCornerShape(999.dp)
                ) {
                  Text("Copy", fontSize = 12.sp)
                }
              }
            }
            OutlinedTextField(
              value = code,
              onValueChange = { code = it.filter { c -> c.isDigit() }.take(6); error = null },
              label = { Text("6-digit verification code") },
              singleLine = true,
              keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword),
              modifier = Modifier.fillMaxWidth(),
              shape = RoundedCornerShape(14.dp)
            )
            error?.let {
              Text(it, color = PlusmarkRose, fontSize = 13.sp, fontWeight = FontWeight.Medium)
            }
            Button(
              onClick = { submitTotp() },
              enabled = !busy,
              modifier = Modifier.fillMaxWidth().height(50.dp),
              shape = RoundedCornerShape(999.dp),
              colors = ButtonDefaults.buttonColors(containerColor = PlusmarkNavy)
            ) {
              if (busy) {
                CircularProgressIndicator(modifier = Modifier.size(20.dp), color = Color.White, strokeWidth = 2.dp)
              } else {
                Text("Enable & Sign In", fontWeight = FontWeight.Bold, fontSize = 15.sp)
              }
            }
          }
        }
      }
    }
  }
}
