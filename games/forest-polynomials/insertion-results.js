// Keep the complete list of pairs (w, p) separate from the distinct
// forests. Several different legal words can be readings of the same G.
window.mountInsertionResults = function mountInsertionResults(root, ui, catalogue, selected, practice) {
    'use strict';
    const { sources, rows, groups } = catalogue;
    const { i, forest, draw, button, format } = ui;
    const groupFor = new Map(groups.map((group, index) => [group.key, index]));
    const kept = row => row.source.status.legal && row.status.legal;
    const legalCount = rows.filter(kept).length;
    const runText = status => status.runs.map(run => run.join(' ')).join(' | ') || 'ε';
    const name = index => 'G' + String(index + 1).replace(/\d/g, d => '₀₁₂₃₄₅₆₇₈₉'[d]);
    const count = (n, noun) => n + ' ' + noun + (n === 1 ? '' : 's');
    const make = (tag, text) => {
        const item = document.createElement(tag);
        if (text !== undefined) item.textContent = text;
        return item;
    };

    root.innerHTML = `
        <div class="ins-section">
            <div class="ins-bar">
                <h3 data-res="title" tabindex="-1">All insertions</h3>
                <label>Show <select data-res="filter">
                    <option value="all">All outputs</option>
                    <option value="legal">Legal outputs</option>
                    <option value="excluded">Excluded outputs</option>
                </select></label>
            </div>
            <p class="fg-note" data-res="stats"></p>
            <p class="fg-note">Bars separate decreasing runs. In run k, every letter must be at least k. Only legal readings with legal outputs contribute.</p>
            <div class="ins-scroll" role="region" tabindex="0" aria-label="List of insertions">
                <table class="ins-table">
                    <thead><tr><th>Input w</th><th>p</th><th>Output Φ<sub>i</sub>(w, p)</th><th>Output legality</th><th>Forest G · code</th><th>Review</th></tr></thead>
                    <tbody data-res="rows"></tbody>
                </table>
            </div>
            <div class="ins-bar" data-res="pages"></div>
        </div>
        <div class="ins-section">
            <h3 data-res="group-title" tabindex="-1">Group the legal words by forest</h3>
            <p class="fg-note" data-res="summary"></p>
            <p class="fg-note">Each group contains all the legal Sylvester words of one forest. Together they give one term with coefficient 1.</p>
            <div class="ins-groups" data-res="groups"></div>
            <div class="ins-bar" data-res="group-pages"></div>
        </div>
        <div class="ins-section ins-final">
            <div class="ins-bar">
                <h3 data-res="monk" tabindex="-1">Monk rule</h3>
                <a href="https://arxiv.org/html/2611.11321v1#S5.SS3" target="_blank" rel="noopener">Lemma 5.21 &amp; Theorem 5.22 ↗</a>
            </div>
            <p class="fg-formula" data-res="sum"></p>
            <p class="fg-note" data-res="conclusion"></p>
        </div>`;
    const view = Object.fromEntries([...root.querySelectorAll('[data-res]')].map(node => [node.dataset.res, node]));
    const arity = selected.source.word.length + 1;
    const legalSources = sources.filter(source => source.status.legal).length;
    view.stats.textContent = count(sources.length, 'reading') + ' × ' + count(arity, 'position') +
        ' = ' + count(rows.length, 'insertion') + '. ' + legalSources + ' of ' + sources.length + ' input readings and ' +
        legalCount + ' of ' + rows.length + ' outputs are legal.';
    view.summary.textContent = count(legalCount, 'legal word') + ' → ' + count(groups.length, 'distinct forest') + '.';

    function pageControls(container, list, start, limit, go) {
        container.replaceChildren();
        if (list.length <= limit) return;
        const previous = button('← Previous', () => go(start - limit));
        const next = button('Next →', () => go(start + limit));
        previous.disabled = start === 0;
        next.disabled = start + limit >= list.length;
        const info = make('span', (start + 1) + '–' + Math.min(list.length, start + limit) + ' of ' + list.length);
        info.setAttribute('aria-live', 'polite');
        container.append(previous, info, next);
    }

    const pageSize = Math.max(arity, Math.floor(16 / arity) * arity);
    const selectedPage = Math.floor(rows.indexOf(selected) / pageSize) * pageSize;
    function showRows(start = 0) {
        const filter = view.filter.value;
        let list = rows;
        if (filter === 'legal') list = rows.filter(kept);
        else if (filter === 'excluded') list = rows.filter(row => !kept(row));
        else if (filter.startsWith('group-')) list = groups[Number(filter.slice(6))].rows;
        view.rows.replaceChildren();
        if (!list.length) {
            const tr = make('tr');
            const cell = make('td', 'No outputs in this category.');
            cell.colSpan = 6;
            tr.append(cell);
            view.rows.append(tr);
        }
        for (const row of list.slice(start, start + pageSize)) {
            const tr = make('tr');
            tr.classList.toggle('ins-chosen', row === selected);
            const source = make('td', runText(row.source.status));
            const inputError = row.source.status.failure;
            const inputLabel = make('small', inputError ? 'Not legal · ' + inputError.value + ' < ' + inputError.run : 'Legal');
            if (!inputError) inputLabel.className = 'ins-pass';
            source.append(inputLabel);
            const status = make('td');
            const verdict = make('strong', kept(row) ? 'Legal' : 'Not legal');
            verdict.className = kept(row) ? 'ins-pass' : 'ins-fail';
            status.append(verdict);
            const error = row.status.failure;
            if (error) status.append(make('small', 'Run ' + error.run + ' has ' + error.value + ' < ' + error.run));
            const target = make('td');
            if (kept(row)) {
                const index = groupFor.get(row.key);
                target.append(make('strong', name(index)), ' ' + format(groups[index].forest));
            } else {
                target.textContent = row.key === null ? 'No forest' : format(JSON.parse(row.key));
                target.classList.add('ins-excluded');
            }
            const review = make('td');
            const tryRow = button(row === selected ? 'Replay' : 'Try', () => practice(row));
            tryRow.setAttribute('aria-label', 'Try ' + (row.source.word.join(' ') || 'the empty word') + ' at position ' + row.p);
            review.append(tryRow);
            tr.append(source, make('td', row.p), make('td', runText(row.status)), status, target, review);
            view.rows.append(tr);
        }
        pageControls(view.pages, list, start, pageSize, showRows);
    }

    groups.forEach((group, j) => {
        const option = make('option', name(j) + ' · ' + format(group.forest));
        option.value = 'group-' + j;
        view.filter.append(option);
    });
    view.filter.value = 'all';
    view.filter.addEventListener('change', () => showRows());
    showRows(selectedPage);

    function showGroups(start = 0) {
        const limit = 9;
        view.groups.replaceChildren();
        groups.slice(start, start + limit).forEach((group, offset) => {
            const index = start + offset;
            const card = make('article');
            const heading = make('h4', name(index) + ' · ' + format(group.forest));
            const diagram = draw(group.forest, { canonical: true, label: heading.textContent });
            const words = make('div');
            words.className = 'ins-words';
            for (const row of group.rows.slice(0, 4)) {
                const entry = make('span', row.output.join(' '));
                entry.classList.toggle('ins-own', row === selected);
                words.append(entry);
            }
            if (group.rows.length > 4) words.append(make('span', '+ ' + (group.rows.length - 4) + ' more'));
            const inspect = button(count(group.rows.length, 'word') + ' → 1 term', () => {
                view.filter.value = 'group-' + index;
                showRows();
                view.title.scrollIntoView({ block: 'start' });
                view.title.focus({ preventScroll: true });
            });
            inspect.setAttribute('aria-label', 'Show all insertions giving ' + name(index));
            card.append(heading, diagram, words, inspect);
            view.groups.append(card);
        });
        pageControls(view['group-pages'], groups, start, limit, next => {
            showGroups(next);
            view['group-title'].scrollIntoView({ block: 'start' });
        });
    }
    showGroups();

    function polynomial(f) {
        const term = make('span', '𝔓');
        term.append(make('sub', format(f)));
        return term;
    }
    if (i > 1) view.sum.append('(');
    for (let k = 1; k <= i; k++) {
        if (k > 1) view.sum.append(' + ');
        const x = make('span', 'x');
        x.append(make('sub', k));
        view.sum.append(x);
    }
    if (i > 1) view.sum.append(')');
    view.sum.append(' ', polynomial(forest), ' = ');
    groups.forEach((group, index) => {
        if (index) view.sum.append(' + ');
        view.sum.append(polynomial(group.forest));
    });
    view.conclusion.textContent = count(groups.length, 'forest') + ', each with coefficient 1. The subscripts are forest codes.';
};
