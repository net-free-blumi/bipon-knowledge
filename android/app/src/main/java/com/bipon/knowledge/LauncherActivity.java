package com.bipon.knowledge;

import android.app.AlertDialog;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;

/** פותח את האתר במסך מלא. אם אין במכשיר שום דפדפן, מסביר מה חסר במקום לקרוס. */
public class LauncherActivity extends com.google.androidbrowserhelper.trusted.LauncherActivity {

    private boolean hasBrowser() {
        Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse("https://www.example.com"))
                .addCategory(Intent.CATEGORY_BROWSABLE);
        return i.resolveActivity(getPackageManager()) != null;
    }

    @Override
    protected boolean shouldLaunchImmediately() {
        return hasBrowser();
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (isFinishing() || hasBrowser()) return;
        new AlertDialog.Builder(this, android.R.style.Theme_DeviceDefault_Light_Dialog_Alert)
                .setTitle(R.string.no_browser_title)
                .setMessage(R.string.no_browser_text)
                .setPositiveButton(R.string.close, null)
                .setOnDismissListener(d -> finish())
                .show();
    }
}
