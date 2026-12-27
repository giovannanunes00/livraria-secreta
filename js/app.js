// Lógica principal da Estante Virtual & Controle de Leitura (Nocturne)

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const CURRENT_YEAR = new Date().getFullYear();

const state = {
  books: [],
  view: 'shelf', // 'shelf' | 'series' | 'stats'
  seriesFilter: 'all', // 'all' | 'complete' | 'ongoing' | 'pending'
  statsYear: String(CURRENT_YEAR),
  filters: {
    status: 'all', // all | reading | tbr | read_year | favorites
    search: '',
    format: 'all',
    spice: 'all', // all | 0 | 1 | 2 | 3 | 4 | 5
    tropes: new Set(),
    triggers: new Set(),
    triggerMode: 'exclude', // 'exclude' | 'include'
    sort: 'recent'
  },
  revealedTriggers: new Set(), // IDs dos livros cujo spoiler de gatilhos foi aberto
  expandedBooks: new Set(), // IDs dos livros cujos detalhes estão abertos (padrão: todos fechados)
  modalForm: {
    tropes: [],
    triggers: [],
    coverGradient: 'crimson-night'
  }
};

// ==================== INICIALIZAÇÃO ====================
const THEME_STORAGE_KEY = 'nocturne_theme_v1';
const FALLING_STORAGE_KEY = 'nocturne_falling_v1';

function applyTheme(theme) {
  const isLight = theme === 'light';
  document.documentElement.setAttribute('data-theme', isLight ? 'light' : 'dark');
  const icon = document.getElementById('theme-toggle-icon');
  const label = document.getElementById('theme-toggle-label');
  if (icon && label) {
    icon.textContent = isLight ? '🌙' : '☀️';
    label.textContent = isLight ? 'Escuro' : 'Claro';
  }
  try { localStorage.setItem(THEME_STORAGE_KEY, isLight ? 'light' : 'dark'); } catch {}
}

function applyFallingEnabled(enabled) {
  const btn = document.getElementById('btn-falling-toggle');
  if (btn) {
    btn.classList.toggle('active', enabled);
    btn.setAttribute('aria-pressed', String(enabled));
    btn.title = enabled ? 'Pausar chuva de livros e estrelas' : 'Ativar chuva de livros e estrelas';
  }
  if (typeof FallingBooks !== 'undefined') {
    FallingBooks.setPaused(!enabled);
  }
  try { localStorage.setItem(FALLING_STORAGE_KEY, enabled ? 'on' : 'off'); } catch {}
}

document.addEventListener('DOMContentLoaded', () => {
  const savedTheme = localStorage.getItem(THEME_STORAGE_KEY) || 'dark';
  applyTheme(savedTheme);
  state.books = Storage.loadBooks();
  document.getElementById('current-year-label').textContent = CURRENT_YEAR;
  bindEvents();
  renderAll();
  FallingBooks.init(state.books);
  const savedFalling = localStorage.getItem(FALLING_STORAGE_KEY) !== 'off';
  applyFallingEnabled(savedFalling);
});

function bindEvents() {
  // Alternar chuva de livros ✨
  const fallingBtn = document.getElementById('btn-falling-toggle');
  if (fallingBtn) {
    fallingBtn.addEventListener('click', () => {
      const isActive = fallingBtn.classList.contains('active');
      applyFallingEnabled(!isActive);
      showToast(!isActive ? 'Chuva de livros ativada ✨' : 'Chuva de livros pausada');
    });
  }

  // Abrir todos / Fechar todos os detalhes na estante
  const toggleAllBtn = document.getElementById('btn-toggle-all-details');
  if (toggleAllBtn) {
    toggleAllBtn.addEventListener('click', () => {
      const visible = getFilteredBooks();
      const allOpen = visible.length > 0 && visible.every(b => state.expandedBooks.has(b.id));
      if (allOpen) {
        visible.forEach(b => state.expandedBooks.delete(b.id));
      } else {
        visible.forEach(b => state.expandedBooks.add(b.id));
      }
      renderShelf();
    });
  }

  // Filtros da aba Séries
  const seriesFilterEl = document.getElementById('series-filter-chips');
  if (seriesFilterEl) {
    seriesFilterEl.addEventListener('click', (e) => {
      const btn = e.target.closest('.chip');
      if (!btn) return;
      state.seriesFilter = btn.dataset.seriesFilter;
      seriesFilterEl.querySelectorAll('.chip').forEach(c => c.classList.toggle('active', c === btn));
      renderSeries();
    });
  }

  // Alternar Modo Escuro / Claro
  document.getElementById('btn-theme-toggle').addEventListener('click', () => {
    const current = document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
    applyTheme(current === 'dark' ? 'light' : 'dark');
  });

  // Navegação principal
  document.querySelectorAll('.nav-btn').forEach(btn => {
    btn.addEventListener('click', () => switchView(btn.dataset.view));
  });

  // Abas de status
  document.querySelectorAll('.status-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      state.filters.status = tab.dataset.status;
      document.querySelectorAll('.status-tab').forEach(t => t.classList.toggle('active', t === tab));
      renderShelf();
    });
  });

  // Busca
  const searchInput = document.getElementById('search-input');
  const clearSearchBtn = document.getElementById('clear-search');
  searchInput.addEventListener('input', () => {
    state.filters.search = searchInput.value.trim().toLowerCase();
    clearSearchBtn.classList.toggle('hidden', !state.filters.search);
    renderShelf();
  });
  clearSearchBtn.addEventListener('click', () => {
    searchInput.value = '';
    state.filters.search = '';
    clearSearchBtn.classList.add('hidden');
    renderShelf();
  });

  // Ordenação
  document.getElementById('sort-select').addEventListener('change', (e) => {
    state.filters.sort = e.target.value;
    renderShelf();
  });

  // Toggle / Minimizar painel de filtros (minimizado por padrão)
  const toggleFiltersBtn = document.getElementById('toggle-filters-btn');
  const toggleFiltersLabel = document.getElementById('toggle-filters-label');
  const minimizeFiltersBtn = document.getElementById('minimize-filters-btn');
  const filtersPanel = document.getElementById('filters-panel');

  const setFiltersOpen = (open) => {
    filtersPanel.classList.toggle('hidden', !open);
    toggleFiltersBtn.setAttribute('aria-expanded', String(open));
    if (toggleFiltersLabel) {
      toggleFiltersLabel.textContent = open ? 'Filtros ▲' : 'Filtros ▼';
    }
  };

  toggleFiltersBtn.addEventListener('click', () => {
    setFiltersOpen(filtersPanel.classList.contains('hidden'));
  });
  if (minimizeFiltersBtn) {
    minimizeFiltersBtn.addEventListener('click', () => setFiltersOpen(false));
  }

  // Formato
  document.getElementById('filter-format-chips').addEventListener('click', (e) => {
    const btn = e.target.closest('.chip');
    if (!btn) return;
    state.filters.format = btn.dataset.format;
    document.querySelectorAll('#filter-format-chips .chip').forEach(c => c.classList.toggle('active', c === btn));
    renderShelf();
  });

  // Spice
  document.getElementById('filter-spice-chips').addEventListener('click', (e) => {
    const btn = e.target.closest('.chip');
    if (!btn) return;
    state.filters.spice = btn.dataset.spice;
    document.querySelectorAll('#filter-spice-chips .chip').forEach(c => c.classList.toggle('active', c === btn));
    renderShelf();
  });

  // Modo de Gatilhos (ocultar vs incluir)
  document.querySelectorAll('[data-trigger-mode]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.filters.triggerMode = btn.dataset.triggerMode;
      document.querySelectorAll('[data-trigger-mode]').forEach(b => b.classList.toggle('active', b === btn));
      renderFilterChips();
      renderShelf();
    });
  });

  // Limpar filtros
  document.getElementById('reset-filters-btn').addEventListener('click', resetFilters);
  document.getElementById('empty-reset-btn').addEventListener('click', resetFilters);

  // Abrir modal de novo livro
  document.getElementById('btn-add-book').addEventListener('click', () => openBookModal(null));
  document.getElementById('empty-add-btn').addEventListener('click', () => openBookModal(null));

  // Estatísticas — seletor de ano
  document.getElementById('stats-year-select').addEventListener('change', (e) => {
    state.statsYear = e.target.value;
    StatsView.render(state.books, state.statsYear);
  });

  // Modal de Livro
  setupBookModalEvents();

  // Modal de Backup
  setupBackupModalEvents();
}

