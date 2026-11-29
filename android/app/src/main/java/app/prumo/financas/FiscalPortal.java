package app.prumo.financas;

import org.json.JSONObject;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.URI;
import java.net.URL;
import java.nio.charset.Charset;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import javax.net.ssl.HttpsURLConnection;

/** Um único GET público, com redirecionamentos restritos à mesma UF. Sem WebView, login ou cookies persistentes. */
final class FiscalPortal {
    private static final int LIMIT = 768 * 1024;
    private final JSONObject hosts;
    private volatile boolean cancelled;
    private volatile HttpsURLConnection active;
    FiscalPortal(JSONObject hosts) { this.hosts = hosts; }

    private URL allowed(URI uri, String uf) throws Exception {
        String host = uri.getHost();
        String region = host == null ? "" : hosts.optString(host.toLowerCase(Locale.ROOT), "");
        String path = uri.getPath();
        if (!uf.matches("[0-9]{2}") || !(uf.equals(region) || "BR".equals(region))
            || !"https".equalsIgnoreCase(uri.getScheme()) || uri.getUserInfo() != null
            || (uri.getPort() != -1 && uri.getPort() != 443) || uri.getFragment() != null
            || path == null || !path.toLowerCase(Locale.ROOT).matches(".*(nfce|nfe|qrcode|consulta|danfe).*")) {
            throw new IOException("Portal não aceito");
        }
        return uri.toURL();
    }
    void cancel() {
        cancelled = true;
        HttpsURLConnection c = active;
        if (c != null) new Thread(c::disconnect, "prumo-cancelar-consulta").start();
    }
    static byte[] readLimited(InputStream input, int limit) throws IOException {
        try (InputStream in = input; ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buf = new byte[8192]; int n;
            while ((n = in.read(buf)) != -1) {
                if (out.size() + n > limit) throw new IOException("Resposta muito grande");
                out.write(buf, 0, n);
            }
            return out.toByteArray();
        }
    }
    String load(String address, String uf) throws Exception {
        if (address == null || address.length() > 8192) throw new IOException("Endereço inválido");
        URI uri = new URI(address);
        for (int hop = 0; hop <= 3; hop++) {
            if (cancelled) throw new IOException("Cancelado");
            HttpsURLConnection c = (HttpsURLConnection)allowed(uri, uf).openConnection();
            active = c;
            try {
                if (cancelled) throw new IOException("Cancelado");
                c.setInstanceFollowRedirects(false); c.setUseCaches(false);
                c.setConnectTimeout(4500); c.setReadTimeout(5500);
                c.setRequestProperty("Accept", "text/html,application/xml,text/xml,application/xhtml+xml");
                c.setRequestProperty("User-Agent", "Prumo/1.3 (consulta publica de documento fiscal)");
                int status = c.getResponseCode();
                if (status == 301 || status == 302 || status == 303 || status == 307 || status == 308) {
                    String next = c.getHeaderField("Location");
                    if (next == null || next.length() > 8192) throw new IOException("Redirecionamento inválido");
                    uri = uri.resolve(next.replace("|", "%7C")); continue;
                }
                String type = c.getContentType();
                if (status != 200 || type == null || !type.toLowerCase(Locale.ROOT).matches("(text/html|application/xhtml\\+xml|text/xml|application/xml)(;.*)?") || c.getContentLengthLong() > LIMIT) throw new IOException("Consulta indisponível");
                byte[] body = readLimited(c.getInputStream(), LIMIT);
                if (cancelled) throw new IOException("Cancelado");
                String head = type + " " + new String(body, 0, Math.min(body.length, 2048), StandardCharsets.ISO_8859_1);
                Matcher m = Pattern.compile("(?:charset|encoding)\\s*=\\s*['\"]?(windows-1252|iso-8859-1|utf-8)", Pattern.CASE_INSENSITIVE).matcher(head);
                Charset encoding = m.find() ? Charset.forName(m.group(1)) : StandardCharsets.UTF_8;
                return new String(body, encoding);
            } finally { c.disconnect(); active = null; }
        }
        throw new IOException("Limite de redirecionamentos");
    }
}
