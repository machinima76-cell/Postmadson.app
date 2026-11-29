# Prumo · Finanças pessoais

App Android em português para controlar gastos e metas, sem conta ou conexão bancária. Os lançamentos manuais e a leitura do QR funcionam no aparelho. A internet é usada apenas na **consulta opcional ao portal fiscal** para completar os dados de uma nota.

**[Baixar o APK — Prumo 1.3.0](apk/Prumo.apk)** · [Checksum SHA-256](apk/Prumo.apk.sha256)

A versão **1.3** usa a regra visual **60/30/10**: superfícies escuras, azul elétrico nos títulos, ícones e gráficos, e verde-limão fluorescente nos botões de ação. Por exemplo, **Ler nota fiscal** e **Salvar** têm preenchimento lima; **Novo gasto** e **Nova meta** na visão geral usam o mesmo acento em contorno. Filtros e navegação ficam em azul e as exclusões continuam identificadas separadamente. O tema é o mesmo na prévia e no APK, sem alterar os dados ou o formato de backup.

## Instalar e começar

1. Baixe `apk/Prumo.apk` neste repositório (no visualizador do GitHub, use **Download raw file**) ou pelo botão **Baixar APK** na prévia.
2. Abra o arquivo no Android **8.0 ou superior**, com o Android System WebView atualizado. Se o sistema pedir autorização para instalar a partir dessa fonte, prossiga somente se confiar no arquivo.
3. Na **Visão geral**, toque em **Novo gasto** para informar descrição, valor, categoria e data. O formulário começa em **Despesa** e também permite escolher **Receita**. O saldo é a diferença entre receitas e despesas **do mês selecionado**, não um saldo bancário acumulado.
4. Toque em **Nova meta** na tela inicial (ou na aba **Metas**) e defina o valor-alvo e, se desejar, o prazo e o valor já guardado. Use **Guardar valor** para registrar cada aporte. Os aportes acompanham reservas: **não** geram despesas nem movimentam dinheiro de verdade.

### Comparar meses

Em **Visão geral → Comparação mensal**, as barras mostram o mês selecionado e o imediatamente anterior, na mesma escala e com os valores em reais. Use as setas ou o calendário para mudar o período, inclusive entre dezembro e janeiro. Compare **despesas totais**, **gastos fixos**, **receitas** ou uma **categoria**. A diferença é exibida em reais e em percentual; se o mês anterior tiver total zero, não há percentual a calcular. No total de despesas, toque em **Maior variação** para ver a categoria que mais mudou em reais.

### Repetir um gasto fixo

- Em **Novo gasto**, informe o valor e a primeira data e marque **Repetir todo mês**. Há também o atalho **Transações → Novo fixo**. Você pode abrir uma despesa manual existente e marcá-la: a primeira ocorrência **substitui** o lançamento avulso, sem duplicá-lo. Receitas, notas fiscais e aportes não se repetem automaticamente.
- A despesa entra **uma vez por mês** no extrato, saldo e gráficos, desde o mês inicial. Isso inclui o compromisso do mês inteiro, mesmo antes do vencimento; **não** é débito bancário nem confirmação de pagamento. Não é preciso abrir o app na virada do mês. Um vencimento no dia 31 cai no último dia dos meses mais curtos e volta ao dia 31 quando possível.
- Para mudar o valor, abra o mês, toque no lançamento **Fixo** e escolha **Somente este mês** (exceção) ou **A partir deste mês** (novo padrão). Exemplo: uma internet de R$ 100 pode custar R$ 120 apenas em fevereiro e voltar a R$ 100 em março. Com um reajuste a partir de março, janeiro e fevereiro continuam como estavam. Reajustes futuros já agendados e exceções específicas de outros meses são preservados.
- **Pular mês** retira só aquela cobrança. Para reativá-la, abra o mesmo mês em **Transações → Ver fixos**, toque em **Pulado** e salve um valor. **A partir deste mês → Encerrar repetição** pede confirmação e remove as ocorrências a partir do mês escolhido, mantendo o histórico anterior.

### Ler nota ou cupom pelo QR code

1. Em **Visão geral** ou **Transações**, toque em **Ler nota fiscal → Ativar câmera**. A permissão da câmera é pedida só nesse momento. Enquadre o QR completo. Como alternativa, escolha uma foto em **Imagem ou XML** ou use **Colar código**.
2. Muitos QR codes de NFC-e contêm **só uma chave e um link**, sem produtos nem total. Com **Consultar o portal fiscal** marcado no APK, o aparelho faz uma consulta pública por HTTPS diretamente ao portal aceito para a UF (inclusive o SAT/SC). A foto não é enviada. Desmarque a opção para leitura estritamente local.
3. Quando identifica **estabelecimento, data de emissão, valor e categoria**, o Prumo registra **uma despesa pelo total da nota** no mês correto. A categoria vem dos produtos, do estabelecimento ou, quando não há outro indício, do histórico local do mesmo emitente. Por exemplo: gasolina → Transporte; arroz e feijão → Alimentação. No resultado, **Revisar lançamento** permite corrigir a classificação.
4. Se os dados estiverem incompletos, a compra for mista ou a categoria não estiver clara, o app abre **Revisar gasto**, **sem lançar nada**. Confira os campos ou use **Preencher com o XML desta nota**. O XML precisa ter a mesma chave do QR. Ler novamente uma nota já registrada mostra o lançamento existente, inclusive depois de editá-lo ou restaurar um backup.

**Cobertura:** chaves numéricas de 44 dígitos dos modelos 55 (NF-e), 65 (NFC-e) e 59 (CF-e-SAT). O leitor reconhece parâmetros fiscais de NFC-e v1, v2/v3 on-line e em contingência, além do conteúdo de CF-e-SAT. O enriquecimento depende de o portal fornecer HTML compatível ou XML. Não é emissão de nota nem validação jurídica de assinatura. Não há suporte genérico a NFS-e municipais, PIX ou QR de pagamento.

