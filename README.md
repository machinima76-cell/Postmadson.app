# Lívia Sampaio — site oficial (personagem fictícia, 18+)

Landing page de portfólio para uma **modelo fictícia e adulta (27 anos)**, com
estética editorial de luxo (preto / dourado), pensada para criadora de conteúdo +18.

> ⚠️ Conteúdo adulto (18+). Todas as pessoas retratadas são maiores de idade e
> consentidas. As imagens são geradas por IA e não representam pessoas reais.
> Nada aqui é prostituição, aliciamento ou oferta de serviços sexuais.

## Como abrir

Site em HTML/CSS/JS puro — sem build, sem dependências.

```bash
# opção 1: qualquer servidor estático
npx serve .        # ou: python3 -m http.server 3000

# opção 2: servidor incluído (porta 3000)
node .preview/server.js
```

Depois abra `http://localhost:3000`.

## Estrutura

```
index.html          página única (age gate, hero, sobre, galeria, planos, contato)
styles.css          design editorial dark/gold, responsivo, reveal on scroll
script.js           age gate 18+, nav, lightbox, validação de formulário
public/img/         7 fotos editoriais otimizadas (~1 MB no total)
```

## Seções

| Seção | O que tem |
|---|---|
| **Age gate** | Bloqueio 18+ com aviso legal, lembra a escolha na sessão |
| **Hero** | Foto full-bleed, nome, tagline e estatísticas |
| **Sobre** | Bio, tags de trabalho e citação |
| **Galeria** | Grid editorial com lightbox (teclado + setas) |
| **Exclusivo** | Três planos de assinatura (Visitante / Íntimo / Mecenas) |
| **Depoimentos** | Prova social editorial |
| **Contato** | Formulário validado com confirmação 18+ |

## Personalizar

- **Nome/marca:** procure por `LÍVIA SAMPAIO` / `Lívia Sampaio` no `index.html`.
- **Preços dos planos:** seção `#exclusivo`.
- **Fotos:** substitua os arquivos em `public/img/` mantendo os nomes
  (`hero`, `retrato`, `rooftop`, `studio`, `boudoir`, `praia`, `rua`).
- **Cores:** variáveis no topo do `styles.css` (`--gold`, `--ink`, `--cream`).
- **Formulário:** em `script.js`, troque o `setTimeout` de demonstração por um
  `fetch` para o seu backend ou serviço de e-mail.

## Pendências para publicar de verdade

- Trocar o e-mail/Instagram de exemplo pelos reais.
- Ligar o formulário a um backend (Formspree, Resend, API própria).
- Integrar pagamento real (Stripe, Kirvano, Privacy/OnlyFans) no lugar dos links `#contato`.
