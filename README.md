# Livraria Secreta — Estante Virtual & Controle de Leitura

> Aplicação web front-end (HTML, CSS e JavaScript puro) para catalogar leituras, acompanhar progresso, organizar séries/mangás, visualizar estatísticas mensais e fazer backup local em JSON.

## Funcionalidades
- **Estante interativa:** abas por status (*Todos*, *Lendo agora*, *Fila TBR*, *Lidos no ano* e *Favoritos*).
- **Busca e filtros avançados:** pesquisa por título, autor, gênero ou *trope*, além de filtros por formato (`Kindle`, `Físico`, `Mangá EPUB`, `Mangá PDF`), nível de *spice*, avaliação e ordenação.
- **Gestão de Séries:** acompanhamento de sagas e volumes concluídos ou em andamento.
- **Painel de Estatísticas:** KPIs de leitura, gráfico mensal (Jan–Dez), top gêneros, autores favoritos, *tropes* e distribuição por formato.
- **Persistência local & Backup JSON:** dados salvos automaticamente no `localStorage`, com exportação/importação de backup em `.json` e compressão automática de capas enviadas.
- **Temas & Animação:** alternância entre modo escuro e modo claro + plano de fundo animado opcional.

## Estrutura do Projeto

```text
livraria-secreta/
├── assets/
│   └── logo.svg
├── css/
│   └── styles.css
├── js/
│   ├── data.js        # Catálogo inicial de demonstração (10 livros de exemplo)
│   ├── storage.js     # LocalStorage, backup/import JSON e compressão de capas
│   ├── stats.js       # Cálculos e renderização do painel de estatísticas
│   └── app.js         # Lógica principal da interface, filtros e modais
└── index.html
```

## Como executar localmente

Como o projeto é 100% estático (sem dependências externas de build), basta abrir o arquivo `index.html` diretamente no navegador ou servir localmente com qualquer servidor estático:

```bash
# Opção 1: abrir index.html diretamente no navegador

# Opção 2: servir localmente com Python
python -m http.server 8080
# Acesse http://localhost:8080
```

> **Nota:** O catálogo inicial em `js/data.js` utiliza dados fictícios/de demonstração. Você pode editar, excluir ou importar seu próprio backup JSON direto pela interface.
