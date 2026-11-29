package app.prumo.financas;

import android.annotation.SuppressLint;
import android.Manifest;
import android.app.Activity;
import android.content.pm.PackageManager;
import android.util.Base64;
import android.webkit.PermissionRequest;
import org.json.JSONObject;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.util.TypedValue;
import android.net.Uri;
import android.os.Bundle;
import android.view.ViewGroup;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashSet;
import java.util.Set;

/** WebView fechada: uma origem local estável para o DOM Storage, sem rede ou file://. */
public final class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String START = "https://" + HOST + "/index.html";
    private static final int IMPORT = 11, EXPORT = 12, CAMERA_ACCESS = 13;
    private static final Set<String> ASSETS = new HashSet<>(Arrays.asList(
        "index.html", "style.css", "finance.js", "icons.js", "views.js", "app.js",
        "prumo.svg", "fonts/manrope-latin-wght-normal.woff2", "vendor/jsQR.js", "fiscal.js",
        "qr-reader.js", "receipt-flow.js", "portais.json", "examples/cupom-exemplo.png", "examples/nota-exemplo.xml"
    ));
    private WebView view;
    private ValueCallback<Uri[]> pendingInput;
    private byte[] pendingExport;
    private PermissionRequest pendingCamera;
    private JSONObject portals = new JSONObject();
    private FiscalPortal lookup;
    private int lookupId;

    private boolean localPage() { return view != null && START.equals(view.getUrl()); }

    @SuppressLint("SetJavaScriptEnabled")
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        try { portals = new JSONObject(new String(FiscalPortal.readLimited(getAssets().open("portais.json"), 16384), StandardCharsets.UTF_8)); }
        catch (Exception ignored) { /* Sem a lista local, nenhuma consulta externa é permitida. */ }
        view = new WebView(this);
        // Mesma base da janela durante a carga dos assets, inclusive com o sistema em modo claro.
        TypedValue background = new TypedValue();
        if (getTheme().resolveAttribute(android.R.attr.colorBackground, background, true))
            view.setBackgroundColor(background.data);
        WebSettings settings = view.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false); // prévia muda da própria câmera
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setBlockNetworkLoads(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        view.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView web, WebResourceRequest request) {
                // Não há links externos nem navegações internas na aplicação de página única.
                return true;
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView web, WebResourceRequest request) {
                Uri uri = request.getUrl();
                String path = uri.getPath();
                if ("GET".equals(request.getMethod()) && "https".equals(uri.getScheme()) && HOST.equals(uri.getAuthority()) && path != null && path.startsWith("/")) {
                    String name = path.substring(1);
                    if (ASSETS.contains(name)) {
                        try {
                            String mime = name.endsWith(".html") ? "text/html" : name.endsWith(".css") ? "text/css" : name.endsWith(".js") ? "application/javascript" : name.endsWith(".svg") ? "image/svg+xml" : name.endsWith(".png") ? "image/png" : name.endsWith(".json") ? "application/json" : name.endsWith(".xml") ? "application/xml" : "font/woff2";
                            InputStream stream = getAssets().open(name);
                            return new WebResourceResponse(mime, (name.endsWith(".woff2") || name.endsWith(".png")) ? null : "UTF-8", stream);
                        } catch (IOException ignored) { /* resposta local de erro abaixo */ }
                    }
                }
                return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
            }
        });
        view.setWebChromeClient(new WebChromeClient() {
            @Override public void onPermissionRequest(PermissionRequest request) {
                if (!localPage() || !("https://" + HOST).equals(request.getOrigin().toString().replaceAll("/$", "")) || !Arrays.asList(request.getResources()).contains(PermissionRequest.RESOURCE_VIDEO_CAPTURE)) { request.deny(); return; }
                if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
                    request.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE}); return;
                }
                if (pendingCamera != null) { request.deny(); return; }
                pendingCamera = request;
                requestPermissions(new String[]{Manifest.permission.CAMERA}, CAMERA_ACCESS);
            }
            @Override public void onPermissionRequestCanceled(PermissionRequest request) {
                if (pendingCamera == request) pendingCamera = null;
            }
            @Override public boolean onShowFileChooser(WebView web, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (pendingInput != null) pendingInput.onReceiveValue(null);
                pendingInput = callback;
                Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
                String[] types = params.getAcceptTypes();
                if (types != null && Arrays.asList(types).contains("image/*"))
                    intent.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{"image/*", "application/xml", "text/xml", "application/octet-stream"});
                // Backups/XML podem vir como octet-stream. Conteúdo e tamanho são validados após a escolha.
                try { startActivityForResult(intent, IMPORT); }
                catch (ActivityNotFoundException e) { pendingInput.onReceiveValue(null); pendingInput = null; }
                return true;
            }
        });
        view.addJavascriptInterface(new ExportBridge(), "PrumoFiles");
        view.addJavascriptInterface(new FiscalBridge(), "PrumoFiscal");
        setContentView(view);
        view.loadUrl(START);
    }

    @Override public void onRequestPermissionsResult(int request, String[] perms, int[] results) {
        super.onRequestPermissionsResult(request, perms, results);
        if (request != CAMERA_ACCESS || pendingCamera == null) return;
        PermissionRequest p = pendingCamera; pendingCamera = null;
        if (localPage() && results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED)
            p.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
        else p.deny();
    }

    private final class FiscalBridge {
        @JavascriptInterface public void consultar(int id, String url, String uf) {
            runOnUiThread(() -> {
                if (!localPage() || id <= 0 || uf == null || url == null) return;
                if (lookup != null) lookup.cancel();
                final FiscalPortal task = new FiscalPortal(portals); lookup = task; lookupId = id;
                new Thread(() -> {
                    String response = null;
                    try { response = task.load(url, uf); }
                    catch (Exception ignored) { /* Não registrar a URL, chave, CPF nem a resposta. */ }
                    // Apenas base64 entra na expressão JS; HTML remoto nunca é navegado ou executado.
                    final String data = response == null ? "null" : "'" + Base64.encodeToString(response.getBytes(StandardCharsets.UTF_8), Base64.NO_WRAP) + "'";
                    runOnUiThread(() -> {
                        if (lookup != task || !localPage()) return;
                        lookup = null;
                        view.evaluateJavascript("window.prumoFiscalReply && window.prumoFiscalReply(" + id + "," + data + ")", null);
                    });
                }, "prumo-consulta-fiscal").start();
            });
        }
        @JavascriptInterface public void cancelar(int id) {
            runOnUiThread(() -> { if (lookup != null && lookupId == id) { lookup.cancel(); lookup = null; } });
        }
    }
    @Override protected void onStop() {
        super.onStop();
        if (localPage()) view.evaluateJavascript("window.prumoPauseReader && window.prumoPauseReader()", null);
    }

    /** Apenas o seletor do sistema pode gravar o backup, no destino escolhido pelo usuário. */
    private final class ExportBridge {
        @JavascriptInterface public void exportBackup(String json, String filename) {
            if (json == null || json.length() > 4 * 1024 * 1024) { runOnUiThread(() -> exportResult(false)); return; }
            final byte[] data = json.getBytes(StandardCharsets.UTF_8);
            runOnUiThread(() -> {
                if (view == null || !START.equals(view.getUrl()) || pendingExport != null || data.length > 4 * 1024 * 1024) { exportResult(false); return; }
                String name = filename != null && filename.matches("prumo-[a-z]+-[0-9-]+\\.json") ? filename : "prumo-backup.json";
                Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                    .setType("application/json").putExtra(Intent.EXTRA_TITLE, name);
                pendingExport = data;
                try { startActivityForResult(intent, EXPORT); }
                catch (ActivityNotFoundException e) { pendingExport = null; exportResult(false); }
            });
        }
    }

    @Override protected void onActivityResult(int request, int result, Intent intent) {
        super.onActivityResult(request, result, intent);
        Uri uri = result == RESULT_OK && intent != null ? intent.getData() : null;
        // Aceita somente documentos concedidos explicitamente pelo seletor do Android.
        if (uri != null && !"content".equals(uri.getScheme())) uri = null;
        if (request == IMPORT && pendingInput != null) {
            pendingInput.onReceiveValue(uri == null ? null : new Uri[]{uri});
            pendingInput = null;
        } else if (request == EXPORT) {
            final byte[] data = pendingExport;
            final Uri dest = uri;
            pendingExport = null;
            if (dest == null || data == null) { exportResult(false); return; }
            new Thread(() -> {
                boolean ok = false;
                try (OutputStream output = getContentResolver().openOutputStream(dest, "wt")) {
                    if (output != null) { output.write(data); output.flush(); ok = true; }
                } catch (IOException | SecurityException ignored) { ok = false; }
                final boolean saved = ok;
                runOnUiThread(() -> exportResult(saved));
            }, "prumo-backup").start();
        }
    }
    private void exportResult(boolean ok) {
        if (view != null) view.evaluateJavascript("window.prumoExportResult && window.prumoExportResult(" + (ok ? "true" : "false") + ")", null);
    }

    @Override public void onBackPressed() {
        if (view == null) { super.onBackPressed(); return; }
        view.evaluateJavascript("Boolean(window.prumoBack && window.prumoBack())", handled -> {
            if (!"true".equals(handled)) finish();
        });
    }
    @Override protected void onDestroy() {
        if (pendingInput != null) pendingInput.onReceiveValue(null);
        pendingInput = null;
        pendingExport = null;
        if (pendingCamera != null) { pendingCamera.deny(); pendingCamera = null; }
        if (lookup != null) { lookup.cancel(); lookup = null; }
        if (view != null) {
            view.removeJavascriptInterface("PrumoFiles");
            view.removeJavascriptInterface("PrumoFiscal");
            if (view.getParent() instanceof ViewGroup) ((ViewGroup) view.getParent()).removeView(view);
            view.destroy();
            view = null;
        }
        super.onDestroy();
    }
}