function switchView(view) {
  state.view = view;
  document.querySelectorAll('.nav-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.view === view);
  });
  document.getElementById('view-shelf').classList.toggle('active', view === 'shelf');
  document.getElementById('view-series').classList.toggle('active', view === 'series');
  document.getElementById('view-stats').classList.toggle('active', view === 'stats');
  if (view === 'series') {
    renderSeries();
  }
  if (view === 'stats') {
    StatsView.render(state.books, state.statsYear);
  }
}

function resetFilters() {
  state.filters.status = 'all';
  state.filters.search = '';
  state.filters.format = 'all';
  state.filters.spice = 'all';
  state.filters.tropes.clear();
  state.filters.triggers.clear();
  state.filters.triggerMode = 'exclude';
  state.filters.sort = 'recent';

  document.getElementById('search-input').value = '';
  document.getElementById('clear-search').classList.add('hidden');
  document.getElementById('sort-select').value = 'recent';
  document.querySelectorAll('.status-tab').forEach(t => t.classList.toggle('active', t.dataset.status === 'all'));
  document.querySelectorAll('#filter-format-chips .chip').forEach(c => c.classList.toggle('active', c.dataset.format === 'all'));
  document.querySelectorAll('#filter-spice-chips .chip').forEach(c => c.classList.toggle('active', c.dataset.spice === 'all'));
  document.querySelectorAll('[data-trigger-mode]').forEach(b => b.classList.toggle('active', b.dataset.triggerMode === 'exclude'));

  renderFilterChips();
  renderShelf();
}

function renderAll() {
  updateStatusCounts();
  renderFilterChips();
  renderShelf();
  if (state.view === 'series') {
    renderSeries();
  }
  if (state.view === 'stats') {
    StatsView.render(state.books, state.statsYear);
  }
  if (typeof FallingBooks !== 'undefined') {
    FallingBooks.updatePalette(state.books);
  }
}

function updateStatusCounts() {
  const all = state.books.length;
  const reading = state.books.filter(b => b.status === 'reading').length;
  const tbr = state.books.filter(b => b.status === 'tbr').length;
  const readYear = state.books.filter(b => b.status === 'read' && Number(b.readYear) === CURRENT_YEAR).length;
  const favorites = state.books.filter(b => b.favorite).length;

  document.getElementById('count-all').textContent = all;
  document.getElementById('count-reading').textContent = reading;
  document.getElementById('count-tbr').textContent = tbr;
  document.getElementById('count-read_year').textContent = readYear;
  document.getElementById('count-favorites').textContent = favorites;
}

function renderFilterChips() {
  // Coleta todas as tropes usadas + padrões principais
  const tropeCounts = {};
  state.books.forEach(b => {
    (b.tropes || []).forEach(t => {
      tropeCounts[t] = (tropeCounts[t] || 0) + 1;
    });
  });
  const allTropes = Array.from(new Set([...Object.keys(tropeCounts), ...DEFAULT_TROPES]))
    .sort((a, b) => (tropeCounts[b] || 0) - (tropeCounts[a] || 0) || a.localeCompare(b));

  const tropeContainer = document.getElementById('filter-trope-chips');
  tropeContainer.innerHTML = allTropes.map(t => {
    const active = state.filters.tropes.has(t);
    const cnt = tropeCounts[t] ? ` (${tropeCounts[t]})` : '';
    return `<button class="chip${active ? ' active' : ''}" data-trope="${escapeHtml(t)}">${escapeHtml(t)}${cnt}</button>`;
  }).join('');

  tropeContainer.querySelectorAll('.chip').forEach(btn => {
    btn.addEventListener('click', () => {
      const t = btn.dataset.trope;
      if (state.filters.tropes.has(t)) state.filters.tropes.delete(t);
      else state.filters.tropes.add(t);
      renderFilterChips();
      renderShelf();
    });
  });

  // Gatilhos
  const triggerSet = new Set(DEFAULT_TRIGGERS);
  state.books.forEach(b => (b.triggers || []).forEach(tr => triggerSet.add(tr)));
  const allTriggers = Array.from(triggerSet).sort((a, b) => a.localeCompare(b));

  const triggerContainer = document.getElementById('filter-trigger-chips');
  triggerContainer.innerHTML = allTriggers.map(tr => {
    const active = state.filters.triggers.has(tr);
    let cls = 'chip';
    if (active) {
      cls += state.filters.triggerMode === 'exclude'
        ? ' chip-trigger-active-exclude'
        : ' chip-trigger-active-include';
    }
    return `<button class="${cls}" data-trigger="${escapeHtml(tr)}">${escapeHtml(tr)}</button>`;
  }).join('');

  triggerContainer.querySelectorAll('.chip').forEach(btn => {
    btn.addEventListener('click', () => {
      const tr = btn.dataset.trigger;
      if (state.filters.triggers.has(tr)) state.filters.triggers.delete(tr);
      else state.filters.triggers.add(tr);
      renderFilterChips();
      renderShelf();
    });
  });
}

function getFilteredBooks() {
  const f = state.filters;
  let list = state.books.filter(b => {
    // Status
    if (f.status === 'reading' && b.status !== 'reading') return false;
    if (f.status === 'tbr' && b.status !== 'tbr') return false;
    if (f.status === 'read_year' && !(b.status === 'read' && Number(b.readYear) === CURRENT_YEAR)) return false;
    if (f.status === 'favorites' && !b.favorite) return false;

    // Formato
    if (f.format !== 'all' && b.format !== f.format) return false;

    // Spice
    if (f.spice !== 'all') {
      const spiceVal = Number(f.spice);
      if (spiceVal === 0) {
        if ((b.spice || 0) !== 0) return false;
      } else {
        if ((b.spice || 0) < spiceVal) return false;
      }
    }

    // Tropes (livro precisa conter todas as tropes selecionadas)
    if (f.tropes.size > 0) {
      const bookTropes = new Set(b.tropes || []);
      for (const t of f.tropes) {
        if (!bookTropes.has(t)) return false;
      }
    }

    // Gatilhos
    if (f.triggers.size > 0) {
      const bookTriggers = new Set(b.triggers || []);
      let hasAny = false;
      for (const tr of f.triggers) {
        if (bookTriggers.has(tr)) {
          hasAny = true;
          break;
        }
      }
      if (f.triggerMode === 'exclude' && hasAny) return false;
      if (f.triggerMode === 'include' && !hasAny) return false;
    }

    // Busca livre
    if (f.search) {
      const haystack = [
        b.title,
        b.author,
        b.genre,
        b.format,
        ...(b.tropes || []),
        b.notes || ''
      ].join(' ').toLowerCase();
      if (!haystack.includes(f.search)) return false;
    }

    return true;
  });

  // Ordenação: livros com status 'reading' (Lendo) SEMPRE ficam em primeiro
  list.sort((a, b) => {
    const aReading = a.status === 'reading' ? 1 : 0;
    const bReading = b.status === 'reading' ? 1 : 0;
    if (aReading !== bReading) return bReading - aReading;

    switch (f.sort) {
      case 'rating': return (b.rating || 0) - (a.rating || 0);
      case 'spice': return (b.spice || 0) - (a.spice || 0);
      case 'progress': return (b.progress || 0) - (a.progress || 0);
      case 'title': return a.title.localeCompare(b.title);
      case 'recent':
      default: return (b.updatedAt || 0) - (a.updatedAt || 0);
    }
  });

  return list;
}

