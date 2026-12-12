(() => {
    const svgNamespace = 'http://www.w3.org/2000/svg';

    function svgNode(tag, attrs) {
        const node = document.createElementNS(svgNamespace, tag);
        for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
        return node;
    }

    // All components share a leaf baseline. The span of a subtree uniquely
    // identifies its root in an indexed forest.
    function draw(forest, { active, label, canonical, onLeaf, joins, partition, onFork, read } = {}) {
        const svg = svgNode('svg', { class: 'fg-tree', role: onLeaf || onFork || joins ? 'group' : 'img' });
        const title = svgNode('title', {});
        title.textContent = (label || 'Indexed forest') + ' · ' + JSON.stringify(forest);
        svg.append(title);
        const leaves = [];
        const nodes = [];
        const edges = [];
        let cursor = 0;
        function layout(tree) {
            if (typeof tree === 'number') {
                const leaf = { x: cursor, height: 0, a: tree, b: tree };
                leaves.push(leaf);
                cursor += 48;
                return leaf;
            }
            const left = layout(tree[0]);
            const right = layout(tree[1]);
            const fork = {
                x: (left.x + right.x) / 2,
                height: 1 + Math.max(left.height, right.height),
                a: left.a, b: right.b, gamma: left.b
            };
            edges.push([fork, left], [fork, right]);
            nodes.push(fork);
            return fork;
        }
        const roots = forest.map(tree => {
            const root = layout(tree);
            cursor += 16;
            return root;
        });
        const baseline = 23 + Math.max(0, ...roots.map(root => root.height)) * 38;
        if (leaves.length > 6) {
            svg.classList.add('fg-wide-tree');
            svg.style.setProperty('--leaf-count', leaves.length);
        }
        const y = node => baseline - node.height * 38;
        svg.setAttribute('viewBox', '-18 0 ' + Math.max(44, cursor - 28) + ' ' + (baseline + 36));
        for (const [from, to] of edges) {
            const edge = svgNode('line', { class: 'branch', x1: from.x, y1: y(from), x2: to.x, y2: y(to) });
            svg.append(edge);
            if (!partition) continue;
            // Every fork remains connected to its rightmost leaf after the cuts.
            if (to.a === from.a && partition.cutLabels.includes(from.gamma)) {
                edge.classList.add('eq-cut');
                const x = (from.x + to.x) / 2;
                const midY = (y(from) + y(to)) / 2;
                svg.append(svgNode('path', {
                    class: 'eq-cut-mark', d: 'M-5 -4L5 4M-5 4L5 -4', transform: 'translate(' + x + ',' + midY + ')'
                }));
            } else edge.style.setProperty('stroke', partition.color(to.b));
        }
        for (const fork of nodes) {
            if (onFork) {
                const used = read.includes(fork.gamma);
                const group = svgNode('g', {
                    class: 'ins-fork', transform: 'translate(' + fork.x + ',' + y(fork) + ')',
                    role: 'button', tabindex: used ? -1 : 0, 'aria-label': 'Fork ' + fork.gamma,
                    'aria-disabled': String(used), 'data-fork': fork.gamma
                });
                const text = svgNode('text', { y: 5.5, 'text-anchor': 'middle' });
                text.textContent = fork.gamma;
                group.append(svgNode('circle', { r: 14 }), text);
                if (!used) {
                    group.addEventListener('click', () => onFork(fork.gamma));
                    group.addEventListener('keydown', event => {
                        if (event.key !== 'Enter' && event.key !== ' ') return;
                        event.preventDefault();
                        onFork(fork.gamma);
                    });
                }
                svg.append(group);
                continue;
            }
            const selected = active && active[0] === fork.a && active[1] === fork.b;
            const dot = svgNode('circle', { class: selected ? 'active' : 'fork', cx: fork.x, cy: y(fork), r: selected ? 7.4 : 4.4 });
            if (partition) dot.style.setProperty('fill', partition.color(fork.b));
            svg.append(dot);
        }
        if (canonical) for (const fork of nodes) {
            const glyph = svgNode('text', { x: fork.x + 10, y: y(fork) - 5, class: 'node-label' });
            glyph.textContent = fork.gamma;
            svg.append(glyph);
        }
        for (const leaf of leaves) {
            const group = svgNode('g', onLeaf ? { role: 'button', tabindex: '0', 'aria-label': 'Leaf ' + leaf.a, class: 'fg-select-leaf' } : {});
            if (onLeaf) {
                group.dataset.leaf = leaf.a;
                group.addEventListener('click', () => onLeaf(leaf.a));
                group.addEventListener('keydown', e => {
                    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onLeaf(leaf.a); }
                });
                group.append(svgNode('rect', { x: leaf.x - 17, y: baseline - 12, width: 34, height: 40, fill: 'transparent' }));
            }
            const dot = svgNode('circle', { class: 'leaf', cx: leaf.x, cy: baseline, r: 4 });
            group.append(dot);
            const text = svgNode('text', { x: leaf.x, y: baseline + 23, 'text-anchor': 'middle' });
            if (partition) {
                dot.style.setProperty('stroke', partition.color(leaf.a));
                text.style.setProperty('fill', partition.color(leaf.a));
            }
            text.textContent = leaf.a;
            group.append(text);
            svg.append(group);
        }
        if (joins) {
            for (const [index, join] of joins.entries()) {
                const last = leaves.find(point => point.a === roots[index].b);
                const first = leaves.find(point => point.a === roots[index + 1].a);
                const control = svgNode('g', {
                    class: 'fg-join-point', role: 'button', tabindex: 0,
                    transform: 'translate(' + ((last.x + first.x) / 2) + ' ' + baseline + ')',
                    'aria-label': join.label
                });
                control.append(svgNode('circle', { r: 17, fill: 'transparent' }));
                control.append(svgNode('circle', { r: 10, class: 'join-disc' }));
                control.append(svgNode('path', { d: 'M-4 0 H4 M0 -4 V4' }));
                control.addEventListener('click', join.choose);
                control.addEventListener('keydown', e => {
                    if (e.key !== 'Enter' && e.key !== ' ') return;
                    e.preventDefault();
                    join.choose();
                });
                svg.append(control);
            }
        }
        return svg;
    }


    const engine = ForestEngine;
    const form = document.getElementById('forest-settings');
    const nav = document.querySelector('.fg-chapters');
    const chapters = {
        poset: window.mountPoset,
        monk: (root, ui) => window.mountCollection(root, ui, false),
        pieri: (root, ui) => window.mountCollection(root, ui, true),
        equivariant: window.mountEquivariant,
        insertion: window.mountInsertion
    };
    const shared = { forest: engine.example, i: 2, codeText: '', indexText: '' };
    const smallExample = { forest: engine.fromCode([2]), i: 2, codeText: '', indexText: '' };
    const insertionExample = { forest: engine.fromCode([0, 3, 0, 1]), i: 4, codeText: '', indexText: '' };
    const settingsFor = id => id === 'equivariant' ? smallExample : id === 'insertion' ? insertionExample : shared;
    let settings;

    function showSettings(next) {
        if (settings === next) return;
        settings = next;
        form.elements.code.placeholder = 'ex. ' + engine.code(settings.forest);
        form.elements.index.placeholder = 'ex. ' + settings.i;
        form.elements.code.value = settings.codeText;
        form.elements.index.value = settings.indexText;
        form.elements.example.value = engine.code(settings.forest);
        document.getElementById('settings-status').textContent = '';
    }

    function format(f) {
        return '(' + engine.code(f).split(',').join(', ') + ')';
    }
    function button(label, handler, primary = false) {
        const el = document.createElement('button');
        el.type = 'button';
        el.textContent = label;
        if (primary) el.className = 'fg-primary';
        el.addEventListener('click', handler);
        return el;
    }
    function select() {
        const hash = location.hash.slice(1);
        const selected = Object.hasOwn(chapters, hash) ? hash : 'poset';
        showSettings(settingsFor(selected));
        for (const [id, mount] of Object.entries(chapters)) {
            const panel = document.getElementById(id);
            const link = nav.querySelector('[href="#' + id + '"]');
            panel.hidden = id !== selected;
            if (panel.hidden) { link.removeAttribute('aria-current'); continue; }
            link.setAttribute('aria-current','step');
            const next = link.nextElementSibling;
            const nextPanel = document.getElementById('next-stage');
            function showNext() {
                nextPanel.hidden = !next || !link.classList.contains('fg-cleared');
                if (next) {
                    nextPanel.firstElementChild.href = next.hash;
                    nextPanel.firstElementChild.textContent = 'Continue to ' + next.lastChild.textContent.trim() + ' →';
                }
            }
            showNext();
            if (panel.childElementCount) continue;
            mount(panel, {
                forest: settings.forest, i: settings.i, draw, svgNode, pad: engine.withLeaves, format, button, code: engine.code, covers: engine.covers,
                complete(done = true) {
                    link.classList.toggle('fg-cleared', done);
                    link.setAttribute('aria-label', link.textContent + (done ? ', complete' : ''));
                    if (!panel.hidden) showNext();
                }
            });
        }
    }
    function applySettings() {
        const entered = form.elements.code.value.trim() || engine.code(settings.forest);
        const raw = entered.replace(/^\((.*)\)$|^\[(.*)\]$/, (_, a, b) => a ?? b).trim();
        const status = document.getElementById('settings-status');
        if (!/^\d+(?:(?:\s*,\s*|\s+)\d+)*$/.test(raw)) {
            status.textContent = 'Separate nonnegative integers with commas or spaces.';
            return;
        }
        const values = raw.split(/[\s,]+/).map(Number);
        if (values.length > 8 || values.reduce((sum, v) => sum + v, 0) > 7) {
            status.textContent = 'Use up to eight entries and at most seven internal nodes.';
            return;
        }
        const index = form.elements.index.value === '' ? settings.i : form.elements.index.valueAsNumber;
        if (!Number.isInteger(index) || index < 1 || index > 8) { form.elements.index.reportValidity(); return; }
        const next = engine.fromCode(values);
        const canonical = engine.code(next);
        form.elements.example.value = canonical;
        status.textContent = 'Using ' + format(next) + ' at i = ' + index + '.';
        settings.codeText = form.elements.code.value.trim();
        settings.indexText = form.elements.index.value;
        form.elements.index.placeholder = 'ex. ' + index;
        if (engine.key(settings.forest) === engine.key(next) && settings.i === index) return;
        settings.forest = next;
        settings.i = index;
        for (const id of Object.keys(chapters)) {
            if (settingsFor(id) !== settings) continue;
            document.getElementById(id).replaceChildren();
            const link = nav.querySelector('[href="#' + id + '"]');
            link.classList.remove('fg-cleared');
            link.removeAttribute('aria-label');
        }
        select();
    }
    form.addEventListener('submit', e => { e.preventDefault(); applySettings(); });
    form.elements.code.addEventListener('input', () => { form.elements.example.value = ''; });
    form.elements.example.addEventListener('change', () => {
        if (!form.elements.example.value) return;
        form.elements.code.value = form.elements.example.value;
        const presetIndex = form.elements.example.selectedOptions[0].dataset.index;
        if (presetIndex || settings === smallExample) form.elements.index.value = presetIndex || '2';
        applySettings();
    });
    function navigate(e) {
        const link = e.target.closest('a');
        if (!link || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
        e.preventDefault();
        if (location.hash !== link.hash) history.pushState(null, '', link.hash);
        select();
        if (e.currentTarget !== nav) {
            const heading = document.querySelector('.fg-chapter:not([hidden]) h2');
            heading.tabIndex = -1;
            heading.focus({ preventScroll: true });
            nav.scrollIntoView({ block: 'start' });
        }
    }
    nav.addEventListener('click', navigate);
    document.getElementById('next-stage').addEventListener('click', navigate);
    window.addEventListener('hashchange', select);
    select();
})();
