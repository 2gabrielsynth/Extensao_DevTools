# 📦 DevExport — Chrome DevTools Exporter

> Captura, classifica e exporta todas as requisições de rede de uma página web diretamente pelo F12.

![Chrome Extension](https://img.shields.io/badge/Chrome-Extension-4285F4?style=flat&logo=googlechrome&logoColor=white)
![Manifest V3](https://img.shields.io/badge/Manifest-V3-7C6AFF?style=flat)
![Vanilla JS](https://img.shields.io/badge/Vanilla-JS-F0D070?style=flat&logo=javascript&logoColor=black)
![No Dependencies](https://img.shields.io/badge/Dependencies-None-4DDE8F?style=flat)

---

## ✨ Funcionalidades

- **Captura em tempo real** de todas as requisições HTTP/HTTPS via DevTools Network API
- **Classificação automática** por tipo: HTML, CSS, JS, API/XHR, Imagens, Fontes
- **Filtros por categoria** com contadores ao vivo
- **Busca** por URL, método, status ou tipo
- **Exportação como ZIP único** — sem diálogos por arquivo
- **Estrutura original do servidor** preservada dentro do ZIP
- **Tooltip de URL** com botão de copiar com um clique
- **Filtragem de extensões** — só captura o que vem da página, não de outras extensões

---

## 🚀 Instalação

1. Clone ou baixe este repositório
2. Acesse `chrome://extensions/` no Chrome
3. Ative o **Modo do desenvolvedor** (canto superior direito)
4. Clique em **"Carregar sem compactação"**
5. Selecione a pasta do projeto
6. Abra o **F12** em qualquer página → aba **📦 Exporter**

> **Dica:** Pressione **F5** com o painel aberto para capturar todas as requisições desde o início do carregamento.

---

## 📁 Estrutura do Projeto

```
devtools-exporter/
├── manifest.json        # Declaração da extensão (MV3)
├── devtools.html        # Entrypoint do DevTools
├── devtools.js          # Listener de rede + bridge para o painel
├── panel/
│   ├── panel.html       # Estrutura HTML do painel (zero inline scripts)
│   ├── panel.css        # Estilos
│   └── panel.js         # Toda a lógica da aplicação
└── icons/
    ├── icon16.png
    ├── icon48.png
    └── icon128.png
```

---

## 🏗️ Arquitetura

A extensão opera em dois contextos distintos do Chrome:

```
┌─────────────────────────────────────────────────┐
│  DevTools Context (devtools.js)                 │
│                                                 │
│  chrome.devtools.network                        │
│  .onRequestFinished ──────► buffer[]            │
│                                  │              │
│                                  ▼              │
│              panel aberto? ──► flush buffer     │
│                                  │              │
└──────────────────────────────────┼──────────────┘
                                   │ window.receiveEntry()
┌──────────────────────────────────▼──────────────┐
│  Panel Context (panel.js)                       │
│                                                 │
│  receiveEntry() → classify() → render()         │
│                                                 │
│  selecionar → doExport() → buildZip() → dl()   │
└─────────────────────────────────────────────────┘
```

**Por que esse design?**
O listener de rede é registrado **imediatamente** ao carregar o `devtools.js`, antes mesmo do painel existir. Requisições são enfileiradas em um buffer e descarregadas assim que o painel sinaliza `window.PANEL_READY = true`. Isso garante que nenhuma requisição seja perdida.

---

## 🏷️ Classificação de Requisições

A classificação opera em três níveis de prioridade:

| Prioridade | Critério | Exemplo |
|---|---|---|
| 1º | MIME type da resposta | `text/css` → CSS |
| 2º | Extensão da URL | `.js` → JS |
| 3º | Tipo DevTools / padrão de URL | `xmlhttprequest` → API |

| Categoria | Cor | Critérios |
|---|---|---|
| **HTML** | 🔴 | `text/html`, `.html`, `.php` |
| **CSS** | 🔵 | `text/css`, `.css` |
| **JS** | 🟡 | `javascript`, `.js`, `.ts`, `.mjs` |
| **API/XHR** | 🟢 | `application/json`, `fetch`, `XHR`, `/api/`, `.json` |
| **Imagens** | 🟠 | `image/*`, `.jpg`, `.png`, `.svg`, `.webp` |
| **Fontes** | 🟣 | `font/*`, `.woff2`, `.ttf`, `.otf` |
| **Outros** | ⚫ | Tudo que não se enquadra acima |

URLs com esquemas `chrome-extension://`, `chrome://`, `devtools://` e `data:` são **automaticamente descartadas**.

---

## 📤 Formatos de Exportação

Todos geram um **único arquivo `.zip`** na pasta Downloads.

| Formato | Arquivo gerado | Ideal para |
|---|---|---|
| 📁 Pastas por tipo | `estrutura/original/arquivo.js` | Reconstruir o projeto |
| 🗂️ JSON completo | `requests.json` | Análise programática |
| 🌐 HAR | `export.har` | Postman, Wireshark, Burp Suite |
| 📝 Markdown | `report.md` | Documentação |
| 💻 cURL | `requests.sh` | Reproduzir no terminal |

### Estrutura original preservada

O modo **Pastas por tipo** usa o `pathname` da URL como caminho dentro do ZIP:

```
https://app.com/static/css/main.css   →  static/css/main.css
https://app.com/static/js/app.js      →  static/js/app.js
https://app.com/templates/index.html  →  templates/index.html
https://app.com/api/users             →  api/users.json
```

---

## 🔴 Uso para Red Team / Pentest

A extensão é útil para reconhecimento passivo de aplicações web:

- **Mapeamento de endpoints** — todos os endpoints são listados automaticamente, incluindo chamadas em background invisíveis na UI
- **Identificação de tecnologias** — inspecione `responseHeaders` no JSON exportado (`X-Powered-By`, `Server`, etc.)
- **Tokens expostos** — busque por `Authorization` ou `Bearer` na barra de filtro
- **Endpoints sem autenticação** — filtre por API/XHR e verifique requisições com status 200 sem headers de auth
- **Import no Burp Suite / Postman** — exporte como HAR e importe diretamente para iniciar testes

---

## ⚙️ Desenvolvimento

O Chrome lê os arquivos **diretamente da pasta** — não faz cópia. Edições no VSCode têm efeito conforme:

| Arquivo alterado | Ação necessária |
|---|---|
| `panel.js` / `panel.css` / `panel.html` | F5 no painel ou reabrir o F12 |
| `devtools.js` / `manifest.json` | Recarregar em `chrome://extensions/` |

### Permissões utilizadas

| Permissão | Motivo |
|---|---|
| `downloads` | Salvar o ZIP exportado |
| `storage` | Persistir o nome da pasta de destino |

> A extensão **não usa** `<all_urls>` nem `webRequest`. A captura ocorre exclusivamente pelo contexto DevTools.

---

## ⚠️ Limitações

- Requisições anteriores à abertura do painel não são capturadas — use **F5** para recarregar
- Corpo de respostas binárias (imagens, fontes) não é armazenado, apenas metadados
- O ZIP usa compressão STORED (sem compressão) para máxima compatibilidade

---

## 📄 Licença

MIT
