package com.syqorva.technologies;

import android.os.Bundle;
import android.webkit.WebView;
import android.widget.Toast;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private long lastBackPressMs = 0L;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView webView = getBridge() != null ? getBridge().getWebView() : null;
                if (webView != null) {
                    webView.evaluateJavascript(
                        "(function(){ return typeof window.__syqorvaHandleBack === 'function' ? window.__syqorvaHandleBack() : false; })()",
                        result -> {
                            if ("true".equals(result)) {
                                return;
                            }
                            if (webView.canGoBack()) {
                                webView.goBack();
                                return;
                            }
                            long now = System.currentTimeMillis();
                            if (now - lastBackPressMs < 2000L) {
                                setEnabled(false);
                                getOnBackPressedDispatcher().onBackPressed();
                            } else {
                                lastBackPressMs = now;
                                Toast.makeText(
                                    MainActivity.this,
                                    "Press back again to exit SYQORVA",
                                    Toast.LENGTH_SHORT
                                ).show();
                            }
                        }
                    );
                    return;
                }

                setEnabled(false);
                getOnBackPressedDispatcher().onBackPressed();
            }
        });
    }
}
