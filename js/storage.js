// Persistência local (LocalStorage), Backup JSON e compressão de capas

const STORAGE_KEY = 'nocturne_books_v2_real';

const Storage = {
  loadBooks() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const seeded = DEMO_BOOKS.map(b => ({ ...b }));
        this.saveBooks(seeded);
        return seeded;
      }
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return DEMO_BOOKS.map(b => ({ ...b }));
      // Preenche automaticamente dados de série/saga se ainda não existirem no cache local
      const demoById = new Map(DEMO_BOOKS.map(d => [d.id, d]));
      let backfilled = false;
      const normalized = parsed.map(item => {
        const b = this.normalizeBook(item);
        if (!b.series && demoById.has(b.id)) {
          const ref = demoById.get(b.id);
          if (ref.series) {
            b.series = ref.series;
            b.seriesNumber = ref.seriesNumber;
            b.seriesStatus = ref.seriesStatus;
            backfilled = true;
          }
        }
        return b;
      });
      if (backfilled) this.saveBooks(normalized);
      return normalized;
    } catch (err) {
      console.error('Erro ao carregar livros:', err);
      return DEMO_BOOKS.map(b => ({ ...b }));
    }
  },

  saveBooks(books) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(books));
      return true;
    } catch (err) {
      console.error('Erro ao salvar livros no LocalStorage:', err);
      return false;
    }
  },

  normalizeBook(b) {
    return {
      id: b.id || 'bk-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
      title: String(b.title || 'Sem título').trim(),
      author: String(b.author || 'Autor desconhecido').trim(),
      genre: String(b.genre || 'Geral').trim(),
      format: b.format || 'Kindle',
      status: ['tbr', 'reading', 'read'].includes(b.status) ? b.status : 'tbr',
      progress: Math.max(0, Math.min(100, Number(b.progress) || 0)),
      spice: Math.max(0, Math.min(5, Number(b.spice) || 0)),
      rating: Math.max(0, Math.min(5, Number(b.rating) || 0)),
      favorite: Boolean(b.favorite),
      readMonth: b.readMonth ? Number(b.readMonth) : '',
      readYear: b.readYear ? Number(b.readYear) : new Date().getFullYear(),
      tropes: Array.isArray(b.tropes) ? b.tropes.map(t => String(t).trim().toLowerCase()).filter(Boolean) : [],
      triggers: Array.isArray(b.triggers) ? b.triggers.map(t => String(t).trim().toLowerCase()).filter(Boolean) : [],
      notes: String(b.notes || ''),
      coverUrl: String(b.coverUrl || ''),
      coverGradient: b.coverGradient || 'crimson-night',
      series: String(b.series || '').trim(),
      seriesNumber: b.seriesNumber !== '' && b.seriesNumber !== undefined && b.seriesNumber !== null ? Number(b.seriesNumber) : '',
      seriesStatus: ['complete', 'ongoing'].includes(b.seriesStatus) ? b.seriesStatus : '',
      updatedAt: Number(b.updatedAt) || Date.now()
    };
  },

  exportJSON(books) {
    const payload = {
      app: 'Livraria Secreta',
      version: 1,
      exportedAt: new Date().toISOString(),
      books
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const dateStr = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `livraria-secreta-${dateStr}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },

  parseImportedJSON(text) {
    const parsed = JSON.parse(text);
    const list = Array.isArray(parsed) ? parsed : parsed.books;
    if (!Array.isArray(list)) {
      throw new Error('Formato de arquivo inválido.');
    }
    return list.map(this.normalizeBook);
  },

  compressCoverImage(file, maxWidth = 360) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Falha ao ler imagem.'));
      reader.onload = (e) => {
        const img = new Image();
        img.onerror = () => reject(new Error('Imagem inválida.'));
        img.onload = () => {
          const scale = Math.min(1, maxWidth / img.width);
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.82));
        };
        img.src = e.target.result;
      };
      reader.readAsDataURL(file);
    });
  }
};