function updateActiveFilterBadge() {
  const f = state.filters;
  let count = 0;
  if (f.format !== 'all') count++;
  if (f.spice !== 'all') count++;
  count += f.tropes.size;
  count += f.triggers.size;

  const badge = document.getElementById('active-filter-count');
  badge.textContent = count;
  badge.classList.toggle('hidden', count === 0);
}

function getGradientCss(id) {
  const found = COVER_GRADIENTS.find(g => g.id === id);
  return found ? found.css : COVER_GRADIENTS[0].css;
}

function renderShelf() {
  updateActiveFilterBadge();
  const books = getFilteredBooks();
  const grid = document.getElementById('books-grid');
  const empty = document.getElementById('empty-state');

  document.getElementById('results-summary').textContent =
    `Mostrando ${books.length} de ${state.books.length} ${state.books.length === 1 ? 'livro' : 'livros'}`;

  const toggleAllLabel = document.getElementById('toggle-all-details-label');
  if (toggleAllLabel) {
    const allOpen = books.length > 0 && books.every(b => state.expandedBooks.has(b.id));
    toggleAllLabel.textContent = allOpen ? 'Fechar todos ▲' : 'Abrir todos ▼';
  }

  if (!books.length) {
    grid.innerHTML = '';
    empty.classList.remove('hidden');
    return;
  }

  empty.classList.add('hidden');

  grid.innerHTML = books.map(book => {
    const statusLabels = { reading: 'Lendo', tbr: 'Fila (TBR)', read: 'Lido' };
    const spiceHtml = book.spice > 0
      ? `<span class="spice-display" title="Spice ${book.spice}/5">${'🌶️'.repeat(book.spice)}</span>`
      : `<span class="spice-zero">Sem spice</span>`;

    const ratingHtml = book.rating > 0
      ? `<span class="rating-display">★ ${book.rating.toFixed(1)}</span>`
      : `<span class="rating-display" style="opacity:0.45">Sem nota</span>`;

    const coverHtml = book.coverUrl
      ? `<div class="book-cover-bg" style="background-image:url('${escapeHtml(book.coverUrl)}')"></div>
         <img class="book-cover-img" src="${escapeHtml(book.coverUrl)}" alt="Capa de ${escapeHtml(book.title)}" loading="lazy" referrerpolicy="no-referrer" onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';" />
         <div class="book-cover-art" style="display:none; background:${getGradientCss(book.coverGradient)}">
           <div class="cover-art-title">${escapeHtml(book.title)}</div>
           <div class="cover-art-author">${escapeHtml(book.author)}</div>
         </div>`
      : `<div class="book-cover-art" style="background:${getGradientCss(book.coverGradient)}">
           <div class="cover-art-title">${escapeHtml(book.title)}</div>
           <div class="cover-art-author">${escapeHtml(book.author)}</div>
         </div>`;

    const tropesHtml = (book.tropes || []).map(t =>
      `<button class="trope-pill" data-quick-trope="${escapeHtml(t)}" title="Filtrar por ${escapeHtml(t)}">${escapeHtml(t)}</button>`
    ).join('');

    const hasTriggers = book.triggers && book.triggers.length > 0;
    const isRevealed = state.revealedTriggers.has(book.id);
    const triggersHtml = hasTriggers ? `
      <div class="trigger-spoiler-box">
        <button class="trigger-toggle-btn" data-toggle-trigger="${escapeHtml(book.id)}" aria-expanded="${isRevealed}">
          <span>⚠️ Gatilhos (${book.triggers.length})</span>
          <span>${isRevealed ? 'Ocultar ▲' : 'Revelar ▼'}</span>
        </button>
        ${isRevealed ? `
          <div class="trigger-revealed-list">
            ${book.triggers.map(tr => `<span class="trigger-tag">${escapeHtml(tr)}</span>`).join('')}
          </div>
        ` : ''}
      </div>
    ` : '';

    const notesHtml = book.notes
      ? `<p class="book-notes-snippet">${escapeHtml(book.notes)}</p>`
      : '';

    const readDateInfo = book.status === 'read' && book.readMonth
      ? ` · ${MONTHS_PT[book.readMonth - 1]}/${book.readYear || CURRENT_YEAR}`
      : '';

    const isExpanded = state.expandedBooks.has(book.id);

    return `
      <article class="book-card${isExpanded ? ' is-expanded' : ''}" data-book-id="${escapeHtml(book.id)}">
        <div class="book-cover-wrap" data-toggle-details="${escapeHtml(book.id)}" title="${escapeHtml(book.title)} — clique para ${isExpanded ? 'fechar' : 'abrir'} detalhes">
          ${coverHtml}
          <div class="cover-badges-top">
            <span class="format-badge">${escapeHtml(book.format)}</span>
            <button class="fav-btn${book.favorite ? ' is-fav' : ''}" data-fav-id="${escapeHtml(book.id)}" title="${book.favorite ? 'Remover dos favoritos' : 'Favoritar'}">
              ${book.favorite ? '❤️' : '🤍'}
            </button>
          </div>
          <span class="status-ribbon status-${book.status}">${statusLabels[book.status] || 'TBR'}</span>
        </div>

        <button class="details-toggle-bar" data-toggle-details="${escapeHtml(book.id)}" aria-expanded="${isExpanded}">
          <span class="details-toggle-title">${escapeHtml(book.title)}</span>
          <span class="details-toggle-chevron">${isExpanded ? 'Fechar ▲' : 'Info ▼'}</span>
        </button>

        ${isExpanded ? `
        <div class="book-body">
          <div class="book-heading">
            <h3 class="book-title">${escapeHtml(book.title)}</h3>
            <div class="book-meta">${escapeHtml(book.author)} · ${escapeHtml(book.genre)}${readDateInfo}</div>
            ${book.series ? `
              <div class="book-series-row">
                <span class="series-mini-tag">📚 ${escapeHtml(book.series)}${book.seriesNumber !== '' && book.seriesNumber !== 0 ? ` #${book.seriesNumber}` : ''}</span>
                ${book.seriesStatus === 'complete' ? '<span class="saga-badge saga-badge-complete">✓ Saga Completa</span>' : ''}
                ${book.seriesStatus === 'ongoing' ? '<span class="saga-badge saga-badge-ongoing">⏳ Em andamento</span>' : ''}
              </div>
            ` : ''}
          </div>

          <div class="book-metrics">
            ${spiceHtml}
            ${ratingHtml}
          </div>

          ${tropesHtml ? `<div class="trope-list">${tropesHtml}</div>` : ''}
          ${triggersHtml}
          ${notesHtml}

          <div class="progress-block">
            <div class="progress-header">
              <span>Progresso</span>
              <strong>${book.progress}%</strong>
            </div>
            <div class="progress-track">
              <div class="progress-fill" style="width:${book.progress}%"></div>
            </div>
          </div>

          <div class="card-actions">
            <div class="quick-prog-btns">
              ${book.progress < 100
                ? `<button class="mini-btn mini-btn-accent" data-prog-add="${escapeHtml(book.id)}" title="Avançar +15%">+15%</button>
                   <button class="mini-btn mini-btn-accent" data-prog-done="${escapeHtml(book.id)}" title="Marcar como lido (100%)">✓ Lido</button>`
                : `<span style="font-size:11.5px; color:var(--caramel)">✓ Concluído</span>`
              }
            </div>
            <button class="mini-btn" data-edit-id="${escapeHtml(book.id)}">Editar</button>
          </div>
        </div>
        ` : ''}
      </article>
    `;
  }).join('');

  // Eventos nos cards
  grid.querySelectorAll('[data-fav-id]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleFavorite(btn.dataset.favId);
    });
  });
  grid.querySelectorAll('[data-toggle-details]').forEach(el => {
    el.addEventListener('click', () => {
      const id = el.dataset.toggleDetails;
      if (state.expandedBooks.has(id)) state.expandedBooks.delete(id);
      else state.expandedBooks.add(id);
      renderShelf();
    });
  });
  grid.querySelectorAll('[data-toggle-trigger]').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.toggleTrigger;
      if (state.revealedTriggers.has(id)) state.revealedTriggers.delete(id);
      else state.revealedTriggers.add(id);
      renderShelf();
    });
  });
  grid.querySelectorAll('[data-quick-trope]').forEach(btn => {
    btn.addEventListener('click', () => {
      const t = btn.dataset.quickTrope;
      if (state.filters.tropes.has(t)) state.filters.tropes.delete(t);
      else state.filters.tropes.add(t);
      renderFilterChips();
      renderShelf();
    });
  });
  grid.querySelectorAll('[data-prog-add]').forEach(btn => {
    btn.addEventListener('click', () => advanceProgress(btn.dataset.progAdd, 15));
  });
  grid.querySelectorAll('[data-prog-done]').forEach(btn => {
    btn.addEventListener('click', () => advanceProgress(btn.dataset.progDone, 100, true));
  });
  grid.querySelectorAll('[data-edit-id]').forEach(btn => {
    btn.addEventListener('click', () => {
      const book = state.books.find(b => b.id === btn.dataset.editId);
      if (book) openBookModal(book);
    });
  });
}

function toggleFavorite(id) {
  const book = state.books.find(b => b.id === id);
  if (!book) return;
  book.favorite = !book.favorite;
  book.updatedAt = Date.now();
  Storage.saveBooks(state.books);
  renderAll();
  showToast(book.favorite ? 'Adicionado aos favoritos ❤️' : 'Removido dos favoritos');
}

function advanceProgress(id, delta, markDone = false) {
  const book = state.books.find(b => b.id === id);
  if (!book) return;
  book.progress = markDone ? 100 : Math.min(100, (book.progress || 0) + delta);
  if (book.progress >= 100) {
    book.status = 'read';
    if (!book.readMonth) book.readMonth = new Date().getMonth() + 1;
    if (!book.readYear) book.readYear = CURRENT_YEAR;
    showToast(`"${book.title}" marcado como lido! 🎉`);
  } else if (book.status === 'tbr' && book.progress > 0) {
    book.status = 'reading';
    showToast(`Progresso atualizado para ${book.progress}%`);
  } else {
    showToast(`Progresso atualizado para ${book.progress}%`);
  }
  book.updatedAt = Date.now();
  Storage.saveBooks(state.books);
  renderAll();
}

// ==================== VIEW: SÉRIES / SAGAS ====================
function renderSeries() {
  const grid = document.getElementById('series-grid');
  if (!grid) return;

  const map = new Map();
  state.books.forEach(b => {
    if (!b.series) return;
    if (!map.has(b.series)) {
      map.set(b.series, {
        name: b.series,
        author: b.author,
        status: b.seriesStatus || '',
        books: []
      });
    }
    const group = map.get(b.series);
    group.books.push(b);
    if (!group.status && b.seriesStatus) group.status = b.seriesStatus;
  });

  let groups = Array.from(map.values()).map(g => {
    g.books.sort((a, b) => (Number(a.seriesNumber) || 999) - (Number(b.seriesNumber) || 999));
    g.readCount = g.books.filter(b => b.status === 'read').length;
    g.pendingCount = g.books.length - g.readCount;
    g.pct = g.books.length ? Math.round((g.readCount / g.books.length) * 100) : 0;
    return g;
  });

  // Filtros da aba Séries
  if (state.seriesFilter === 'complete') groups = groups.filter(g => g.status === 'complete');
  if (state.seriesFilter === 'ongoing') groups = groups.filter(g => g.status === 'ongoing');
  if (state.seriesFilter === 'pending') groups = groups.filter(g => g.pendingCount > 0);

  // Ordenar: sagas com mais volumes primeiro
  groups.sort((a, b) => b.books.length - a.books.length || a.name.localeCompare(b.name));

  if (!groups.length) {
    grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1"><div class="empty-icon">📚</div><h3>Nenhuma série encontrada neste filtro</h3><p>Cadastre o campo "Série / Saga" em seus livros para acompanhar o progresso das sagas aqui.</p></div>`;
    return;
  }

  grid.innerHTML = groups.map(g => {
    const statusBadge = g.status === 'complete'
      ? '<span class="saga-badge saga-badge-complete">✓ Saga Completa</span>'
      : g.status === 'ongoing'
        ? '<span class="saga-badge saga-badge-ongoing">⏳ Em andamento</span>'
        : '';

    const pendingText = g.pendingCount === 0
      ? 'Todos os volumes cadastrados lidos!'
      : `Falta${g.pendingCount > 1 ? 'm' : ''} ${g.pendingCount} volume${g.pendingCount > 1 ? 's' : ''} na estante`;

    const volsHtml = g.books.map(b => {
      const stIcon = b.status === 'read' ? '✓' : b.status === 'reading' ? '📖' : '⏳';
      const volLabel = b.seriesNumber !== '' && b.seriesNumber !== 0 ? `#${b.seriesNumber}` : 'Box';
      const coverImg = b.coverUrl
        ? `<img class="series-vol-cover" src="${escapeHtml(b.coverUrl)}" alt="${escapeHtml(b.title)}" loading="lazy" referrerpolicy="no-referrer" />`
        : `<div class="series-vol-cover" style="background:${getGradientCss(b.coverGradient)}"></div>`;
      return `
        <button class="series-vol-item" data-series-edit="${escapeHtml(b.id)}" title="${escapeHtml(b.title)} (${b.status === 'read' ? 'Lido' : b.status === 'reading' ? 'Lendo' : 'TBR'}) — clique para editar">
          ${coverImg}
          <span class="series-vol-num">${volLabel} ${stIcon}</span>
        </button>
      `;
    }).join('');

    return `
      <article class="series-card">
        <div class="series-card-head">
          <div>
            <h3 class="series-card-title">${escapeHtml(g.name)}</h3>
            <div class="series-card-author">${escapeHtml(g.author)} · ${g.books.length} ${g.books.length === 1 ? 'volume' : 'volumes'}</div>
          </div>
          ${statusBadge}
        </div>

        <div class="progress-block" style="margin-top:0; padding-top:0">
          <div class="progress-header">
            <span>${pendingText}</span>
            <strong>${g.readCount}/${g.books.length} (${g.pct}%)</strong>
          </div>
          <div class="progress-track">
            <div class="progress-fill" style="width:${g.pct}%"></div>
          </div>
        </div>

        <div class="series-vols-strip">${volsHtml}</div>
      </article>
    `;
  }).join('');

  grid.querySelectorAll('[data-series-edit]').forEach(btn => {
    btn.addEventListener('click', () => {
      const book = state.books.find(b => b.id === btn.dataset.seriesEdit);
      if (book) openBookModal(book);
    });
  });
}

// ==================== MODAL ADICIONAR / EDITAR LIVRO ====================
function setupBookModalEvents() {
  const modal = document.getElementById('book-modal');
  const form = document.getElementById('book-form');
  const closeModal = () => modal.classList.add('hidden');

  document.getElementById('close-book-modal').addEventListener('click', closeModal);
  document.getElementById('cancel-book-btn').addEventListener('click', closeModal);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeModal();
  });

  // Busca automática de capa e dados (Google Books + fallback Open Library)
  const lookupInput = document.getElementById('book-lookup-input');
  const lookupBtn = document.getElementById('book-lookup-btn');
  const runLookup = () => searchOnlineBooks(lookupInput.value.trim());
  if (lookupBtn && lookupInput) {
    lookupBtn.addEventListener('click', runLookup);
    lookupInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); runLookup(); }
    });
  }

  // Live preview de capa
  ['book-title', 'book-author', 'book-cover-url'].forEach(id => {
    document.getElementById(id).addEventListener('input', updateCoverPreview);
  });

  // Upload local de capa
  document.getElementById('cover-file-input').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const dataUrl = await Storage.compressCoverImage(file);
      document.getElementById('book-cover-url').value = dataUrl;
      updateCoverPreview();
      showToast('Capa carregada com sucesso!');
    } catch (err) {
      showToast('Não foi possível processar esta imagem.');
    }
    e.target.value = '';
  });

  // Swatches de gradiente
  const swatchesEl = document.getElementById('gradient-swatches');
  swatchesEl.innerHTML = COVER_GRADIENTS.map(g =>
    `<button type="button" class="swatch-btn" data-grad="${g.id}" style="background:${g.css}" title="Estilo ${g.id}"></button>`
  ).join('');
  swatchesEl.addEventListener('click', (e) => {
    const btn = e.target.closest('.swatch-btn');
    if (!btn) return;
    state.modalForm.coverGradient = btn.dataset.grad;
    document.getElementById('book-cover-url').value = '';
    updateCoverPreview();
  });

  // Slider de progresso + sincronização com status
  const progInput = document.getElementById('book-progress');
  const statusSelect = document.getElementById('book-status');
  progInput.addEventListener('input', () => {
    document.getElementById('progress-val-label').textContent = progInput.value;
    if (Number(progInput.value) === 100) statusSelect.value = 'read';
    else if (Number(progInput.value) > 0 && statusSelect.value === 'tbr') statusSelect.value = 'reading';
  });
  statusSelect.addEventListener('change', () => {
    if (statusSelect.value === 'read') {
      progInput.value = 100;
      document.getElementById('progress-val-label').textContent = '100';
      if (!document.getElementById('book-read-month').value) {
        document.getElementById('book-read-month').value = String(new Date().getMonth() + 1);
      }
    } else if (statusSelect.value === 'tbr') {
      progInput.value = 0;
      document.getElementById('progress-val-label').textContent = '0';
    }
  });

  // Spice picker (0 a 5)
  const spicePicker = document.getElementById('spice-picker');
  spicePicker.innerHTML = [1, 2, 3, 4, 5].map(n =>
    `<button type="button" class="spice-pick-btn" data-spice-pick="${n}" title="Spice ${n}/5">🌶️</button>`
  ).join('') + `<button type="button" class="mini-btn" data-spice-pick="0" title="Sem spice">0</button>`;

  spicePicker.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-spice-pick]');
    if (!btn) return;
    setSpicePicker(Number(btn.dataset.spicePick));
  });

  // Tropes customizadas
  const addTrope = () => {
    const inp = document.getElementById('custom-trope-input');
    const val = inp.value.trim().toLowerCase();
    if (val && !state.modalForm.tropes.includes(val)) {
      state.modalForm.tropes.push(val);
      renderModalTags();
    }
    inp.value = '';
  };
  document.getElementById('add-trope-btn').addEventListener('click', addTrope);
  document.getElementById('custom-trope-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); addTrope(); }
  });

  // Gatilhos customizados
  const addTrigger = () => {
    const inp = document.getElementById('custom-trigger-input');
    const val = inp.value.trim().toLowerCase();
    if (val && !state.modalForm.triggers.includes(val)) {
      state.modalForm.triggers.push(val);
      renderModalTags();
    }
    inp.value = '';
  };
  document.getElementById('add-trigger-btn').addEventListener('click', addTrigger);
  document.getElementById('custom-trigger-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); addTrigger(); }
  });

  // Excluir livro
  document.getElementById('delete-book-btn').addEventListener('click', () => {
    const id = document.getElementById('book-id').value;
    if (!id) return;
    if (!confirm('Tem certeza que deseja excluir este livro da sua estante?')) return;
    state.books = state.books.filter(b => b.id !== id);
    Storage.saveBooks(state.books);
    closeModal();
    renderAll();
    showToast('Livro removido da estante.');
  });

  // Salvar livro
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const id = document.getElementById('book-id').value;
    const bookData = Storage.normalizeBook({
      id: id || undefined,
      title: document.getElementById('book-title').value,
      author: document.getElementById('book-author').value,
      genre: document.getElementById('book-genre').value,
      format: document.getElementById('book-format').value,
      status: document.getElementById('book-status').value,
      progress: Number(document.getElementById('book-progress').value),
      readMonth: document.getElementById('book-read-month').value,
      readYear: document.getElementById('book-read-year').value,
      spice: Number(document.getElementById('book-spice').value),
      rating: Number(document.getElementById('book-rating').value),
      favorite: document.getElementById('book-favorite').checked,
      tropes: [...state.modalForm.tropes],
      triggers: [...state.modalForm.triggers],
      notes: document.getElementById('book-notes').value.trim(),
      coverUrl: document.getElementById('book-cover-url').value.trim(),
      coverGradient: state.modalForm.coverGradient,
      series: document.getElementById('book-series').value.trim(),
      seriesNumber: document.getElementById('book-series-number').value,
      seriesStatus: document.getElementById('book-series-status').value,
      updatedAt: Date.now()
    });

    if (id) {
      const idx = state.books.findIndex(b => b.id === id);
      if (idx !== -1) state.books[idx] = bookData;
      showToast('Livro atualizado!');
    } else {
      state.books.unshift(bookData);
      showToast('Livro adicionado à estante!');
    }

    Storage.saveBooks(state.books);
    closeModal();
    renderAll();
  });
}

