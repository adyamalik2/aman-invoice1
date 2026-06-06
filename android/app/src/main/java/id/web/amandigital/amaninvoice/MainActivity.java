package id.web.amandigital.amaninvoice;

import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.webkit.ServiceWorkerController;
import android.webkit.WebSettings;
import android.webkit.WebView;

import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;

public class MainActivity extends BridgeActivity {
    private static final String PREFS_NAME = "aman_invoice_native";
    private static final String CACHE_CLEAR_VERSION_KEY = "webview_cache_clear_version";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        configureServiceWorkerCachePolicy();
        String currentVersion = getCurrentVersionToken();
        SharedPreferences preferences = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
        boolean versionChanged = !currentVersion.equals(preferences.getString(CACHE_CLEAR_VERSION_KEY, ""));

        if (versionChanged) {
            clearWebViewHttpCache();
            installRuntimeCleanupListener(currentVersion, preferences);
        }

        super.onCreate(savedInstanceState);

        if (getBridge() != null && getBridge().getWebView() != null) {
            configureWebViewCachePolicy(getBridge().getWebView());
        }
    }

    private String getCurrentVersionToken() {
        try {
            PackageInfo packageInfo = getPackageManager().getPackageInfo(getPackageName(), 0);
            long versionCode = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                    ? packageInfo.getLongVersionCode()
                    : packageInfo.versionCode;
            return packageInfo.versionName + "-" + versionCode;
        } catch (PackageManager.NameNotFoundException exception) {
            return "unknown";
        }
    }

    private boolean clearWebViewHttpCache() {
        try {
            WebView webView = new WebView(this);
            configureWebViewCachePolicy(webView);
            webView.clearCache(true);
            webView.clearHistory();
            webView.destroy();
            return true;
        } catch (RuntimeException ignored) {
            return false;
        }
    }

    private void configureServiceWorkerCachePolicy() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.N) {
            return;
        }

        try {
            ServiceWorkerController
                    .getInstance()
                    .getServiceWorkerWebSettings()
                    .setCacheMode(WebSettings.LOAD_NO_CACHE);
        } catch (RuntimeException ignored) {
            // Cache policy is best-effort; user data remains untouched if WebView refuses this call.
        }
    }

    private void configureWebViewCachePolicy(WebView webView) {
        try {
            webView.getSettings().setCacheMode(WebSettings.LOAD_NO_CACHE);
            webView.clearCache(true);
        } catch (RuntimeException ignored) {
            // Best-effort only.
        }
    }

    private void installRuntimeCleanupListener(String currentVersion, SharedPreferences preferences) {
        bridgeBuilder.addWebViewListener(new WebViewListener() {
            private boolean injected;

            @Override
            public void onPageLoaded(WebView webView) {
                configureWebViewCachePolicy(webView);

                if (injected) {
                    return;
                }

                injected = true;
                webView.evaluateJavascript(buildRuntimeCleanupScript(currentVersion), result ->
                        preferences.edit().putString(CACHE_CLEAR_VERSION_KEY, currentVersion).apply()
                );
            }
        });
    }

    private String buildRuntimeCleanupScript(String currentVersion) {
        String key = "amanInvoice:nativeRuntimeRefresh:" + currentVersion;
        return "(function(){"
                + "try{"
                + "var key='" + key + "';"
                + "if(window.sessionStorage&&sessionStorage.getItem(key)){return 'already-cleaned';}"
                + "if(window.sessionStorage){sessionStorage.setItem(key,'1');}"
                + "var tasks=[];"
                + "if('serviceWorker' in navigator&&navigator.serviceWorker.getRegistrations){"
                + "tasks.push(navigator.serviceWorker.getRegistrations().then(function(rs){return Promise.all(rs.map(function(r){return r.unregister();}));}));"
                + "}"
                + "if('caches' in window&&caches.keys){"
                + "tasks.push(caches.keys().then(function(keys){return Promise.all(keys.map(function(k){return caches.delete(k);}));}));"
                + "}"
                + "Promise.all(tasks).then(function(){window.location.reload();}).catch(function(){window.location.reload();});"
                + "return 'cleanup-started';"
                + "}catch(e){window.location.reload();return 'cleanup-error';}"
                + "})();";
    }
}
