# Postmadson — TikTok Bulk Downloader

App **local** (roda na sua máquina, sem servidor de terceiros) para baixar **todos os vídeos públicos de um perfil do TikTok de uma só vez**: sem marca d'água, em MP4 original, organizados numa pasta por perfil.

![stack](https://img.shields.io/badge/stack-Python%203%20%2B%20Flask%20%2B%20yt--dlp-111)

## O que ele faz

- **Busca o perfil** por `@usuário` ou URL (`https://www.tiktok.com/@usuário`) e lista todos os vídeos públicos com thumbnail, duração, visualizações, curtidas e data
- **Seleção em massa**: marcar tudo / filtrar por título / ordenar (recentes, vistos, curtidos, duração)
- **Download em lote** com fila de 2 workers, progresso por vídeo (%, velocidade, ETA), progresso geral, cancelar individualmente ou tudo
- **Sem marca d'água** — os vídeos são salvos como o TikTok os entrega originalmente
- **Pasta automática por perfil** (`~/Downloads/Postmadson/@usuario/`), nomes `usuario_id_titulo.mp4`
- **MP3 opcional** — extração de áudio com ffmpeg (embutido via `imageio-ffmpeg`, nada para instalar)
- **Cookies do navegador** (Chrome, Firefox, Edge…) para perfis que pedem verificação
- **Histórico local** dos últimos 500 downloads, com pasta de destino a um clique
- Botão **Abrir pasta** no topo e em cada item concluído

## Requisitos

- Python **3.9+**
- Conexão com a internet (o app acessa o TikTok a partir da sua máquina)
- ffmpeg é **opcional** (só para MP3) — o app usa o ffmpeg embutido do pacote `imageio-ffmpeg`, ou o do sistema se existir

## Como rodar

```bash
chmod +x run.sh
./run.sh
```

ou manualmente:

```bash
python3 -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
python server.py                # abre http://localhost:8765 no navegador
```

Variáveis de ambiente: `PORT=9000` troca a porta · `HEADLESS=1` não abre o navegador · `HOST=127.0.0.1` restringe a interface.

## Uso

1. Cole o link do perfil (ou o `@usuário`) e clique **Buscar vídeos**
2. Escolha a pasta de destino e as opções em **Opções avançadas** (na primeira vez as padrões já funcionam)
3. Selecione os vídeos no grid (clique nos cards ou “Selecionar todos”)
4. Clique **Baixar N** — acompanhe a fila e abra a pasta no fim

## 📱 APK Android (companion do PC)

Este repositório inclui uma **versão Android** do Postmadson em `mobile-android/` — um app nativo leve (só WebView, zero dependências externas) que abre a **interface do seu Postmadson rodando no PC** pelo celular.

> **Importante, sem enrolação:** o APK **não baixa vídeos sozinho**. O motor (yt-dlp + Python) não roda dentro de um APK. O app Android se conecta ao servidor Postmadson — seja seu PC na **mesma rede Wi-Fi**, seja uma instância sua hospedada — e os downloads ficam na pasta de destino **desse servidor**. Não existe (ainda) um APK que baixa no próprio celular sem servidor.

### Como gerar o APK (GitHub Actions)

O ambiente onde o projeto foi criado não tem Java/Android SDK (e não há acesso a `dl.google.com`), então o APK é compilado nos **runners do GitHub**, que têm tudo pronto:

1. Faça o push (o workflow `.github/workflows/build-apk.yml` dispara em push na branch ou em `main`, ou manualmente em **Actions → build-apk → Run workflow**)
2. Abra a aba **Actions** do repositório → workflow **build-apk** → mais recente
3. Baixe o artifact **`postmadson-apk`** (contém `app-debug.apk`)
4. No celular: permita "instalar de fontes desconhecidas" e abra o `app-debug.apk`

O APK de debug instala normalmente para uso pessoal. Para publicar na Play Store, gere um build de release assinado com sua própria keystore.

### Como gerar no seu PC (alternativa)

1. Instale o [Android Studio](https://developer.android.com/studio) (traz JDK 17, SDK e Gradle)
2. `File → Open` → pasta `mobile-android/`
3. `Build → Build Bundle(s) / APK(s) → Build APK(s)`
4. APK em `mobile-android/app/build/outputs/apk/debug/app-debug.apk`

### Como usar o app

1. No PC: `./run.sh` (o servidor sobe em `0.0.0.0:8765`) e descubra o IP local do PC (`ip addr` / `ipconfig` / `ifconfig` — ex.: `192.168.1.100`)
2. No celular, abra o Postmadson e informe `http://192.168.1.100:8765` → **Conectar**
3. Use normalmente — os vídeos são salvos no PC
4. PC e celular precisam estar na mesma rede; menu ⋮ → **Trocar servidor…** para mudar o endereço

## Avisos importantes (leia)

- **Use apenas conteúdo próprio ou com autorização do criador.** Baixar vídeos de terceiros sem permissão pode violar os [Termos de Uso do TikTok](https://www.tiktok.com/legal/page/global/terms-of-service/en) e direitos autorais.
- O app acessa somente o que é **público** — ou o que a sessão logada do seu navegador consegue ver (se você escolher usar cookies). Ele não contorna privacidade, login obrigatório ou criptografia.
- **Não afiliado ao TikTok nem à ByteDance.**
- Não use para republicar conteúdo alheio, treinar modelos ou contornar controles de acesso.

## Estrutura

```
├── server.py            # servidor Flask (API + estáticos)
├── engine.py            # motor: escaneamento de perfil + fila de downloads (yt-dlp)
├── static/
│   ├── index.html       # UI (SPA de uma página)
│   ├── css/style.css    # design system dark premium
│   ├── js/app.js        # estado, grid, polling de progresso
│   └── assets/hero-art.jpg
├── data/                # config.json + history.json (não versionado)
├── mobile-android/      # app Android nativo (Kotlin, WebView do servidor)
├── .github/workflows/   # build-apk.yml — compila o APK nos runners do GitHub
└── requirements.txt
```

## Solução de problemas

| Sintoma | O que fazer |
| --- | --- |
| `yt-dlp: command not found` / metadados ausentes | Confirme que rodou `pip install -r requirements.txt` na venv do projeto |
| `Perfil não encontrado` | Confira a grafia do @usuário; perfis privados não são listados sem cookies |
| TikTok pede verificação/login | Abra **Opções avançadas → Cookies do navegador** e escolha o navegador logado |
| `Limite de requisições` (429) | Aguarde alguns minutos; aumente o **intervalo entre downloads** |
| Vídeo falhou mas os outros baixaram | Vídeos removidos/privados falham individualmente; o restante da fila continua |
| MP3 desativado | ffmpeg não encontrado — `pip install imageio-ffmpeg` já resolve (vem no requirements.txt) |