function openBookModal(book) {
  const modal = document.getElementById('book-modal');
  const isEdit = Boolean(book);

  document.getElementById('modal-title').textContent = isEdit ? 'Editar Livro' : 'Novo Livro';
  document.getElementById('delete-book-btn').classList.toggle('hidden', !isEdit);

  document.getElementById('book-id').value = isEdit ? book.id : '';
  document.getElementById('book-title').value = isEdit ? book.title : '';
  document.getElementById('book-author').value = isEdit ? book.author : '';
  document.getElementById('book-genre').value = isEdit ? book.genre : '';
  document.getElementById('book-format').value = isEdit ? book.format : 'Kindle';
  document.getElementById('book-status').value = isEdit ? book.status : 'tbr';
  document.getElementById('book-progress').value = isEdit ? book.progress : 0;
  document.getElementById('progress-val-label').textContent = isEdit ? book.progress : 0;
  document.getElementById('book-read-month').value = isEdit && book.readMonth ? String(book.readMonth) : '';
  document.getElementById('book-read-year').value = isEdit && book.readYear ? book.readYear : CURRENT_YEAR;
  document.getElementById('book-rating').value = isEdit ? book.rating : 0;
  document.getElementById('book-favorite').checked = isEdit ? book.favorite : false;
  document.getElementById('book-notes').value = isEdit ? book.notes : '';
  document.getElementById('book-cover-url').value = isEdit ? book.coverUrl : '';
  document.getElementById('book-series').value = isEdit ? (book.series || '') : '';
  document.getElementById('book-series-number').value = isEdit && book.seriesNumber !== '' ? book.seriesNumber : '';
  document.getElementById('book-series-status').value = isEdit ? (book.seriesStatus || '') : '';

  // Atualiza sugestões de séries existentes
  const seriesDatalist = document.getElementById('series-suggestions');
  if (seriesDatalist) {
    const existingSeries = Array.from(new Set(state.books.map(b => b.series).filter(Boolean))).sort();
    seriesDatalist.innerHTML = existingSeries.map(s => `<option value="${escapeHtml(s)}"></option>`).join('');
  }

  // Limpa busca automática anterior
  const lookupInput = document.getElementById('book-lookup-input');
  const lookupResults = document.getElementById('book-lookup-results');
  const lookupStatus = document.getElementById('book-lookup-status');
  if (lookupInput) lookupInput.value = '';
  if (lookupResults) { lookupResults.innerHTML = ''; lookupResults.classList.add('hidden'); }
  if (lookupStatus) { lookupStatus.textContent = ''; lookupStatus.classList.add('hidden'); }

  state.modalForm.tropes = isEdit ? [...(book.tropes || [])] : [];
  state.modalForm.triggers = isEdit ? [...(book.triggers || [])] : [];
  state.modalForm.coverGradient = isEdit ? (book.coverGradient || 'crimson-night') : 'crimson-night';

  setSpicePicker(isEdit ? (book.spice || 0) : 0);
  renderModalTags();
  updateCoverPreview();

  modal.classList.remove('hidden');
  document.getElementById('book-title').focus();
}

