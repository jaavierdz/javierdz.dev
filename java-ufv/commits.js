const CONFIG = {
    username: 'jaavierdz',
    repo: 'dam-proyecto',   // Cambia esto por el nombre exacto de tu repositorio público
    perPage: 10                  // 10 commits = 11 peticiones a la API (se guardan en caché de sesión)
};

const container = document.getElementById('commits-container');
const repoLink = document.getElementById('repo-link');

if (repoLink) {
    repoLink.href = `https://github.com/${CONFIG.username}/${CONFIG.repo}`;
    repoLink.textContent = `${CONFIG.username}/${CONFIG.repo}`;
}

async function loadCommits() {
    const cacheKey = `gh_commits_full_${CONFIG.username}_${CONFIG.repo}`;
    const cachedData = sessionStorage.getItem(cacheKey);

    if (cachedData) {
        renderCommits(JSON.parse(cachedData));
        return;
    }

    const listUrl = `https://api.github.com/repos/${CONFIG.username}/${CONFIG.repo}/commits?per_page=${CONFIG.perPage}`;

    try {
        const response = await fetch(listUrl, {
            headers: { 'Accept': 'application/vnd.github.v3+json' }
        });

        if (!response.ok) {
            if (response.status === 404) throw new Error('Repositorio no encontrado o privado.');
            if (response.status === 403) throw new Error('Límite de peticiones de GitHub alcanzado (60/hora).');
            throw new Error(`Error HTTP: ${response.status}`);
        }

        const basicCommits = await response.json();

        // Obtenemos el detalle (archivos y estadísticas) de cada commit en paralelo
        const detailedCommits = await Promise.all(
            basicCommits.map(async (item) => {
                const detailRes = await fetch(item.url, {
                    headers: { 'Accept': 'application/vnd.github.v3+json' }
                });
                return detailRes.ok ? await detailRes.json() : item;
            })
        );

        sessionStorage.setItem(cacheKey, JSON.stringify(detailedCommits));
        renderCommits(detailedCommits);

    } catch (error) {
        container.innerHTML = `<p class="error">No se pudieron cargar los commits: ${escapeHTML(error.message)}</p>`;
    }
}

function renderCommits(commits) {
    if (!commits || commits.length === 0) {
        container.innerHTML = '<p>No hay commits en este repositorio todavía.</p>';
        return;
    }

    container.innerHTML = commits.map((item, index) => {
        const sha = item.sha.substring(0, 7);
        const date = formatDate(item.commit.author.date);
        const url = item.html_url;

        // Separar primera línea (título) del resto (descripción)
        const lines = item.commit.message.split('\n');
        const title = escapeHTML(lines[0]);
        const description = escapeHTML(lines.slice(1).join('\n').trim());

        // Estadísticas totales del commit (+líneas / -líneas)
        const additions = item.stats ? item.stats.additions : 0;
        const deletions = item.stats ? item.stats.deletions : 0;
        const files = item.files || [];

        return `
            <article class="commit-card">
                <div class="commit-header">
                    <span>${date}</span>
                    <div class="commit-meta-right">
                        <span class="stats">
                            <span class="stat-add">+${additions}</span> / 
                            <span class="stat-del">-${deletions}</span>
                        </span>
                        <a href="${url}" target="_blank" rel="noopener" class="commit-sha" title="Ver en GitHub">#${sha}</a>
                    </div>
                </div>

                <div class="commit-title">${title}</div>
                ${description ? `<div class="commit-desc">${description}</div>` : ''}

                ${renderFilesList(files, index === 0)}
            </article>
        `;
    }).join('');
}

function renderFilesList(files, openByDefault) {
    if (!files || files.length === 0) return '';

    const itemsHTML = files.map(file => {
        const badge = getStatusBadge(file.status);
        const icon = getFileIcon(file.filename);
        const fileName = escapeHTML(file.filename);
        return `
            <li class="file-item">
                <div class="file-name-group">
                    ${badge}
                    <span class="file-icon">${icon}</span>
                    <span class="file-path" title="${fileName}">${fileName}</span>
                </div>
                <span class="stats">
                    <span class="stat-add">+${file.additions}</span>
                    <span class="stat-del">-${file.deletions}</span>
                </span>
            </li>
        `;
    }).join('');

    return `
        <details class="files-box" ${openByDefault ? 'open' : ''}>
            <summary>${files.length} ${files.length === 1 ? 'archivo modificado' : 'archivos modificados'}</summary>
            <ul class="file-list">
                ${itemsHTML}
            </ul>
        </details>
    `;
}

