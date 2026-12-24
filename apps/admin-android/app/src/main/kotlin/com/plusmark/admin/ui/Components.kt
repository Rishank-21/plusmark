package com.plusmark.admin.ui

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.widget.Toast
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.plusmark.admin.R
import com.plusmark.admin.ui.theme.PlusmarkBorder
import com.plusmark.admin.ui.theme.PlusmarkCard
import com.plusmark.admin.ui.theme.PlusmarkInk
import com.plusmark.admin.ui.theme.PlusmarkMuted
import com.plusmark.admin.ui.theme.PlusmarkNavy

fun copyToClipboard(context: Context, label: String, text: String) {
  val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
  cm.setPrimaryClip(ClipData.newPlainText(label, text))
  Toast.makeText(context, "$label copied", Toast.LENGTH_SHORT).show()
}

@Composable
fun CompactTopBar(
  title: String,
  subtitle: String? = null,
  loading: Boolean = false,
  onRefresh: (() -> Unit)? = null,
  leading: (@Composable () -> Unit)? = null,
  trailing: (@Composable () -> Unit)? = null
) {
  Row(
    modifier = Modifier
      .fillMaxWidth()
      .background(Color.White)
      .statusBarsPadding()
      .padding(start = if (leading != null) 4.dp else 16.dp, end = 6.dp, top = 8.dp, bottom = 8.dp),
    verticalAlignment = Alignment.CenterVertically
  ) {
    leading?.invoke()
    Column(modifier = Modifier.weight(1f).padding(end = 6.dp)) {
      Text(
        text = title,
        fontSize = 19.sp,
        fontWeight = FontWeight.ExtraBold,
        color = PlusmarkInk,
        maxLines = 1,
        overflow = TextOverflow.Ellipsis
      )
      if (!subtitle.isNullOrBlank()) {
        Text(
          text = subtitle,
          fontSize = 11.sp,
          color = PlusmarkMuted,
          maxLines = 1,
          overflow = TextOverflow.Ellipsis
        )
      }
    }
    trailing?.invoke()
    if (onRefresh != null) {
      IconButton(onClick = onRefresh, enabled = !loading, modifier = Modifier.size(40.dp)) {
        if (loading) {
          CircularProgressIndicator(modifier = Modifier.size(18.dp), strokeWidth = 2.dp, color = PlusmarkNavy)
        } else {
          Icon(
            painter = painterResource(R.drawable.ic_refresh),
            contentDescription = "Refresh",
            tint = PlusmarkNavy,
            modifier = Modifier.size(20.dp)
          )
        }
      }
    }
  }
}

@Composable
fun SectionHeader(
  title: String,
  count: Int? = null,
  actionLabel: String? = null,
  onAction: (() -> Unit)? = null
) {
  Row(
    modifier = Modifier.fillMaxWidth().padding(top = 4.dp),
    horizontalArrangement = Arrangement.SpaceBetween,
    verticalAlignment = Alignment.CenterVertically
  ) {
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
      Text(
        text = title,
        fontSize = 15.sp,
        fontWeight = FontWeight.Bold,
        color = PlusmarkInk,
        maxLines = 1,
        overflow = TextOverflow.Ellipsis
      )
      if (count != null) {
        Box(
          modifier = Modifier
            .background(Color(0xFFE8EEF8), RoundedCornerShape(999.dp))
            .padding(horizontal = 7.dp, vertical = 1.dp)
        ) {
          Text(count.toString(), fontSize = 11.sp, fontWeight = FontWeight.Bold, color = PlusmarkNavy)
        }
      }
    }
    if (actionLabel != null && onAction != null) {
      TextButton(
        onClick = onAction,
        contentPadding = PaddingValues(horizontal = 8.dp, vertical = 2.dp),
        modifier = Modifier.height(30.dp)
      ) {
        Text(
          text = actionLabel,
          color = PlusmarkNavy,
          fontWeight = FontWeight.SemiBold,
          fontSize = 12.sp,
          maxLines = 1,
          softWrap = false
        )
      }
    }
  }
}

@Composable
fun CompactTag(text: String, bg: Color, fg: Color) {
  Box(
    modifier = Modifier
      .background(bg, RoundedCornerShape(6.dp))
      .padding(horizontal = 6.dp, vertical = 2.dp)
  ) {
    Text(text = text, color = fg, fontSize = 10.sp, fontWeight = FontWeight.Bold, maxLines = 1, softWrap = false)
  }
}

