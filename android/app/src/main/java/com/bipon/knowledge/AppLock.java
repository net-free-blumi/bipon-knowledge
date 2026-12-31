package com.bipon.knowledge;

import android.app.KeyguardManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.hardware.biometrics.BiometricManager;
import android.hardware.biometrics.BiometricPrompt;
import android.os.Build;
import android.os.CancellationSignal;
import android.os.SystemClock;
import android.util.Log;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import androidx.activity.ComponentActivity;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.annotation.RequiresApi;
import androidx.core.content.ContextCompat;

/**
 * כניסה עם טביעת אצבע, למי שהפעיל אותה אחרי הכניסה הראשונה עם Google.
 * האימות נעשה באנדרואיד עצמו: טביעת אצבע, פנים, או קוד הנעילה של הטלפון. האפליקציה מקבלת רק "אושר" או "לא".
 * החשבון נשאר מחובר מתחת למסך הנעילה, והאתר מוסתר עד שהאימות מצליח.
 */
final class AppLock {
    interface Host {
        /** הנעילה עלתה או ירדה: לחסום או להחזיר את הגישה לאתר שמתחת */
        void onLockChanged(boolean locked);
        /** ביקשו להיכנס עם Google במקום: האתר מתנתק, ואז קורא ל-reset */
        void onSignOutWanted();
    }

    private static final String TAG = "Bipon";
    /** יציאה קצרה מהאפליקציה לא דורשת אימות נוסף */
    private static final long GRACE_MS = 5 * 60_000;

    private final ComponentActivity activity;
    private final FrameLayout root;
    private final Host host;
    private final SharedPreferences prefs;
    private final KeyguardManager keyguard;
    private final ActivityResultLauncher<Intent> confirmCode;

    private View screen;
    private TextView message;
    private boolean signOutWanted;
    /** לפתוח את חלון האימות מעצמו כשהמסך יהיה מוכן */
    private boolean askNow;
    private long leftAt;
    /** הבקשה הפתוחה. תשובה של בקשה ישנה לא נחשבת */
    private Attempt attempt;

    private static final class Attempt {
        final Runnable ok, fail;
        final CancellationSignal cancel = new CancellationSignal();
        Attempt(Runnable ok, Runnable fail) { this.ok = ok; this.fail = fail; }
    }

    /** חייב להיקרא מתוך onCreate */
    AppLock(ComponentActivity activity, FrameLayout root, Host host) {
        this.activity = activity;
        this.root = root;
        this.host = host;
        prefs = activity.getSharedPreferences("lock", Context.MODE_PRIVATE);
        keyguard = (KeyguardManager) activity.getSystemService(Context.KEYGUARD_SERVICE);
        confirmCode = activity.registerForActivityResult(new ActivityResultContracts.StartActivityForResult(),
                r -> {
                    Log.i(TAG, "unlock: result " + r.getResultCode() + (attempt == null ? ", not waiting" : ""));
                    finish(attempt, r.getResultCode() == ComponentActivity.RESULT_OK, null);
                });
    }

    boolean on() { return prefs.getBoolean("on", false); }
    boolean locked() { return screen != null; }
    boolean signOutWanted() { return signOutWanted; }
    /** האם מוגדרת בטלפון נעילת מסך, שבלעדיה אין גם טביעת אצבע */
    boolean secure() { return keyguard != null && keyguard.isDeviceSecure(); }

    void start() {
        if (on()) lock();
        hideInRecents();
    }

    void onStart() {
        if (on() && !locked() && leftAt > 0 && SystemClock.elapsedRealtime() - leftAt > GRACE_MS) lock();
        leftAt = 0;
    }

    void onResume() {
        if (locked() && askNow) unlock();
    }

    void onStop() {
        leftAt = SystemClock.elapsedRealtime();
        // כשחלון האימות עצמו מכסה אותנו לא שואלים שוב בחזרה, אחרת ביטול היה פותח אותו בלי סוף
        if (attempt == null) askNow = true;
    }

    /** הפעלה מתוך האתר. דורשת אימות מוצלח אחד, כדי לא להינעל בחוץ */
    void enable(Runnable ok, Runnable fail) {
        authenticate(() -> {
            prefs.edit().putBoolean("on", true).apply();
            hideInRecents();
            ok.run();
        }, fail);
    }

    /** כיבוי, וגם אחרי התנתקות: הבא שנכנס בוחר מחדש */
    void reset() {
        prefs.edit().putBoolean("on", false).apply();
        signOutWanted = false;
        hideInRecents();
        open();
    }

