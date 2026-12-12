window.mountCollection = function mountCollection(root, ui, pieri) {
    const engine = ForestEngine;
    const source = ui.forest;
    const i = ui.i;
    const interval = edge => '[' + edge.interval.join(', ') + ')';
    const books = new Map();
    const totals = new Map();
    let path = [];
    let selected = null;
    let page = 0;
    let bookPage = 0;
    let candidates = [];
    let total;
    root.innerHTML = `
        <div class="fg-title-row"><div><h2></h2><p data-c="intro"></p></div>
        <div class="fg-factors" data-c="factors">
        <label>Factor <select data-c="rule"><option value="h">Complete h</option><option value="e">Elementary e</option></select></label>
        <label>Degree <select data-c="length"><option>1</option><option selected>2</option><option>3</option></select></label>
        <label>Compare <select data-c="endpoint"><option value="left">Left endpoints</option><option value="right">Right endpoints</option></select></label></div></div>
        <div class="fg-layout"><div class="fg-work"><div class="fg-board fg-pair">
        <figure><figcaption>Current forest</figcaption><div data-c="base"></div></figure>
        <figure><figcaption>Selected cover</figcaption><div data-c="target"></div></figure>
        </div><div class="fg-path" data-c="path"></div></div>
        <div class="fg-controls"><h3 data-c="step"></h3><p class="fg-formula" data-c="rule-text"></p>
        <div class="fg-actions" data-c="actions"></div><p class="fg-note" data-c="feedback" role="status"></p></div></div>
        <div class="fg-register"><div class="fg-title-row"><h3>Candidate covers</h3><div data-c="pages" class="fg-actions"></div></div>
        <div data-c="candidates" class="fg-catalog"></div></div>
        <div class="fg-register"><h3 data-c="progress"></h3><p data-c="clear" class="fg-success" role="status" hidden></p>
        <div data-c="expansion" class="fg-formula" hidden></div><div class="fg-actions" data-c="book-pages"></div>
        <div class="fg-log" data-c="book"></div></div>`;
    const e = Object.fromEntries([...root.querySelectorAll('[data-c]')].map(n => [n.dataset.c,n]));
    root.querySelector('h2').textContent = pieri ? 'Find every Pieri chain' : 'Find every Monk cover';
    e.intro.textContent = pieri ? 'Build each qualifying chain from the source. Two chains reaching the same forest count separately.'
        : 'Inspect the ring on each candidate forest and collect every cover whose interval contains the given index.';
    e.factors.hidden = !pieri;
    const degree = () => pieri ? Number(e.length.value) : 1;
    const mode = () => [e.rule.value,degree(),e.endpoint.value].join('/');
    const book = () => books.get(mode());
    const current = () => path.at(-1)?.forest || source;
    function countChains() {
        const memo = new Map();
        function count(f,prev,left) {
            if (!left) return 1;
            const key = engine.key(f) + ':' + prev + ':' + left;
            if (memo.has(key)) return memo.get(key);
            let sum = 0;
            for (const edge of engine.covers(f,i)) {
                if (engine.accepts(prev,edge.interval,e.rule.value,e.endpoint.value)) sum += count(edge.forest,edge.interval,left-1);
            }
            memo.set(key,sum);
            return sum;
        }
        return count(source,null,degree());
    }
    function loadCandidates() {
        const f = current();
        candidates = engine.allCovers(f,Math.max(5,engine.windowEnd(f,i)));
        selected = null;
        page = 0;
    }
    function reset() {
        path = [];
        bookPage = 0;
        if (!books.has(mode())) books.set(mode(),new Map());
        if (!totals.has(mode())) totals.set(mode(),countChains());
        total = totals.get(mode());
        loadCandidates();
        render();
    }
    function appendCover() {
        if (!selected) return;
        const edge = selected;
        const [a,b] = edge.interval;
        if (i < a || i >= b) { e.feedback.textContent = 'The interval ' + interval(edge) + ' excludes ' + i + '. Read the leaves under the ring and try another cover.'; return; }
        if (pieri && !engine.accepts(path.at(-1)?.interval,edge.interval,e.rule.value,e.endpoint.value)) {
            e.feedback.textContent = 'The intervals ' + interval(path.at(-1)) + ' and ' + interval(edge) + ' violate the chosen endpoint order.'; return;
        }
        path.push(edge);
        if (path.length < degree()) {
            loadCandidates(); render('Cover added. Choose the next cover, or step back to try another branch.'); return;
        }
        const key = path.map(s => ui.code(s.forest)).join('/');
        const repeat = book().has(key);
        book().set(key,path.slice());
        bookPage = 0;
        path = [];
        loadCandidates();
        render(repeat ? 'Already collected. Try a different ' + (pieri ? 'chain.' : 'cover.') : (pieri ? 'Chain collected.' : 'Cover collected.'));
    }
    function renderSelection() {
        const f = current();
        e.base.replaceChildren(ui.draw(ui.pad(f,Math.max(5,engine.windowEnd(f,i))),{label:'Current forest ' + ui.format(f)}));
        e.target.classList.toggle('fg-placeholder', !selected);
        e.target.replaceChildren(selected ? ui.draw(selected.forest,{active:selected.interval,label:'Candidate ' + ui.format(selected.forest)}) : document.createTextNode('Select a cover below to inspect its active node.'));
        e.actions.replaceChildren();
        const record = ui.button(pieri ? 'Add to chain' : 'Record forest',appendCover,true);
        record.disabled = !selected;
        e.actions.append(record);
        if (path.length) e.actions.append(ui.button('Step back',() => { path.pop(); loadCandidates(); render(); }));
        if (pieri && !book().size && !path.length) e.actions.append(ui.button('No qualifying chains',() => {
            if (total) e.feedback.textContent = 'There is at least one qualifying chain. Inspect the candidates below.';
            else { book().set('empty',[]); render('Correct. The Pieri product is zero.'); }
        }));
    }
    const pageSize = 8;
    function drawCandidates() {
        e.candidates.replaceChildren(); e.pages.replaceChildren();
        candidates.slice(page*pageSize,(page+1)*pageSize).forEach(edge => {
            const tile = ui.button('',() => {
                selected = edge; e.feedback.textContent = ''; renderSelection();
                for (const other of e.candidates.children) other.setAttribute('aria-pressed',String(other === tile));
            });
            tile.dataset.code = ui.code(edge.forest);
            tile.setAttribute('aria-pressed',String(edge === selected));
            tile.setAttribute('aria-label','Inspect forest ' + ui.format(edge.forest));
            const collected = book().has([...path,edge].map(s => ui.code(s.forest)).join('/'));
            tile.append(ui.draw(edge.forest,{active:edge.interval}),ui.format(edge.forest) + (collected ? ' ✓' : ''));
            e.candidates.append(tile);
        });
        if (candidates.length > pageSize) {
            const change = delta => { page += delta; drawCandidates(); };
            const prev = ui.button('Previous',() => change(-1));
            const next = ui.button('Next',() => change(1));
            prev.disabled = !page; next.disabled = (page+1)*pageSize >= candidates.length;
            e.pages.append(prev,document.createTextNode((page+1) + ' / ' + Math.ceil(candidates.length/pageSize)),next);
        }
    }
    function render(message = '') {
        const r = degree();
        const left = e.endpoint.value === 'left';
        const h = e.rule.value === 'h';
        const order = left ? (h ? 'weakly increasing left' : 'strictly decreasing left') : (h ? 'strictly increasing right' : 'weakly decreasing right');
        e.step.textContent = pieri ? 'Cover ' + (path.length+1) + ' of ' + r : 'Ordinary Monk at i = ' + i;
        e['rule-text'].textContent = 'Each interval must satisfy a ≤ ' + i + ' < b.' + (pieri && r>1 ? ' Use ' + order + ' endpoints.' : '');
        e.path.textContent = [ui.format(source),...path.map(edge => interval(edge) + ' → ' + ui.format(edge.forest))].join('   ');
        renderSelection(); drawCandidates();
        e.feedback.textContent = message;
        const records = [...book().values()].filter(chain => chain.length);
        const complete = total === 0 ? book().has('empty') : records.length === total;
        ui.complete(complete);
        e.progress.textContent = records.length + ' / ' + total + (pieri ? ' chains' : ' forests') + ' collected';
        e.clear.hidden = !complete;
        e.clear.textContent = complete ? 'Stage complete. ' + (total ? 'Every qualifying ' + (pieri ? 'chain' : 'forest') + ' has been collected.' : 'The product is zero.') : '';
        e.book.replaceChildren();
        e['book-pages'].replaceChildren();
        if (records.length > pageSize) {
            const prev = ui.button('Newer records',() => { bookPage--; render(); });
            const next = ui.button('Older records',() => { bookPage++; render(); });
            prev.disabled = !bookPage;
            next.disabled = (bookPage+1)*pageSize >= records.length;
            e['book-pages'].append(prev,document.createTextNode((bookPage+1) + ' / ' + Math.ceil(records.length/pageSize)),next);
        }
        const recent = records.slice().reverse().slice(bookPage*pageSize,(bookPage+1)*pageSize);
        for (const chain of recent) {
            const detail = document.createElement('details');
            const summary = document.createElement('summary');
            summary.textContent = [ui.format(source),...chain.map(edge => ui.format(edge.forest))].join(' → ');
            const strip = document.createElement('div'); strip.className = 'fg-filmstrip';
            detail.addEventListener('toggle',() => {
                if (!detail.open || strip.childElementCount) return;
                for (const edge of chain) {
                    const fig = document.createElement('figure');
                    const cap = document.createElement('figcaption'); cap.textContent = interval(edge);
                    fig.append(ui.draw(edge.forest,{active:edge.interval}),cap); strip.append(fig);
                }
            });
            detail.append(summary,strip); e.book.append(detail);
        }
        e.expansion.hidden = !complete;
        if (!complete) return;
        const counts = new Map();
        for (const chain of records) {
            const end = ui.format(chain.at(-1).forest);
            counts.set(end,(counts.get(end)||0)+1);
        }
        const factor = pieri ? (h ? 'h' : 'e') + '₀₁₂₃'[r] : '';
        const vars = i === 1 ? 'x₁' : i === 2 ? (pieri ? 'x₁, x₂' : 'x₁ + x₂') : 'x₁' + (pieri ? ', …, ' : ' + ⋯ + ') + 'x' + '₀₁₂₃₄₅₆₇₈'[i];
        e.expansion.textContent = '𝔓' + ui.format(source) + ' · ' + factor + '(' + vars + ') = ' + ([...counts].map(([end,n]) => (n>1 ? n+' ' : '') + '𝔓' + end).join(' + ') || '0');
    }
    for (const input of e.factors.querySelectorAll('select')) input.addEventListener('change',reset);
    reset();
};