**Se o portal estiver indisponível**, exigir CAPTCHA/login, depender de outro layout ou não oferecer HTTPS, o Prumo não contorna a restrição nem inventa um valor. Use o XML original (até 1 MB) ou a entrada manual. Fotos de até 12 MB são decodificadas localmente; um papel sem QR legível não é convertido por OCR.

**Na prévia web**, a câmera depende de HTTPS e de permissão do navegador. A prévia não encaminha documentos à SEFAZ nem a um proxy: permite leitura local, imagem, XML e revisão. Em **Demonstração → Ler nota fiscal → Testar com uma nota de exemplo**, um QR fictício é decodificado e associado ao XML de exemplo, sem internet e sem tocar no espaço pessoal.

### O que o app faz

| Aba | Recursos |
| --- | --- |
| **Visão geral** | Atalhos **Ler nota fiscal**, **Novo gasto** e **Nova meta**. Saldo mensal, receitas, despesas, gráfico comparativo de dois meses com filtros, fluxo de caixa de 3 ou 6 meses, gastos por categoria e últimos lançamentos. |
| **Transações** | Criação, edição e exclusão com confirmação. Busca por descrição e filtros por mês, tipo e categoria. Cadastro e ajuste de gastos fixos mensais. |
| **Metas** | Valor-alvo, ícone, prazo opcional, total reservado, progresso e histórico de aportes. É possível corrigir uma meta ou remover um aporte. |

### Dados e cópias de segurança

- O APK começa em um **espaço pessoal vazio**. A prévia no navegador começa em **Demonstração**, com registros fictícios identificados. Os dois espaços são separados; troque entre eles em **Preferências** (ou **Ajustes** no celular).
- Os registros ficam no armazenamento privado da WebView (ou do navegador na prévia). Não há servidor de dados, telemetria ou sincronização entre aparelhos.
- A consulta opcional envia ao portal apenas o endereço fiscal lido (que pode conter identificadores da nota). Não enviamos histórico financeiro nem imagens. Para evitar duplicatas e reconhecer emitentes, o registro usa hashes SHA-256, não a chave completa, CPF do consumidor, XML, foto ou HTML do portal. Se a despesa for excluída, será possível importar a nota novamente.
- **Antes de desinstalar ou limpar os dados**, use **Preferências → Exportar JSON**. No Android, o seletor do sistema permite escolher o destino sem conceder acesso amplo aos arquivos. O JSON **não é criptografado**: guarde-o em local seguro.
- **Restaurar cópia** valida o arquivo e pede confirmação antes de substituir o espaço atual. Os backups novos (formato 2, Prumo 1.2+) incluem as regras mensais, reajustes, exceções e encerramentos; não acumulam cópias de cada mês. A atualização também abre os dados e backups do formato 1 (Prumo 1.0/1.1) sem transformar despesas existentes em fixas por conta própria. Limites por espaço: 4 MB e 10 mil registros entre transações avulsas, metas, aportes, faixas de valor dos fixos (incluindo a inicial) e exceções.

## Desenvolvimento

A Activity Java carrega somente os assets incluídos no APK em uma origem HTTPS **virtual e local**, sem servidor. A interface, os ícones, os gráficos, a fonte e o decodificador jsQR são locais. O cliente nativo `FiscalPortal` é separado da WebView (que continua impedida de navegar na rede): valida host e UF a cada redirecionamento, restringe protocolos, tamanho e tempo da consulta. Conteúdo remoto não é inserido na tela. Os cálculos usam **centavos inteiros** e as datas de lançamento são locais.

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

Os testes do modelo cobrem centavos, datas, troca de ano/mês, categorias, metas, aportes, validação das cópias, formatos de QR fiscal, chave de acesso, deduplicação, séries de gastos fixos, comparativos com base zero e migração de dados. Para o teste de interface, deixe a prévia em execução e use um Chromium instalado:

```sh
npm ci
CHROMIUM_PATH=/caminho/para/chromium npm run test:ui
```

Os testes de interface exercitam criação/edição/exclusão, persistência após recarga, filtros, aportes, backup/restauração e download do APK. A suíte de recorrência confere conversão de avulso, ajuste mensal ou futuro, meses pulados, encerramento e os valores do gráfico após cada mudança. A suíte também abre os assets extraídos do APK em sua origem virtual, sem recursos externos, e verifica as cores renderizadas, o contraste de textos e botões e a correspondência entre gráficos e legendas. A suíte fiscal usa vídeo de câmera virtual com um QR codificado, foto, XML e respostas **simuladas** de um portal para exercitar classificação automática, revisão, duplicatas e cancelamento. Não são consultados documentos reais nos testes. Estes testes de navegador não substituem a instalação em um aparelho físico nem garantem disponibilidade dos portais estaduais.

### Componentes locais

- Fonte: Manrope, sob a [SIL Open Font License](android/app/src/main/assets/fonts/OFL.txt).
- Leitor de QR: [jsQR](https://github.com/cozmo/jsQR), versão **1.4.0**. O `dist/jsQR.js` publicado no npm está incluído sem alterações em `assets/vendor/`, com sua [licença Apache 2.0](android/app/src/main/assets/vendor/jsQR-LICENSE.txt). Não há CDN no aplicativo.
- `assets/portais.json` contém uma lista explícita de hosts fiscais de produção por UF. Referência para manutenção: tabelas `wsnfe_4.00_mod65.xml` e `uri_consulta_nfce.json` do [NFePHP/sped-nfe](https://github.com/nfephp-org/sped-nfe/tree/master/storage). A lista não autoriza domínios por curinga.