    private void lock() {
        if (locked()) return;
        screen = build();
        root.addView(screen, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        askNow = true;
        host.onLockChanged(true);
        Log.i(TAG, "locked");
    }

    private void open() {
        if (!locked()) return;
        root.removeView(screen);
        screen = null;
        message = null;
        host.onLockChanged(false);
        Log.i(TAG, "unlocked");
    }

    private void unlock() {
        askNow = false;
        message.setText("");
        if (!secure()) { message.setText(R.string.lock_no_phone_lock); return; }
        authenticate(this::open, () -> { });
    }

    private void authenticate(Runnable ok, Runnable fail) {
        if (attempt != null) {
            Attempt old = attempt;
            finish(old, false, null);
            old.cancel.cancel();
        }
        Attempt a = new Attempt(ok, fail);
        attempt = a;
        if (Build.VERSION.SDK_INT >= 29) { Prompt.show(this, a); return; }
        // עד אנדרואיד 9: מסך האימות של המכשיר, שמקבל גם טביעת אצבע
        @SuppressWarnings("deprecation")
        Intent i = keyguard == null ? null : keyguard.createConfirmDeviceCredentialIntent(activity.getString(R.string.app_name), activity.getString(R.string.lock_subtitle));
        if (i == null) finish(a, false, null);
        else confirmCode.launch(i);
    }

    private void finish(Attempt a, boolean ok, CharSequence error) {
        if (a == null || a != attempt) return;
        attempt = null;
        if (ok) { a.ok.run(); return; }
        if (error != null && message != null) message.setText(error);
        a.fail.run();
    }

    /** חלון טביעת האצבע של אנדרואיד 10 ומעלה */
    @RequiresApi(29)
    private static final class Prompt {
        @SuppressWarnings("deprecation")
        static void show(AppLock lock, Attempt a) {
            BiometricPrompt.Builder b = new BiometricPrompt.Builder(lock.activity)
                    .setTitle(lock.activity.getString(R.string.app_name))
                    .setSubtitle(lock.activity.getString(R.string.lock_subtitle))
                    .setConfirmationRequired(false);
            if (Build.VERSION.SDK_INT >= 30) b.setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_WEAK | BiometricManager.Authenticators.DEVICE_CREDENTIAL);
            else b.setDeviceCredentialAllowed(true);
            b.build().authenticate(a.cancel, ContextCompat.getMainExecutor(lock.activity), new BiometricPrompt.AuthenticationCallback() {
                @Override public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult r) { lock.finish(a, true, null); }
                @Override public void onAuthenticationError(int code, CharSequence text) {
                    Log.i(TAG, "unlock: " + code + " " + text);
                    boolean quiet = code == BiometricPrompt.BIOMETRIC_ERROR_USER_CANCELED || code == BiometricPrompt.BIOMETRIC_ERROR_CANCELED;
                    lock.finish(a, false, quiet ? null : text);
                }
            });
        }
    }

    /** בלי תצוגה מקדימה של התוכן ברשימת האפליקציות הפתוחות (אנדרואיד 13 ומעלה) */
    private void hideInRecents() {
        if (Build.VERSION.SDK_INT >= 33) activity.setRecentsScreenshotEnabled(!on());
    }

    private int dp(int v) { return Math.round(v * activity.getResources().getDisplayMetrics().density); }

    private View build() {
        LinearLayout col = new LinearLayout(activity);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setGravity(Gravity.CENTER);
        col.setPadding(dp(24), dp(24), dp(24), dp(24));

        ImageView icon = new ImageView(activity);
        icon.setImageResource(R.mipmap.ic_launcher);
        col.addView(icon, new LinearLayout.LayoutParams(dp(96), dp(96)));
        TextView title = text(24, R.string.app_name);
        title.setTypeface(title.getTypeface(), android.graphics.Typeface.BOLD);
        add(col, title, 16);

        Button go = new Button(activity);
        go.setText(R.string.lock_unlock);
        style(go, Color.WHITE, 0xFF0C2358);
        go.setCompoundDrawablePadding(dp(10));
        android.graphics.drawable.Drawable finger = ContextCompat.getDrawable(activity, R.drawable.ic_fingerprint);
        if (finger != null) finger.setBounds(0, 0, dp(26), dp(26));
        go.setCompoundDrawablesRelative(finger, null, null, null);
        go.setOnClickListener(v -> unlock());
        add(col, go, 32);

        message = text(15, 0);
        message.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        add(col, message, 12);

        Button google = new Button(activity);
        google.setText(R.string.lock_google);
        style(google, 0x26FFFFFF, Color.WHITE);
        google.setOnClickListener(v -> { signOutWanted = true; host.onSignOutWanted(); });
        add(col, google, 12);

        // במסך נמוך או בטקסט מוגדל אפשר לגלול
        ScrollView scroll = new ScrollView(activity);
        scroll.setFillViewport(true);
        scroll.setClickable(true);
        scroll.setBackgroundColor(ContextCompat.getColor(activity, R.color.splash));
        scroll.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
        scroll.addView(col, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        return scroll;
    }

    private TextView text(int sp, int res) {
        TextView t = new TextView(activity);
        if (res != 0) t.setText(res);
        t.setTextColor(Color.WHITE);
        t.setTextSize(TypedValue.COMPLEX_UNIT_SP, sp);
        t.setGravity(Gravity.CENTER);
        return t;
    }

    private void style(Button b, int back, int fore) {
        GradientDrawable shape = new GradientDrawable();
        shape.setColor(back);
        shape.setCornerRadius(dp(14));
        b.setBackground(shape);
        b.setTextColor(fore);
        b.setTextSize(TypedValue.COMPLEX_UNIT_SP, 17);
        b.setAllCaps(false);
        b.setStateListAnimator(null);
        b.setPadding(dp(24), dp(12), dp(24), dp(12));
        b.setMinHeight(dp(52));
    }

    private void add(LinearLayout col, View v, int top) {
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        p.topMargin = dp(top);
        col.addView(v, p);
    }
}
