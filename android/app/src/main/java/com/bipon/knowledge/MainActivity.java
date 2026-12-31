package com.bipon.knowledge;

import android.annotation.SuppressLint;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ApplicationInfo;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.SystemClock;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.util.Base64;
import android.util.Log;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import androidx.activity.ComponentActivity;
import androidx.activity.OnBackPressedCallback;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.annotation.NonNull;
import androidx.core.content.ContextCompat;
import androidx.core.graphics.Insets;
import androidx.core.splashscreen.SplashScreen;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import androidx.credentials.ClearCredentialStateRequest;
import androidx.credentials.Credential;
import androidx.credentials.CredentialManager;
import androidx.credentials.CredentialManagerCallback;
import androidx.credentials.GetCredentialRequest;
import androidx.credentials.GetCredentialResponse;
import androidx.credentials.exceptions.ClearCredentialException;
import androidx.credentials.exceptions.GetCredentialCancellationException;
import androidx.credentials.exceptions.GetCredentialException;
import androidx.webkit.JavaScriptReplyProxy;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;

import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption;
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.IOException;
import java.io.OutputStream;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashSet;
import java.util.Set;

/** האפליקציה: מציגה את קבצי האתר מתוך המכשיר ונותנת להם כניסה עם Google, שמירת קבצים והדפסה */
public class MainActivity extends ComponentActivity {
    private static final String TAG = "Bipon";
    private static final String HOME = "https://" + WebFiles.HOST + "/";
    /** סוגי קישורים שמותר לפתוח באפליקציות אחרות */
    private static final Set<String> EXTERNAL = new HashSet<>(Arrays.asList("https", "http", "tel", "sms", "smsto", "mailto", "whatsapp", "geo", "market"));

    private WebFiles files;
    private FrameLayout root;
    private WebView web;
    private AppLock lock;
    private final Chrome chrome = new Chrome();
    private View fullscreen;
    private boolean shown;
    private long startedAt;
    private ValueCallback<Uri[]> chooser;
    private byte[] toSave;
    private Reply saveReply;

    private final ActivityResultLauncher<Intent> pickFiles = registerForActivityResult(new ActivityResultContracts.StartActivityForResult(), r -> {
        if (chooser == null) return;
        Uri[] picked = WebChromeClient.FileChooserParams.parseResult(r.getResultCode(), r.getData());
        // בחירה של כמה קבצים מגיעה ב-ClipData
        if (r.getResultCode() == RESULT_OK && r.getData() != null && r.getData().getClipData() != null) {
            picked = new Uri[r.getData().getClipData().getItemCount()];
            for (int i = 0; i < picked.length; i++) picked[i] = r.getData().getClipData().getItemAt(i).getUri();
        }
        chooser.onReceiveValue(picked);
        chooser = null;
    });

    private final ActivityResultLauncher<Intent> saveFile = registerForActivityResult(new ActivityResultContracts.StartActivityForResult(), r -> {
        byte[] data = toSave;
        Reply reply = saveReply;
        toSave = null;
        saveReply = null;
        if (reply == null) return;
        Uri to = r.getData() == null ? null : r.getData().getData();
        if (r.getResultCode() != RESULT_OK || to == null || data == null) { reply.error("cancelled"); return; }
        try (OutputStream out = getContentResolver().openOutputStream(to)) {
            if (out == null) throw new IOException("no stream");
            out.write(data);
            reply.ok(new JSONObject());
        } catch (IOException e) {
            reply.error("save-failed");
        }
    });

    @Override
    protected void onCreate(Bundle state) {
        startedAt = SystemClock.uptimeMillis();
        SplashScreen splash = SplashScreen.installSplashScreen(this);
        super.onCreate(state);
        // מסך הפתיחה נשאר עד שהאתר מצייר משהו, ולכל היותר 4 שניות
        splash.setKeepOnScreenCondition(() -> !shown && !lock.locked() && SystemClock.uptimeMillis() - startedAt < 4000);

        files = WebFiles.start(this);
        root = new FrameLayout(this);
        paintBars();
        setContentView(root);
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        // האתר יושב בין שורת הסטטוס לשורת הניווט, ומעל המקלדת
        ViewCompat.setOnApplyWindowInsetsListener(root, (v, all) -> {
            Insets i = all.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout() | WindowInsetsCompat.Type.ime());
            v.setPadding(i.left, i.top, i.right, i.bottom);
            return WindowInsetsCompat.CONSUMED;
        });