function getStatusBadge(status) {
    const map = {
        added: { label: 'A', cls: 'badge-added', title: 'Añadido' },
        modified: { label: 'M', cls: 'badge-modified', title: 'Modificado' },
        removed: { label: 'D', cls: 'badge-removed', title: 'Eliminado' },
        renamed: { label: 'R', cls: 'badge-renamed', title: 'Renombrado' }
    };
    const info = map[status] || { label: 'M', cls: 'badge-modified', title: status };
    return `<span class="badge ${info.cls}" title="${info.title}">${info.label}</span>`;
}

function getFileIcon(filename) {
    const ext = filename.split('.').pop().toLowerCase();
    const baseName = filename.split('/').pop().toLowerCase();

    // Casos especiales por nombre exacto
    if (baseName === 'pom.xml' || baseName === 'build.gradle') {
        return `<svg viewBox="0 0 24 24" width="14" height="14" stroke="#fab387" fill="none" stroke-width="2"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"></path></svg>`;
    }
    if (baseName === '.gitignore') {
        return `<svg viewBox="0 0 24 24" width="14" height="14" stroke="#f38ba8" fill="none" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"></line></svg>`;
    }

    // Mapeo por extensión
    const icons = {
        // Java (taza de café en naranja)
        java: `<svg viewBox="0 0 24 24" width="14" height="14" stroke="#fab387" fill="none" stroke-width="2"><path d="M18 8h1a4 4 0 0 1 0 8h-1"></path><path d="M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8z"></path><line x1="6" y1="1" x2="6" y2="4"></line><line x1="10" y1="1" x2="10" y2="4"></line><line x1="14" y1="1" x2="14" y2="4"></line></svg>`,

        // SQL / Bases de datos (cilindro en azul)
        sql: `<svg viewBox="0 0 24 24" width="14" height="14" stroke="#89b4fa" fill="none" stroke-width="2"><ellipse cx="12" cy="5" rx="9" ry="3"></ellipse><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"></path><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"></path></svg>`,

        // Markdown / Documentación (documento con líneas en celeste)
        md: `<svg viewBox="0 0 24 24" width="14" height="14" stroke="#74c7ec" fill="none" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line></svg>`,

        // XML / HTML (etiquetas de código en amarillo)
        xml: `<svg viewBox="0 0 24 24" width="14" height="14" stroke="#f9e2af" fill="none" stroke-width="2"><polyline points="16 18 22 12 16 6"></polyline><polyline points="8 6 2 12 8 18"></polyline></svg>`,
        html: `<svg viewBox="0 0 24 24" width="14" height="14" stroke="#f9e2af" fill="none" stroke-width="2"><polyline points="16 18 22 12 16 6"></polyline><polyline points="8 6 2 12 8 18"></polyline></svg>`,

        // JSON / Properties (llaves/config en verde)
        json: `<svg viewBox="0 0 24 24" width="14" height="14" stroke="#a6e3a1" fill="none" stroke-width="2"><path d="M8 3H7a2 2 0 0 0-2 2v5a2 2 0 0 1-2 2 2 2 0 0 1 2 2v5c0 1.1.9 2 2 2h1"></path><path d="M16 21h1a2 2 0 0 0 2-2v-5c0-1.1.9-2 2-2a2 2 0 0 1-2-2V5a2 2 0 0 0-2-2h-1"></path></svg>`,
        properties: `<svg viewBox="0 0 24 24" width="14" height="14" stroke="#a6e3a1" fill="none" stroke-width="2"><circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path></svg>`,

        // Archivos de texto / CSV
        txt: `<svg viewBox="0 0 24 24" width="14" height="14" stroke="#a6adc8" fill="none" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline></svg>`,
        csv: `<svg viewBox="0 0 24 24" width="14" height="14" stroke="#a6adc8" fill="none" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline></svg>`
    };

    // Icono genérico por defecto (.iml, .jar, etc.)
    const defaultIcon = `<svg viewBox="0 0 24 24" width="14" height="14" stroke="#6c7086" fill="none" stroke-width="2"><path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"></path><polyline points="13 2 13 9 20 9"></polyline></svg>`;

    return icons[ext] || defaultIcon;
}

function formatDate(isoString) {
    return new Intl.DateTimeFormat('es-ES', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    }).format(new Date(isoString));
}

function escapeHTML(str) {
    return str.replace(/[&<>'"]/g, tag => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        "'": '&#39;',
        '"': '&quot;'
    }[tag]));
}

loadCommits();