@Composable
fun StatusPill(status: String) {
  val (bg, fg) = when (status) {
    "placed", "confirmed" -> Color(0xFFDBEAFE) to Color(0xFF1D4ED8)
    "ready_to_pack", "packed", "ready_to_dispatch", "processing" -> Color(0xFFFEF3C7) to Color(0xFFB45309)
    "dispatched" -> Color(0xFFEDE9FE) to Color(0xFF6D28D9)
    "delivered", "paid", "processed" -> Color(0xFFD1FAE5) to Color(0xFF047857)
    "cancelled", "payment_failed", "refunded", "failed" -> Color(0xFFFFE4E6) to Color(0xFFBE123C)
    else -> Color(0xFFF1F5F9) to Color(0xFF475569)
  }
  Box(
    modifier = Modifier
      .background(bg, RoundedCornerShape(999.dp))
      .padding(horizontal = 8.dp, vertical = 2.dp)
  ) {
    Text(
      text = status.replace('_', ' ').replaceFirstChar { it.uppercase() },
      color = fg,
      fontSize = 10.sp,
      fontWeight = FontWeight.Bold,
      maxLines = 1,
      softWrap = false
    )
  }
}

@Composable
fun PaymentBadge(paymentStatus: String, paymentMethod: String) {
  val isCod = paymentMethod.equals("cod", ignoreCase = true)
  val isPaid = paymentStatus.equals("paid", ignoreCase = true)
  val (bg, fg, label) = when {
    isPaid && !isCod -> Triple(Color(0xFFD1FAE5), Color(0xFF047857), "Paid")
    isPaid && isCod -> Triple(Color(0xFFD1FAE5), Color(0xFF047857), "COD Paid")
    isCod -> Triple(Color(0xFFFEF3C7), Color(0xFFB45309), "COD")
    paymentStatus.equals("refunded", ignoreCase = true) -> Triple(Color(0xFFFFE4E6), Color(0xFFBE123C), "Refunded")
    paymentStatus.equals("partially_refunded", ignoreCase = true) -> Triple(Color(0xFFFFE4E6), Color(0xFFBE123C), "Part. ref.")
    paymentStatus.equals("failed", ignoreCase = true) -> Triple(Color(0xFFFFE4E6), Color(0xFFBE123C), "Pay failed")
    else -> Triple(Color(0xFFF1F5F9), Color(0xFF475569), "Pending pay")
  }
  CompactTag(label, bg, fg)
}

@Composable
fun CopyValueChip(context: Context, label: String, value: String, displayText: String = value) {
  Box(
    modifier = Modifier
      .background(Color(0xFFF1F5F9), RoundedCornerShape(999.dp))
      .clickable { copyToClipboard(context, label, value) }
      .padding(horizontal = 9.dp, vertical = 4.dp)
  ) {
    Text(
      text = "$displayText · Copy",
      fontSize = 10.sp,
      fontWeight = FontWeight.SemiBold,
      color = PlusmarkNavy,
      maxLines = 1,
      overflow = TextOverflow.Ellipsis
    )
  }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SeeAllSheet(
  title: String,
  subtitle: String? = null,
  onDismiss: () -> Unit,
  content: @Composable ColumnScope.() -> Unit
) {
  val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
  ModalBottomSheet(
    onDismissRequest = onDismiss,
    sheetState = sheetState,
    containerColor = PlusmarkCard,
    shape = RoundedCornerShape(topStart = 22.dp, topEnd = 22.dp)
  ) {
    Column(
      modifier = Modifier
        .fillMaxWidth()
        .heightIn(max = 640.dp)
        .navigationBarsPadding()
        .padding(horizontal = 16.dp)
    ) {
      Row(
        modifier = Modifier.fillMaxWidth().padding(bottom = 8.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
      ) {
        Column(modifier = Modifier.weight(1f)) {
          Text(title, fontSize = 17.sp, fontWeight = FontWeight.ExtraBold, color = PlusmarkInk)
          if (!subtitle.isNullOrBlank()) {
            Text(subtitle, fontSize = 11.sp, color = PlusmarkMuted)
          }
        }
        TextButton(onClick = onDismiss) {
          Text("Close", color = PlusmarkNavy, fontWeight = FontWeight.SemiBold, fontSize = 13.sp)
        }
      }
      HorizontalDivider(color = PlusmarkBorder)
      Spacer(modifier = Modifier.height(6.dp))
      content()
    }
  }
}