        createWebView();
        lock = new AppLock(this, root, new AppLock.Host() {
            @Override public void onLockChanged(boolean locked) {
                if (locked && fullscreen != null) chrome.onHideCustomView();
                coverWeb(locked);
                paintBars();
            }
            // אם האתר עוד לא עלה, הוא יקבל את הבקשה ב-lockState
            @Override public void onSignOutWanted() { web.evaluateJavascript("window.dispatchEvent(new Event('bipon-sign-out'))", null); }
        });
        lock.start();

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override public void handleOnBackPressed() {
                if (lock.locked()) moveTaskToBack(true);
                else if (fullscreen != null) chrome.onHideCustomView();
                else if (web.canGoBack()) web.goBack();
                else moveTaskToBack(true);
            }
        });
    }

    @Override
    protected void onStart() {
        super.onStart();
        lock.onStart();
    }

    @Override
    protected void onResume() {
        super.onResume();
        lock.onResume();
    }

    @Override
    protected void onStop() {
        super.onStop();
        lock.onStop();
    }

    @Override
    protected void onDestroy() {
        if (web != null) { root.removeAllViews(); web.destroy(); }
        super.onDestroy();
    }

    private static boolean ours(Uri u) {
        return u != null && "https".equals(u.getScheme()) && WebFiles.HOST.equals(u.getHost()) && u.getPort() == -1;
    }

    /** מתחת למסך הנעילה האטום האתר ממשיך לעלות, כדי שיהיה מוכן מיד אחרי האימות, אבל אי אפשר להגיע אליו עם מקלדת או קורא מסך */
    private void coverWeb(boolean covered) {
        if (covered) web.clearFocus();
        web.setFocusable(!covered);
        web.setFocusableInTouchMode(!covered);
        web.setImportantForAccessibility(covered ? View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS : View.IMPORTANT_FOR_ACCESSIBILITY_AUTO);
    }

    /** צבע הרקע מאחורי שורת הסטטוס ושורת הניווט: של האתר, או של מסך הנעילה */
    private void paintBars() {
        SharedPreferences ui = getSharedPreferences("ui", MODE_PRIVATE);
        int splash = ContextCompat.getColor(this, R.color.splash);
        boolean locked = lock != null && lock.locked();
        root.setBackgroundColor(locked ? splash : ui.getInt("bar", splash));
        boolean lightBar = !locked && ui.getBoolean("light", false);
        WindowInsetsControllerCompat c = WindowCompat.getInsetsController(getWindow(), root);
        c.setAppearanceLightStatusBars(lightBar);
        c.setAppearanceLightNavigationBars(lightBar);
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void createWebView() {
        web = new WebView(this);
        web.setBackgroundColor(Color.TRANSPARENT);
        // תמיד מתחת למסך הנעילה
        coverWeb(lock != null && lock.locked());
        root.addView(web, 0, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        WebView.setWebContentsDebuggingEnabled((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setGeolocationEnabled(false);
        s.setSupportMultipleWindows(false);
        s.setUserAgentString(s.getUserAgentString() + " BiponApp/" + BuildConfig.VERSION_CODE);

        web.setWebViewClient(new Client());
        web.setWebChromeClient(chrome);
        // הגשר פתוח רק לכתובת של האתר עצמו, ורק לדף הראשי. סרטונים מוטמעים לא מקבלים אותו
        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            WebViewCompat.addWebMessageListener(web, "BiponNative", Collections.singleton("https://" + WebFiles.HOST), (view, message, origin, mainFrame, proxy) -> {
                if (!mainFrame || message.getData() == null) return;
                try {
                    JSONObject m = new JSONObject(message.getData());
                    handle(m.getString("method"), m.optJSONObject("args") == null ? new JSONObject() : m.getJSONObject("args"), new Reply(proxy, m.getInt("id")));
                } catch (JSONException e) {
                    Log.w(TAG, "bad message");
                }
            });
        }
        web.loadUrl(HOME);
    }

    private void handle(String method, JSONObject args, Reply reply) throws JSONException {
        switch (method) {
            case "ready":
                files.markHealthy();
                Log.i(TAG, "ready in " + (SystemClock.uptimeMillis() - startedAt) + " ms, web " + files.version());
                reply.ok(new JSONObject().put("native", BuildConfig.VERSION_CODE).put("web", files.version()));
                break;
            case "colors":
                getSharedPreferences("ui", MODE_PRIVATE).edit().putInt("bar", Color.parseColor(args.getString("bar"))).putBoolean("light", args.getBoolean("light")).apply();
                paintBars();
                reply.ok(new JSONObject());
                break;
            case "lockState": reply.ok(lockState()); break;
            case "setLock":
                if (lock.locked()) { reply.error("locked"); break; }
                if (!args.getBoolean("on")) { lock.reset(); reply.ok(lockState()); break; }
                if (!lock.secure()) { reply.error("no-phone-lock"); break; }
                lock.enable(() -> reply.ok(lockState()), () -> reply.error("cancelled"));
                break;
            case "signIn": signIn(reply); break;
            case "signOut":
                lock.reset();
                CredentialManager.create(this).clearCredentialStateAsync(new ClearCredentialStateRequest(), new CancellationSignal(), ContextCompat.getMainExecutor(this),
                        new CredentialManagerCallback<Void, ClearCredentialException>() {
                            @Override public void onResult(Void v) { reply.ok(new JSONObject()); }
                            @Override public void onError(@NonNull ClearCredentialException e) { reply.ok(new JSONObject()); }
                        });
                break;
            case "save":
                if (saveReply != null) saveReply.error("cancelled");
                toSave = Base64.decode(args.getString("data"), Base64.DEFAULT);
                saveReply = reply;
                try {
                    saveFile.launch(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                            .setType(args.getString("type")).putExtra(Intent.EXTRA_TITLE, args.getString("name")));
                } catch (ActivityNotFoundException e) {
                    toSave = null;
                    saveReply = null;
                    reply.error("save-failed");
                }
                break;
            case "print": print(args.getString("html"), args.getString("title")); reply.ok(new JSONObject()); break;
            default: reply.error("unknown-method");
        }
    }

    private JSONObject lockState() {
        try {
            return new JSONObject().put("on", lock.on()).put("secure", lock.secure()).put("signOut", lock.signOutWanted());
        } catch (JSONException e) {
            throw new IllegalStateException(e);
        }
    }

    /** חלון בחירת החשבון של Google במכשיר. מחזיר אסימון שהאתר מעביר ל-Firebase */
    private void signIn(Reply reply) {
        GetCredentialRequest req = new GetCredentialRequest.Builder()
                .addCredentialOption(new GetSignInWithGoogleOption.Builder(getString(R.string.google_client_id)).build()).build();
        CredentialManager.create(this).getCredentialAsync(this, req, new CancellationSignal(), ContextCompat.getMainExecutor(this),
                new CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
                    @Override public void onResult(GetCredentialResponse r) {
                        try {
                            Credential c = r.getCredential();
                            if (!GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL.equals(c.getType())) { reply.error("unexpected-credential"); return; }
                            reply.ok(new JSONObject().put("idToken", GoogleIdTokenCredential.createFrom(c.getData()).getIdToken()));
                        } catch (Exception e) {
                            reply.error("unexpected-credential");
                        }
                    }
                    @Override public void onError(@NonNull GetCredentialException e) {
                        Log.w(TAG, "sign-in: " + e.getClass().getSimpleName() + " " + e.getMessage());
                        // כשהאפליקציה לא רשומה ב-Firebase, Google מחזירה "ביטול" עם קוד 16 ולא שגיאה מפורשת
                        String m = String.valueOf(e.getMessage());
                        boolean cancelled = e instanceof GetCredentialCancellationException && !m.contains("reauth");
                        reply.error(cancelled ? "cancelled" : e.getClass().getSimpleName() + ": " + m);
                    }
                });
    }

    /** מסך ההדפסה של אנדרואיד, שבו אפשר גם לשמור כ-PDF */
    private void print(String html, String title) {
        WebView page = new WebView(this);
        page.setWebViewClient(new WebViewClient() {
            private boolean done;
            @Override public void onPageFinished(WebView v, String u) {
                if (done) return;
                done = true;
                PrintManager pm = (PrintManager) getSystemService(PRINT_SERVICE);
                pm.print(title, v.createPrintDocumentAdapter(title), new PrintAttributes.Builder().build());
            }
        });
        page.loadDataWithBaseURL(null, html, "text/html", "utf-8", null);
    }

    /** תשובה לבקשה אחת של האתר */
    private static final class Reply {
        private final JavaScriptReplyProxy proxy;
        private final int id;
        Reply(JavaScriptReplyProxy proxy, int id) { this.proxy = proxy; this.id = id; }
        void ok(JSONObject result) { send("result", result); }
        void error(String code) { send("error", code); }
        @SuppressLint("RequiresFeature")
        private void send(String key, Object value) {
            try {
                proxy.postMessage(new JSONObject().put("id", id).put(key, value).toString());
            } catch (JSONException e) {
                Log.w(TAG, "reply", e);
            }
        }
    }

    private final class Client extends WebViewClient {
        @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
            if (!ours(r.getUrl())) return null;
            String accept = r.getRequestHeaders() == null ? null : r.getRequestHeaders().get("Accept");
            return files.serve(r.getUrl(), r.isForMainFrame() || (accept != null && accept.startsWith("text/html")));
        }

        @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            if (!r.isForMainFrame() || ours(u)) return false;
            if (u.getScheme() != null && EXTERNAL.contains(u.getScheme().toLowerCase(java.util.Locale.ROOT))) {
                try {
                    startActivity(new Intent("tel".equals(u.getScheme()) ? Intent.ACTION_DIAL : Intent.ACTION_VIEW, u));
                } catch (ActivityNotFoundException e) {
                    Toast.makeText(MainActivity.this, R.string.no_app_for_link, Toast.LENGTH_LONG).show();
                }
            }
            return true;
        }

        @Override public void onPageCommitVisible(WebView v, String url) { shown = true; }

        @android.annotation.TargetApi(26)
        @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
            // אנדרואיד סגר את רכיב התצוגה כדי לפנות זיכרון: פותחים מחדש במקום לקרוס
            root.removeView(v);
            v.destroy();
            createWebView();
            return true;
        }
    }

    private final class Chrome extends WebChromeClient {
        private CustomViewCallback leave;

        @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
            if (chooser != null) chooser.onReceiveValue(null);
            chooser = cb;
            Intent i = p.createIntent();
            i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, p.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
            try {
                pickFiles.launch(i);
            } catch (ActivityNotFoundException e) {
                chooser = null;
                return false;
            }
            return true;
        }

        @Override public void onShowCustomView(View view, CustomViewCallback cb) {
            if (fullscreen != null || lock.locked()) { cb.onCustomViewHidden(); return; }
            fullscreen = view;
            leave = cb;
            view.setBackgroundColor(Color.BLACK);
            root.addView(view, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
            WindowCompat.getInsetsController(getWindow(), root).hide(WindowInsetsCompat.Type.systemBars());
        }

        @Override public void onHideCustomView() {
            if (fullscreen == null) return;
            root.removeView(fullscreen);
            fullscreen = null;
            WindowCompat.getInsetsController(getWindow(), root).show(WindowInsetsCompat.Type.systemBars());
            leave.onCustomViewHidden();
        }
    }
}