async function searchOnlineBooks(query) {
  const statusEl = document.getElementById('book-lookup-status');
  const resultsEl = document.getElementById('book-lookup-results');
  if (!query) {
    statusEl.textContent = 'Digite um título ou ISBN para buscar.';
    statusEl.classList.remove('hidden');
    return;
  }

  statusEl.textContent = 'Buscando capas e dados...';
  statusEl.classList.remove('hidden');
  resultsEl.innerHTML = '';
  resultsEl.classList.add('hidden');

  let items = [];
  const isIsbn = /^[0-9\-xX]{10,17}$/.test(query.replace(/\s+/g, ''));

  // 1. Tenta Google Books API
  try {
    const qParam = isIsbn ? `isbn:${encodeURIComponent(query.replace(/[-\s]/g, ''))}` : encodeURIComponent(query);
    const res = await fetch(`https://www.googleapis.com/books/v1/volumes?q=${qParam}&maxResults=4`);
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.items)) {
        items = data.items.map(it => {
          const info = it.volumeInfo || {};
          let thumb = (info.imageLinks && (info.imageLinks.thumbnail || info.imageLinks.smallThumbnail)) || '';
          if (thumb) thumb = thumb.replace(/^http:/, 'https:').replace('&edge=curl', '');
          return {
            title: info.title || '',
            author: (info.authors && info.authors[0]) || '',
            genre: (info.categories && info.categories[0]) || '',
            coverUrl: thumb
          };
        }).filter(x => x.title);
      }
    }
  } catch (err) {
    console.warn('Google Books indisponível, tentando Open Library:', err);
  }

  // 2. Fallback para Open Library se não retornou resultados
  if (!items.length) {
    try {
      const res = await fetch(`https://openlibrary.org/search.json?q=${encodeURIComponent(query)}&limit=4`);
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.docs)) {
          items = data.docs.map(doc => ({
            title: doc.title || '',
            author: (doc.author_name && doc.author_name[0]) || '',
            genre: (doc.subject && doc.subject[0]) || '',
            coverUrl: doc.cover_i ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-L.jpg` : ''
          })).filter(x => x.title);
        }
      }
    } catch (err) {
      console.warn('Open Library erro:', err);
    }
  }

  if (!items.length) {
    statusEl.textContent = 'Nenhum resultado encontrado. Tente outro termo ou preencha manualmente.';
    return;
  }

  statusEl.textContent = `Encontrei ${items.length} opção(ões) — clique em uma para preencher automaticamente:`;
  resultsEl.innerHTML = items.map((it, idx) => `
    <button type="button" class="lookup-item" data-lookup-idx="${idx}">
      ${it.coverUrl ? `<img class="lookup-thumb" src="${escapeHtml(it.coverUrl)}" alt="" referrerpolicy="no-referrer" />` : `<div class="lookup-thumb"></div>`}
      <div class="lookup-info">
        <span class="lookup-title">${escapeHtml(it.title)}</span>
        <span class="lookup-author">${escapeHtml(it.author || 'Autor desconhecido')}</span>
      </div>
    </button>
  `).join('');
  resultsEl.classList.remove('hidden');

  resultsEl.querySelectorAll('[data-lookup-idx]').forEach(btn => {
    btn.addEventListener('click', () => {
      const chosen = items[Number(btn.dataset.lookupIdx)];
      if (!chosen) return;
      if (chosen.title) document.getElementById('book-title').value = chosen.title;
      if (chosen.author) document.getElementById('book-author').value = chosen.author;
      if (chosen.genre) document.getElementById('book-genre').value = chosen.genre;
      if (chosen.coverUrl) document.getElementById('book-cover-url').value = chosen.coverUrl;
      updateCoverPreview();
      resultsEl.classList.add('hidden');
      statusEl.textContent = `Dados de "${chosen.title}" preenchidos!`;
      showToast('Capa e dados preenchidos automaticamente! ✨');
    });
  });
}

function setSpicePicker(val) {
  document.getElementById('book-spice').value = val;
  document.querySelectorAll('#spice-picker .spice-pick-btn').forEach(btn => {
    const n = Number(btn.dataset.spicePick);
    btn.classList.toggle('active', n <= val && val > 0);
  });
}

function updateCoverPreview() {
  const preview = document.getElementById('cover-preview');
  const url = document.getElementById('book-cover-url').value.trim();
  const title = document.getElementById('book-title').value.trim() || 'Sem Título';
  const author = document.getElementById('book-author').value.trim() || 'Autor(a)';

  document.getElementById('cover-preview-title').textContent = title;
  document.getElementById('cover-preview-author').textContent = author;

  if (url) {
    preview.classList.add('has-img');
    preview.style.backgroundImage = `url("${url.replace(/"/g, '\\"')}")`;
  } else {
    preview.classList.remove('has-img');
    preview.style.backgroundImage = getGradientCss(state.modalForm.coverGradient);
  }

  document.querySelectorAll('#gradient-swatches .swatch-btn').forEach(btn => {
    btn.classList.toggle('active', !url && btn.dataset.grad === state.modalForm.coverGradient);
  });
}

function renderModalTags() {
  // Tropes selecionadas
  const selTropes = document.getElementById('selected-tropes');
  selTropes.innerHTML = state.modalForm.tropes.map(t =>
    `<span class="selected-tag">${escapeHtml(t)} <button type="button" data-rm-trope="${escapeHtml(t)}">×</button></span>`
  ).join('');
  selTropes.querySelectorAll('[data-rm-trope]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.modalForm.tropes = state.modalForm.tropes.filter(x => x !== btn.dataset.rmTrope);
      renderModalTags();
    });
  });

  // Sugestões de tropes
  const sugTropes = document.getElementById('suggested-tropes');
  sugTropes.innerHTML = DEFAULT_TROPES
    .filter(t => !state.modalForm.tropes.includes(t))
    .map(t => `<button type="button" class="suggest-pill" data-add-sug-trope="${escapeHtml(t)}">+ ${escapeHtml(t)}</button>`)
    .join('');
  sugTropes.querySelectorAll('[data-add-sug-trope]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.modalForm.tropes.push(btn.dataset.addSugTrope);
      renderModalTags();
    });
  });

  // Gatilhos selecionados
  const selTriggers = document.getElementById('selected-triggers');
  selTriggers.innerHTML = state.modalForm.triggers.map(tr =>
    `<span class="selected-tag is-trigger">${escapeHtml(tr)} <button type="button" data-rm-trigger="${escapeHtml(tr)}">×</button></span>`
  ).join('');
  selTriggers.querySelectorAll('[data-rm-trigger]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.modalForm.triggers = state.modalForm.triggers.filter(x => x !== btn.dataset.rmTrigger);
      renderModalTags();
    });
  });

  // Sugestões de gatilhos
  const sugTriggers = document.getElementById('suggested-triggers');
  sugTriggers.innerHTML = DEFAULT_TRIGGERS
    .filter(tr => !state.modalForm.triggers.includes(tr))
    .map(tr => `<button type="button" class="suggest-pill" data-add-sug-trigger="${escapeHtml(tr)}">+ ${escapeHtml(tr)}</button>`)
    .join('');
  sugTriggers.querySelectorAll('[data-add-sug-trigger]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.modalForm.triggers.push(btn.dataset.addSugTrigger);
      renderModalTags();
    });
  });
}

