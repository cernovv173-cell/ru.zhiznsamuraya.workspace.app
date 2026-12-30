package ru.zhiznsamuraya.workspace.app;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.webkit.CookieManager;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import org.json.JSONObject;

final class AdminSiteView {
    interface Listener {
        void onProgressChanged(int progress);
        void onPageStarted();
        void onPageFinished();
        void onMainFrameError();
        void onExternalActionUnavailable();
    }

    private final Activity activity;
    private final Listener listener;
    private final WebView webView;
    private Bundle pendingState;
    private String homeUrl;
    private String allowedHost;
    private int allowedPort = 443;
    private boolean stateRestored;

    AdminSiteView(Activity activity, Bundle state, Listener listener) {
        this.activity = activity;
        this.pendingState = state;
        this.listener = listener;
        readConfig();
        webView = new WebView(activity);
        configureWebView();
    }

    WebView getWebView() {
        return webView;
    }

    boolean isConfigured() {
        return homeUrl != null;
    }

    String getHomeUrl() {
        return homeUrl;
    }

    String getLatestUpdateUrl() {
        return buildApiUrl("/api/workspace/android-updates/latest");
    }

    String getApkUrl(int versionCode) {
        return buildApiUrl("/api/workspace/android-updates/" + versionCode + "/apk");
    }

    private String buildApiUrl(String path) {
        if (homeUrl == null) return null;
        return Uri.parse(homeUrl).buildUpon().path(path).clearQuery().fragment(null).build().toString();
    }

    void loadIfNeeded() {
        if (homeUrl == null || webView.getUrl() != null || stateRestored) return;
        if (pendingState != null) {
            Bundle state = pendingState;
            pendingState = null;
            if (webView.restoreState(state) != null) {
                stateRestored = true;
                return;
            }
        }
        webView.loadUrl(homeUrl);
    }

    void retry() {
        if (homeUrl == null) return;
        String current = webView.getUrl();
        webView.loadUrl(isInternalHttps(current) ? current : homeUrl);
    }

    boolean canGoBack() {
        return webView.canGoBack();
    }

    void goBack() {
        webView.goBack();
    }

    void onPause() {
        webView.onPause();
    }

    void onResume() {
        webView.onResume();
    }

    void saveState(Bundle state) {
        webView.saveState(state);
    }

    void destroy() {
        webView.stopLoading();
        webView.destroy();
    }

    private void readConfig() {
        try (InputStream stream = activity.getAssets().open("mobile.json")) {
            ByteArrayOutputStream bytes = new ByteArrayOutputStream();
            byte[] buffer = new byte[4096];
            int count;
            while ((count = stream.read(buffer)) != -1) bytes.write(buffer, 0, count);
            JSONObject config = new JSONObject(new String(bytes.toByteArray(), StandardCharsets.UTF_8));
            Uri uri = Uri.parse(config.getString("url"));
            if (!"https".equals(uri.getScheme()) || uri.getHost() == null || uri.getUserInfo() != null) {
                throw new IllegalArgumentException("Expected HTTPS URL without credentials");
            }
            homeUrl = uri.toString();
            allowedHost = uri.getHost();
            allowedPort = uri.getPort() < 0 ? 443 : uri.getPort();
        } catch (Exception ignored) {
            homeUrl = null;
        }
    }

    private void configureWebView() {
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setSupportMultipleWindows(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        CookieManager.getInstance().setAcceptCookie(true);
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return handleNavigation(request.getUrl());
            }

            @Override
            public void onPageStarted(WebView view, String url, android.graphics.Bitmap favicon) {
                listener.onPageStarted();
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                listener.onPageFinished();
            }

            @Override
            public void onReceivedError(
                WebView view,
                WebResourceRequest request,
                WebResourceError error
            ) {
                if (request.isForMainFrame()) listener.onMainFrameError();
            }
        });
        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onProgressChanged(WebView view, int progress) {
                listener.onProgressChanged(progress);
            }
        });
    }

    private boolean isInternalHttps(String value) {
        if (value == null || allowedHost == null) return false;
        Uri uri = Uri.parse(value);
        int port = uri.getPort() < 0 ? 443 : uri.getPort();
        return "https".equals(uri.getScheme())
            && allowedHost.equalsIgnoreCase(uri.getHost())
            && allowedPort == port
            && uri.getUserInfo() == null;
    }

    private boolean handleNavigation(Uri uri) {
        if (isInternalHttps(uri.toString())) return false;
        String scheme = uri.getScheme();
        try {
            if ("sms".equals(scheme) || "mailto".equals(scheme)) {
                activity.startActivity(new Intent(Intent.ACTION_SENDTO, uri));
                return true;
            }
            if ("tel".equals(scheme)) {
                activity.startActivity(new Intent(Intent.ACTION_DIAL, uri));
                return true;
            }
            if ("https".equals(scheme) || "http".equals(scheme)) {
                activity.startActivity(new Intent(Intent.ACTION_VIEW, uri));
            }
        } catch (ActivityNotFoundException exception) {
            listener.onExternalActionUnavailable();
        }
        return true;
    }
}
