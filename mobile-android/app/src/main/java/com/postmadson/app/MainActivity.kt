package com.postmadson.app

import android.app.Activity
import android.content.Context
import android.content.SharedPreferences
import android.graphics.Color
import android.os.Bundle
import android.view.Menu
import android.view.MenuItem
import android.view.ViewGroup
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast

/**
 * Postmadson Android — cliente WebView do servidor Postmadson.
 *
 * O app NÃO baixa vídeos sozinho: ele abre a interface do servidor Postmadson
 * (seu PC na mesma rede Wi-Fi, ou uma instância sua hospedada). Os downloads
 * acontecem no servidor e ficam na pasta de destino dele.
 */
class MainActivity : Activity() {

    private lateinit var prefs: SharedPreferences
    private var webView: WebView? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        prefs = getSharedPreferences("postmadson", Context.MODE_PRIVATE)
        val url = prefs.getString("server_url", null)
        if (url.isNullOrBlank()) showSetupScreen() else showWebView(url)
    }

    override fun onCreateOptionsMenu(menu: Menu): Boolean {
        menu.add(0, MENU_SERVER, 0, "Trocar servidor…")
        return true
    }

    override fun onOptionsItemSelected(item: MenuItem): Boolean {
        if (item.itemId == MENU_SERVER) {
            prefs.edit().remove("server_url").apply()
            webView = null
            showSetupScreen()
            return true
        }
        return super.onOptionsItemSelected(item)
    }

    @Suppress("DEPRECATION")
    override fun onBackPressed() {
        val wv = webView
        if (wv != null && wv.canGoBack()) wv.goBack() else super.onBackPressed()
    }

    // ───────────────────────── tela de configuração ─────────────────────────

    private fun showSetupScreen() {
        webView = null
        val pad = dp(24)
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(pad, dp(64), pad, pad)
            setBackgroundColor(Color.parseColor("#07080c"))
            layoutParams = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
        }

        val title = TextView(this).apply {
            text = "Postmadson"
            textSize = 28f
            setTextColor(Color.WHITE)
            setPadding(0, 0, 0, dp(4))
        }
        val tagline = TextView(this).apply {
            text = "TikTok Bulk Downloader"
            textSize = 11f
            letterSpacing = 0.25f
            setTextColor(Color.parseColor("#25f4ee"))
            setPadding(0, 0, 0, dp(28))
        }
        val instructions = TextView(this).apply {
            text = "Informe o endereço do servidor Postmadson — normalmente o IP do seu PC na rede local, com a porta 8765.\n\nEx.: http://192.168.1.100:8765"
            setTextColor(Color.parseColor("#8b91a5"))
            textSize = 13f
            setPadding(0, 0, 0, dp(16))
        }
        val input = EditText(this).apply {
            hint = "http://192.168.1.100:8765"
            setText(prefs.getString("server_url", ""))
            setSingleLine(true)
            setTextColor(Color.WHITE)
            setHintTextColor(Color.parseColor("#5c6274"))
        }
        val button = Button(this).apply {
            text = "Conectar"
            isAllCaps = false
        }
        button.setOnClickListener {
            var value = input.text.toString().trim()
            if (value.isEmpty()) {
                Toast.makeText(this, "Digite o endereço do servidor.", Toast.LENGTH_SHORT).show()
                return@setOnClickListener
            }
            if (!value.startsWith("http://") && !value.startsWith("https://")) {
                value = "http://$value"
            }
            prefs.edit().putString("server_url", value).apply()
            showWebView(value)
        }

        root.addView(title)
        root.addView(tagline)
        root.addView(instructions)
        root.addView(input)
        root.addView(button)
        setContentView(root)
    }

    // ─────────────────────────────── WebView ───────────────────────────────

    private fun showWebView(url: String) {
        val wv = WebView(this)
        webView = wv
        wv.settings.apply {
            javaScriptEnabled = true       // a UI do Postmadson é JS
            domStorageEnabled = true       // localStorage do app
            loadWithOverviewMode = true
            useWideViewPort = true
        }
        wv.webViewClient = object : WebViewClient() {
            override fun onReceivedError(
                view: WebView,
                request: WebResourceRequest?,
                error: WebResourceError?
            ) {
                Toast.makeText(
                    this@MainActivity,
                    "Não foi possível conectar ao servidor. Confira o IP/porta e se o PC está com o Postmadson rodando.",
                    Toast.LENGTH_LONG
                ).show()
            }
        }
        setContentView(wv)
        wv.loadUrl(url)
    }

    private fun dp(value: Int): Int = (value * resources.displayMetrics.density).toInt()

    companion object {
        private const val MENU_SERVER = 1001
    }
}