// ==================== MODAL BACKUP JSON ====================
function setupBackupModalEvents() {
  const modal = document.getElementById('backup-modal');
  const close = () => modal.classList.add('hidden');

  document.getElementById('btn-backup').addEventListener('click', () => modal.classList.remove('hidden'));
  document.getElementById('close-backup-modal').addEventListener('click', close);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) close();
  });

  document.getElementById('export-json-btn').addEventListener('click', () => {
    Storage.exportJSON(state.books);
    showToast('Backup JSON exportado!');
  });

  document.getElementById('import-json-input').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const imported = Storage.parseImportedJSON(ev.target.result);
        state.books = imported;
        Storage.saveBooks(state.books);
        close();
        renderAll();
        showToast(`${imported.length} livros importados com sucesso!`);
      } catch (err) {
        showToast('Arquivo JSON inválido.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  });

  document.getElementById('restore-demo-btn').addEventListener('click', () => {
    if (!confirm('Isso substituirá sua lista atual pelos 69 livros importados do Bookmory. Continuar?')) return;
    state.books = DEMO_BOOKS.map(b => ({ ...b }));
    Storage.saveBooks(state.books);
    close();
    renderAll();
    showToast('Estante do Bookmory restaurada!');
  });
}

// ==================== TOAST ====================
let toastTimer = null;
function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 2800);
}

