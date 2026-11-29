# Prumo · Finanças pessoais

App Android offline, em português, para controlar receitas, despesas e metas de economia. Não exige conta, conexão com banco nem permissão de internet.

**[Baixar o APK — Prumo 1.0.0](apk/Prumo.apk)** · [Checksum SHA-256](apk/Prumo.apk.sha256)

## Instalar e começar

1. Baixe `apk/Prumo.apk` neste repositório (no visualizador do GitHub, use **Download raw file**) ou pelo botão **Baixar APK** na prévia.
2. Abra o arquivo no Android **8.0 ou superior**, com o Android System WebView atualizado. Se o sistema pedir autorização para instalar a partir dessa fonte, prossiga somente se confiar no arquivo.
3. Abra **Prumo → Nova transação**. Escolha **Receita** ou **Despesa**, informe descrição, valor, categoria e data. O saldo é a diferença entre receitas e despesas **do mês selecionado**, não um saldo bancário acumulado.
4. Em **Metas → Nova meta**, defina o valor-alvo e, se desejar, o prazo e o valor já guardado. Use **Guardar valor** para registrar cada aporte. Os aportes acompanham reservas: **não** geram despesas nem movimentam dinheiro de verdade.

### O que o app faz

| Aba | Recursos |
| --- | --- |
| **Visão geral** | Saldo mensal, receitas, despesas, comparação com o mês anterior, gráfico de 3 ou 6 meses, gastos por categoria e últimos lançamentos. |
| **Transações** | Criação, edição e exclusão com confirmação. Busca por descrição e filtros por mês, tipo e categoria. |
| **Metas** | Valor-alvo, ícone, prazo opcional, total reservado, progresso e histórico de aportes. É possível corrigir uma meta ou remover um aporte. |

### Dados e cópias de segurança

- O APK começa em um **espaço pessoal vazio**. A prévia no navegador começa em **Demonstração**, com registros fictícios identificados. Os dois espaços são separados; troque entre eles em **Preferências** (ou **Ajustes** no celular).
- Os registros ficam no armazenamento privado da WebView (ou do navegador na prévia). Não há servidor de dados, telemetria ou sincronização entre aparelhos.
- **Antes de desinstalar ou limpar os dados**, use **Preferências → Exportar JSON**. No Android, o seletor do sistema permite escolher o destino sem conceder acesso amplo aos arquivos. O JSON **não é criptografado**: guarde-o em local seguro.
- **Restaurar cópia** valida o arquivo e pede confirmação antes de substituir o espaço atual. Limites por espaço: 4 MB e 10 mil registros entre transações, metas e aportes.

## Desenvolvimento

A Activity Java carrega somente os assets incluídos no APK em uma origem HTTPS **virtual e local**, sem servidor. A interface, os ícones, os gráficos e a fonte também funcionam offline. Os cálculos usam **centavos inteiros** e as datas de lançamento são locais.

```text
apk/                       APK assinado, pronto para instalar, e seu checksum
android/app/src/main/      Manifesto, Activity, ícone e recursos Android
  assets/                  Interface, modelo financeiro e fonte local
scripts/                   Build, verificação de integridade e prévia
tests/                     Testes do modelo e dos fluxos de interface
```

### Abrir a prévia

Com Python 3.9+ (sem instalar dependências):

```sh
python3 scripts/preview.py --port 8000
```

Abra a porta 8000 no navegador. A prévia serve a mesma interface do APK e oferece o download do arquivo. O servidor só é necessário para a prévia, **não** para usar o aplicativo Android.

### Gerar o APK novamente

No Linux, use **JDK 17**, Android SDK **Platform 34**, **Build Tools 34.0.0**, Bash, `zip` e `sha256sum`. Com o SDK Manager configurado, os componentes são `platforms;android-34` e `build-tools;34.0.0`.

```sh
# Ajuste os caminhos à sua instalação.
export JAVA_HOME=/caminho/para/jdk-17
export ANDROID_HOME=/caminho/para/Android/Sdk
bash scripts/build-apk.sh
python3 scripts/check-apk.py
```

O script compila os recursos com `aapt2`, a Activity com `javac`, gera o DEX com `d8`, alinha com `zipalign`, assina e verifica com `apksigner`. A saída é **`apk/Prumo.apk`**. Com as ferramentas já instaladas, o build não baixa dependências e não precisa de Node ou Gradle.

**Assinatura:** o APK incluído é para instalação direta e foi assinado com um certificado local de desenvolvimento. A chave privada não está no Git. Para usar sua chave, defina `PRUMO_KEYSTORE`, `PRUMO_KEY_ALIAS`, `PRUMO_STORE_PASS` e `PRUMO_KEY_PASS` no ambiente do build. Sem essas variáveis, o script usa ou cria `~/.android/debug.keystore`. Para atualizar uma instalação sem desinstalá-la, mantenha o pacote e a mesma chave de assinatura. Antes de trocar de assinatura, exporte os dados.

### Verificar e testar

```sh
(cd apk && sha256sum -c Prumo.apk.sha256)
python3 scripts/check-apk.py
"$ANDROID_HOME/build-tools/34.0.0/apksigner" verify --verbose apk/Prumo.apk
npm test  # Node 18+, não precisa instalar dependências
```

Os testes do modelo cobrem centavos, datas, troca de ano/mês, categorias, metas, aportes e validação das cópias. Para o teste de interface, deixe a prévia em execução e use um Chromium instalado:

```sh
npm ci
CHROMIUM_PATH=/caminho/para/chromium npm run test:ui
```

O teste de interface exercita criação/edição/exclusão, persistência após recarga, filtros, aportes, backup/restauração e download do APK. Também abre os assets extraídos do APK em sua origem virtual, sem recursos externos. Estes testes de navegador não substituem a instalação em um aparelho físico.

Fonte: Manrope, distribuída sob a [SIL Open Font License](android/app/src/main/assets/fonts/OFL.txt).
