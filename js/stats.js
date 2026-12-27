// Cálculo e renderização da página de Estatísticas (Resumo Visual)

const StatsView = {
  render(books, selectedYear) {
    const yearSelect = document.getElementById('stats-year-select');
    const currentYear = new Date().getFullYear();

    // Coleta anos disponíveis
    const yearsSet = new Set([currentYear]);
    books.forEach(b => {
      if (b.readYear) yearsSet.add(Number(b.readYear));
    });
    const years = Array.from(yearsSet).sort((a, b) => b - a);

    // Atualiza opções do seletor se necessário
    const desiredYear = selectedYear || String(currentYear);
    yearSelect.innerHTML =
      `<option value="all"${desiredYear === 'all' ? ' selected' : ''}>Todos os anos</option>` +
      years.map(y => `<option value="${y}"${String(y) === String(desiredYear) ? ' selected' : ''}>${y}</option>`).join('');

    const isAllYears = desiredYear === 'all';
    const yearNum = Number(desiredYear);

    const readBooks = books.filter(b => {
      if (b.status !== 'read') return false;
      if (isAllYears) return true;
      return Number(b.readYear) === yearNum;
    });

    const readingNow = books.filter(b => b.status === 'reading');
    const tbrBooks = books.filter(b => b.status === 'tbr');
    const favBooks = books.filter(b => b.favorite);

    const spicePool = readBooks.length ? readBooks : books;
    const avgSpice = spicePool.length
      ? (spicePool.reduce((acc, b) => acc + (b.spice || 0), 0) / spicePool.length).toFixed(1)
      : '0.0';

    const ratedRead = readBooks.filter(b => b.rating > 0);
    const avgRating = ratedRead.length
      ? (ratedRead.reduce((acc, b) => acc + b.rating, 0) / ratedRead.length).toFixed(1)
      : '—';

    // 1. KPIs
    document.getElementById('kpi-grid').innerHTML = `
      <div class="kpi-card kpi-highlight">
        <span class="kpi-label">${isAllYears ? 'Total Lidos' : `Lidos em ${yearNum}`}</span>
        <span class="kpi-value">${readBooks.length}</span>
        <span class="kpi-sub">Nota média: ★ ${avgRating}</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">Lendo Agora</span>
        <span class="kpi-value">${readingNow.length}</span>
        <span class="kpi-sub">leituras em andamento</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">Fila (TBR)</span>
        <span class="kpi-value">${tbrBooks.length}</span>
        <span class="kpi-sub">aguardando na estante</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">Média de Spice</span>
        <span class="kpi-value">${avgSpice} <span style="font-size:22px">🌶️</span></span>
        <span class="kpi-sub">escala de 0 a 5</span>
      </div>
      <div class="kpi-card">
        <span class="kpi-label">Favoritos</span>
        <span class="kpi-value">${favBooks.length} <span style="font-size:20px">❤️</span></span>
        <span class="kpi-sub">de ${books.length} catalogados</span>
      </div>
    `;

    // 2. Gráfico mensal (Jan–Dez)
    const monthlyCounts = Array(12).fill(0);
    readBooks.forEach(b => {
      const m = Number(b.readMonth);
      if (m >= 1 && m <= 12) monthlyCounts[m - 1]++;
    });
    const maxMonth = Math.max(1, ...monthlyCounts);

    document.getElementById('stats-monthly-total').textContent =
      `${readBooks.length} ${readBooks.length === 1 ? 'livro' : 'livros'}`;

    document.getElementById('monthly-chart').innerHTML = monthlyCounts.map((count, idx) => {
      const pct = count === 0 ? 0 : Math.max(8, Math.round((count / maxMonth) * 100));
      return `
        <div class="month-col" title="${MONTHS_PT[idx]}: ${count} livro(s)">
          <span class="month-val">${count > 0 ? count : ''}</span>
          <div class="month-bar-track">
            <div class="month-bar-fill" style="height: ${pct}%"></div>
          </div>
          <span class="month-label">${MONTHS_PT[idx]}</span>
        </div>
      `;
    }).join('');

    // 3. Gêneros mais lidos
    const genrePool = readBooks.length ? readBooks : books;
    const genreMap = {};
    genrePool.forEach(b => {
      const g = b.genre || 'Sem gênero';
      genreMap[g] = (genreMap[g] || 0) + 1;
    });
    const topGenres = Object.entries(genreMap)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);

    this.renderRankList('stats-genres', topGenres, (name, count, max) => {
      const pct = Math.round((count / genrePool.length) * 100);
      return {
        name,
        meta: `${count} (${pct}%)`,
        width: Math.round((count / max) * 100)
      };
    });

    // 4. Autores favoritos
    const authorMap = {};
    genrePool.forEach(b => {
      const a = b.author || 'Desconhecido';
      if (!authorMap[a]) authorMap[a] = { count: 0, ratingSum: 0, ratedCount: 0, favs: 0 };
      authorMap[a].count++;
      if (b.rating > 0) {
        authorMap[a].ratingSum += b.rating;
        authorMap[a].ratedCount++;
      }
      if (b.favorite) authorMap[a].favs++;
    });
    const topAuthors = Object.entries(authorMap)
      .sort((a, b) => {
        if (b[1].count !== a[1].count) return b[1].count - a[1].count;
        const avgB = b[1].ratedCount ? b[1].ratingSum / b[1].ratedCount : 0;
        const avgA = a[1].ratedCount ? a[1].ratingSum / a[1].ratedCount : 0;
        return avgB - avgA;
      })
      .slice(0, 6);

    const maxAuthorCount = topAuthors.length ? topAuthors[0][1].count : 1;
    const authorsEl = document.getElementById('stats-authors');
    if (!topAuthors.length) {
      authorsEl.innerHTML = '<div class="stats-empty">Nenhum livro lido neste período ainda.</div>';
    } else {
      authorsEl.innerHTML = topAuthors.map(([name, info]) => {
        const avg = info.ratedCount ? ` · ★ ${(info.ratingSum / info.ratedCount).toFixed(1)}` : '';
        const width = Math.round((info.count / maxAuthorCount) * 100);
        return `
          <div class="rank-item">
            <div class="rank-top">
              <span class="rank-name">${escapeHtml(name)}</span>
              <span class="rank-meta">${info.count} ${info.count === 1 ? 'livro' : 'livros'}${avg}</span>
            </div>
            <div class="rank-bar-bg"><div class="rank-bar-fill" style="width:${width}%"></div></div>
          </div>
        `;
      }).join('');
    }

    // 5. Tropes mais lidas
    const tropeMap = {};
    books.forEach(b => {
      (b.tropes || []).forEach(t => {
        tropeMap[t] = (tropeMap[t] || 0) + 1;
      });
    });
    const topTropes = Object.entries(tropeMap)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);

    this.renderRankList('stats-tropes', topTropes, (name, count, max) => ({
      name,
      meta: `${count} ${count === 1 ? 'livro' : 'livros'}`,
      width: Math.round((count / max) * 100)
    }));

    // 6. Formatos
    const fmtMap = {};
    books.forEach(b => {
      const f = b.format || 'Kindle';
      fmtMap[f] = (fmtMap[f] || 0) + 1;
    });
    const topFormats = Object.entries(fmtMap).sort((a, b) => b[1] - a[1]);

    this.renderRankList('stats-formats', topFormats, (name, count, max) => {
      const pct = books.length ? Math.round((count / books.length) * 100) : 0;
      return {
        name,
        meta: `${count} (${pct}%)`,
        width: Math.round((count / max) * 100)
      };
    });
  },

  renderRankList(elementId, entries, formatFn) {
    const el = document.getElementById(elementId);
    if (!entries.length) {
      el.innerHTML = '<div class="stats-empty">Ainda sem dados suficientes.</div>';
      return;
    }
    const max = entries[0][1] || 1;
    el.innerHTML = entries.map(([name, count]) => {
      const item = formatFn(name, count, max);
      return `
        <div class="rank-item">
          <div class="rank-top">
            <span class="rank-name">${escapeHtml(item.name)}</span>
            <span class="rank-meta">${escapeHtml(item.meta)}</span>
          </div>
          <div class="rank-bar-bg">
            <div class="rank-bar-fill" style="width:${item.width}%"></div>
          </div>
        </div>
      `;
    }).join('');
  }
};