// ==================== LIVRINHOS COM CAPAS REAIS, ESTRELINHAS E OBJETOS DAS HISTÓRIAS ====================
const FallingBooks = {
  canvas: null,
  ctx: null,
  books: [],
  stars: [],
  storyItems: [],
  coverImages: [], // { img, loaded, color }
  palette: ['#c92a55', '#3b82a6', '#d99b4e', '#4c8c72', '#9c4e7e'],
  storySymbols: ['🐉', '👑', '🗡️', '🌹', '🌙', '🎸', '🧪', '🎭', '☕', '🪶', '🦋', '🔮'],
  rafId: null,
  paused: false,

  setPaused(isPaused) {
    this.paused = isPaused;
    if (isPaused) {
      if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
      if (this.ctx && this.canvas) {
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      }
    } else if (!this.rafId && this.canvas && this.ctx) {
      const loop = () => {
        if (this.paused) return;
        this.draw();
        this.rafId = requestAnimationFrame(loop);
      };
      this.rafId = requestAnimationFrame(loop);
    }
  },

  extractBookVisuals(books) {
    const gradColorMap = {
      'crimson-night': '#b8254e',
      'espresso-gold': '#a86c44',
      'mocha-wine': '#99404b',
      'dark-velvet': '#854c7a',
      'roast-obsidian': '#8a5d47',
      'midnight-steel': '#556f96'
    };

    // Pré-carrega miniaturas das capas reais (embaralhadas para variedade)
    const list = (books || []).slice();
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }

    const visuals = [];
    const seenUrls = new Set();

    list.forEach((b, idx) => {
      const fallbackColor = (b.coverGradient && gradColorMap[b.coverGradient]) || this.palette[idx % this.palette.length];
      if (b.coverUrl && !seenUrls.has(b.coverUrl)) {
        seenUrls.add(b.coverUrl);
        const entry = { img: new Image(), loaded: false, color: fallbackColor };
        entry.img.referrerPolicy = 'no-referrer';
        entry.img.onload = () => { entry.loaded = true; };
        entry.img.onerror = () => { entry.loaded = false; };
        entry.img.src = b.coverUrl;
        visuals.push(entry);
      } else {
        visuals.push({ img: null, loaded: false, color: fallbackColor });
      }
    });

    return visuals.length
      ? visuals
      : this.palette.map(c => ({ img: null, loaded: false, color: c }));
  },

  extractStorySymbols(books) {
    const symbols = new Set(['🌙', '☕']);
    (books || []).forEach(b => {
      const text = `${b.title || ''} ${b.genre || ''} ${(b.tropes || []).join(' ')}`.toLowerCase();
      if (/quarta asa|chama de ferro|tempestade|dragons|threshing/.test(text)) symbols.add('🐉');
      if (/príncipe|rei|rainha|corte de|fae|coroa/.test(text)) symbols.add('👑');
      if (/espada|fúria|chamas|kaigen|revenge|cutelo/.test(text)) symbols.add('🗡️');
      if (/corte de espinhos|dark romance|de joelhos|no jogo/.test(text)) symbols.add('🌹');
      if (/guy she was interested|pink heart|scramblues/.test(text)) symbols.add('🎸');
      if (/alchemised|hipótese|razão|teoricamente/.test(text)) symbols.add('🧪');
      if (/tokyo ghoul|lights out|vilões|mindf/.test(text)) symbols.add('🎭');
      if (/ceifador|nuvem|timbre|gleanings/.test(text)) symbols.add('🪶');
      if (/coven|bright haven|magic/.test(text)) symbols.add('🔮');
      if (/evelyn hugo|verão|delilah|astrid|loucos/.test(text)) symbols.add('🦋');
    });
    return Array.from(symbols);
  },

  updatePalette(books) {
    this.coverImages = this.extractBookVisuals(books);
    this.storySymbols = this.extractStorySymbols(books);
    this.books.forEach((p, idx) => {
      p.visualIndex = idx % this.coverImages.length;
    });
    this.storyItems.forEach((it, idx) => {
      it.symbol = this.storySymbols[idx % this.storySymbols.length];
    });
  },

  init(books) {
    this.canvas = document.getElementById('falling-books-canvas');
    if (!this.canvas) return;
    this.ctx = this.canvas.getContext('2d');
    if (!this.ctx) return;

    this.coverImages = this.extractBookVisuals(books);
    this.storySymbols = this.extractStorySymbols(books);

    const resize = () => {
      this.canvas.width = window.innerWidth;
      this.canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    // Mais livros caindo + estrelinhas + objetos temáticos das histórias
    const bookCount = Math.min(54, Math.max(28, Math.floor(window.innerWidth / 28)));
    const starCount = Math.min(44, Math.max(24, Math.floor(window.innerWidth / 34)));
    const itemCount = Math.min(20, Math.max(10, Math.floor(window.innerWidth / 72)));

    this.books = Array.from({ length: bookCount }, (_, i) => this.createBook(i, true));
    this.stars = Array.from({ length: starCount }, () => this.createStar(true));
    this.storyItems = Array.from({ length: itemCount }, (_, i) => this.createStoryItem(i, true));

    if (this.rafId) cancelAnimationFrame(this.rafId);
    const loop = () => {
      if (this.paused) return;
      this.draw();
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  },

  createBook(index, randomY = false) {
    const w = 22 + Math.random() * 14;
    const h = w * 1.48;
    const cw = this.canvas ? this.canvas.width : 1200;
    const ch = this.canvas ? this.canvas.height : 800;
    return {
      x: Math.random() * cw,
      y: randomY ? Math.random() * ch : -45 - Math.random() * 90,
      w,
      h,
      speedY: 0.45 + Math.random() * 0.72,
      swayAmp: 0.22 + Math.random() * 0.48,
      swayPhase: Math.random() * Math.PI * 2,
      swaySpeed: 0.009 + Math.random() * 0.013,
      angle: (Math.random() - 0.5) * 0.65,
      rotSpeed: (Math.random() - 0.5) * 0.009,
      opacity: 0.55 + Math.random() * 0.3,
      visualIndex: index % Math.max(1, this.coverImages.length)
    };
  },

  createStar(randomY = false) {
    const cw = this.canvas ? this.canvas.width : 1200;
    const ch = this.canvas ? this.canvas.height : 800;
    return {
      x: Math.random() * cw,
      y: randomY ? Math.random() * ch : -15 - Math.random() * 60,
      r: 3 + Math.random() * 4.5,
      speedY: 0.32 + Math.random() * 0.62,
      swayAmp: 0.15 + Math.random() * 0.35,
      swayPhase: Math.random() * Math.PI * 2,
      swaySpeed: 0.012 + Math.random() * 0.018,
      twinklePhase: Math.random() * Math.PI * 2,
      twinkleSpeed: 0.04 + Math.random() * 0.05,
      angle: Math.random() * Math.PI,
      rotSpeed: (Math.random() - 0.5) * 0.015
    };
  },

  createStoryItem(index, randomY = false) {
    const cw = this.canvas ? this.canvas.width : 1200;
    const ch = this.canvas ? this.canvas.height : 800;
    return {
      x: Math.random() * cw,
      y: randomY ? Math.random() * ch : -30 - Math.random() * 80,
      size: 16 + Math.random() * 9,
      speedY: 0.38 + Math.random() * 0.58,
      swayAmp: 0.25 + Math.random() * 0.5,
      swayPhase: Math.random() * Math.PI * 2,
      swaySpeed: 0.01 + Math.random() * 0.014,
      angle: (Math.random() - 0.5) * 0.5,
      rotSpeed: (Math.random() - 0.5) * 0.01,
      opacity: 0.45 + Math.random() * 0.28,
      symbol: this.storySymbols[index % Math.max(1, this.storySymbols.length)]
    };
  },

  drawRoundedRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  },

  drawFourPointStar(ctx, r) {
    const inner = r * 0.32;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const rad = i % 2 === 0 ? r : inner;
      const a = (i * Math.PI) / 4;
      const px = Math.cos(a) * rad;
      const py = Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  },

  draw() {
    const { ctx, canvas } = this;
    if (!ctx || !canvas) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const isLight = document.documentElement.getAttribute('data-theme') === 'light';

    // 1. Estrelinhas brilhantes caindo
    for (let i = 0; i < this.stars.length; i++) {
      const s = this.stars[i];
      s.y += s.speedY;
      s.swayPhase += s.swaySpeed;
      s.x += Math.sin(s.swayPhase) * s.swayAmp;
      s.twinklePhase += s.twinkleSpeed;
      s.angle += s.rotSpeed;

      if (s.y > canvas.height + 20) {
        this.stars[i] = this.createStar(false);
        continue;
      }

      const alpha = (0.35 + 0.48 * (0.5 + 0.5 * Math.sin(s.twinklePhase)));
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.angle);
      ctx.globalAlpha = isLight ? alpha * 0.85 : alpha;
      ctx.fillStyle = isLight ? '#b87624' : '#ffe39e';
      this.drawFourPointStar(ctx, s.r);
      ctx.fill();
      ctx.restore();
    }

    // 2. Objetos temáticos das histórias (dragão, coroa, adaga, rosa, guitarra, poção, máscara...)
    for (let i = 0; i < this.storyItems.length; i++) {
      const it = this.storyItems[i];
      it.y += it.speedY;
      it.swayPhase += it.swaySpeed;
      it.x += Math.sin(it.swayPhase) * it.swayAmp;
      it.angle += it.rotSpeed;

      if (it.y > canvas.height + 30) {
        this.storyItems[i] = this.createStoryItem(i, false);
        continue;
      }

      ctx.save();
      ctx.translate(it.x, it.y);
      ctx.rotate(it.angle);
      ctx.globalAlpha = isLight ? it.opacity * 0.82 : it.opacity;
      ctx.font = `${Math.round(it.size)}px "Segoe UI Emoji", "Apple Color Emoji", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(it.symbol, 0, 0);
      ctx.restore();
    }

    // 3. Livrinhos em miniatura com as CAPAS REAIS dos livros cadastrados
    for (let i = 0; i < this.books.length; i++) {
      const p = this.books[i];
      p.y += p.speedY;
      p.swayPhase += p.swaySpeed;
      p.x += Math.sin(p.swayPhase) * p.swayAmp;
      p.angle += p.rotSpeed;

      if (p.y > canvas.height + 55) {
        this.books[i] = this.createBook(i + Math.floor(Math.random() * 17), false);
        continue;
      }

      const visual = this.coverImages[p.visualIndex % Math.max(1, this.coverImages.length)] || { loaded: false, color: '#a81c42' };

      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      ctx.globalAlpha = isLight ? p.opacity * 0.85 : p.opacity;

      const hw = p.w / 2;
      const hh = p.h / 2;

      // Sombra suave do livrinho
      ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
      ctx.shadowBlur = 5;
      ctx.shadowOffsetY = 2;

      // Recorte arredondado do livro
      this.drawRoundedRect(ctx, -hw, -hh, p.w, p.h, 3);
      ctx.fillStyle = visual.color;
      ctx.fill();

      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;

      if (visual.loaded && visual.img) {
        ctx.save();
        this.drawRoundedRect(ctx, -hw, -hh, p.w - 2, p.h, 2.5);
        ctx.clip();
        ctx.drawImage(visual.img, -hw, -hh, p.w - 2, p.h);
        // Lombada sutil por cima da capa à esquerda
        ctx.fillStyle = 'rgba(0, 0, 0, 0.26)';
        ctx.fillRect(-hw, -hh, p.w * 0.14, p.h);
        ctx.restore();
      } else {
        // Fallback colorido caso a imagem ainda esteja carregando
        ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
        ctx.fillRect(-hw, -hh, p.w * 0.22, p.h);
        ctx.fillStyle = 'rgba(255, 236, 184, 0.72)';
        ctx.fillRect(-hw + p.w * 0.34, -hh + p.h * 0.28, p.w * 0.42, 1.5);
      }

      // Páginas em creme na borda direita
      ctx.fillStyle = '#f7ecdc';
      ctx.fillRect(hw - 2.4, -hh + 1.5, 2.2, p.h - 3);

      // Contorno sutil
      this.drawRoundedRect(ctx, -hw, -hh, p.w, p.h, 3);
      ctx.strokeStyle = 'rgba(245, 232, 214, 0.35)';
      ctx.lineWidth = 0.8;
      ctx.stroke();

      ctx.restore();
    }
  }
};
