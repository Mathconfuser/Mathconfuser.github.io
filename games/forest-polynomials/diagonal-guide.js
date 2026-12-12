// The diagram, permutation and exercise all use the same data from diagonal().
window.mountDiagonalGuide = function mountDiagonalGuide(view, ui, diag, parameter) {
    const { draw, svgNode, i, forest, pad } = ui;
    const { blocks, cycles, cutLabels, permutation, prefix } = diag;
    const n = permutation.length;
    const source = pad(forest, n);
    const palette = ['#7e0c6e', '#1c6675', '#a55219', '#494fa3', '#94503c', '#525f27', '#49576c', '#ae2452'];
    const colors = [];
    blocks.forEach((block, j) => block.forEach(k => { colors[k] = palette[j % palette.length]; }));
    const partition = { cutLabels, color: k => colors[k] };
    const visited = new Set();
    const columns = [];
    let selected = 1;
    let stage = 0;

    // Put labels clockwise, with 1 at the top. A two-element block is a
    // chord and a singleton is a single point on the circle.
    function disk(position) {
        const image = permutation[position - 1];
        const description = 'Noncrossing partition ' + blocks.map(b => '{' + b.join(', ') + '}').join(' / ') +
            (position ? '. ' + position + ' maps to ' + image + '.' : '');
        const svg = svgNode('svg', { class: 'eq-disk', role: 'img', 'aria-label': description, viewBox: '0 0 224 224' });
        function point(k, r = 82) {
            const angle = (k - 1) * 2 * Math.PI / n;
            return [112 + r * Math.sin(angle), 112 - r * Math.cos(angle)];
        }
        svg.append(svgNode('circle', { cx: 112, cy: 112, r: 82, fill: '#fffdfa', stroke: '#cebeca', 'stroke-width': 1.6 }));
        for (const block of blocks) {
            if (block.length < 2) continue;
            const ink = colors[block[0]];
            svg.append(svgNode(block.length === 2 ? 'polyline' : 'polygon', {
                points: block.map(k => point(k).join(',')).join(' '),
                stroke: ink, 'stroke-width': 2.6, fill: ink, 'fill-opacity': .09
            }));
        }
        if (position && position !== image) {
            const [x, y] = point(position);
            const [u, v] = point(image);
            const length = Math.hypot(u - x, v - y);
            const angle = Math.atan2(v - y, u - x) * 180 / Math.PI;
            const end = length - 9;
            const arrow = svgNode('g', { transform: 'translate(' + x + ',' + y + ') rotate(' + angle + ')' });
            arrow.append(svgNode('path', { d: 'M8 0 H' + (end - 8), stroke: '#bc6516', 'stroke-width': 3.5 }),
                svgNode('path', { d: 'M' + end + ' 0 l-12 -6 v12 Z', fill: '#bc6516' }));
            svg.append(arrow);
        }
        for (let k = 1; k <= n; k++) {
            const [cx, cy] = point(k);
            const [x, y] = point(k, 101);
            const active = position === k || image === k;
            svg.append(svgNode('circle', { cx, cy, r: active ? 7 : 5, fill: colors[k],
                stroke: active ? '#e5a64b' : '#fffdfa', 'stroke-width': active ? 3 : 1.5 }));
            const label = svgNode('text', { x, y: y + 5.5, 'text-anchor': 'middle', fill: colors[k] });
            label.textContent = k;
            svg.append(label);
        }
        return svg;
    }

    function notation(row, symbol, groups, cycle) {
        const head = document.createElement('span');
        const sub = document.createElement('sub');
        sub.textContent = 'F';
        head.append(symbol, sub, ' =');
        row.append(head);
        return groups.map((group, j) => {
            const groupLabel = document.createElement('span');
            groupLabel.style.setProperty('color', colors[group[0]]);
            groupLabel.textContent = cycle ? '(' + group.join(' ') + ')' : '{' + group.join(', ') + '}';
            if (!cycle && j) row.append(' / ');
            row.append(groupLabel);
            return groupLabel;
        });
    }
    const blockLabels = notation(view.blocks, 'π', blocks, false);
    const cycleLabels = notation(view.cycles, 'w', cycles, true);

    function readColumn(k) {
        selected = k;
        visited.add(k);
        columns.forEach((column, j) => column.setAttribute('aria-pressed', String(j + 1 === k)));
        blocks.forEach((block, j) => {
            blockLabels[j].classList.toggle('eq-trace', block.includes(k));
            cycleLabels[j].classList.toggle('eq-trace', block.includes(k));
        });
        view.target.replaceChildren(disk(k));
        const image = prefix[k - 1];
        view.term.textContent = k + ' ↦ ' + image + '    ·    ' + parameter(image) + ' − ' + parameter(k) +
            (image === k ? ' = 0 (fixed point)' : '');
        if (image === k) view.clue.textContent = 'The singleton {' + k + '} gives a fixed point. Its contribution is zero.';
        else if (image > k) view.clue.textContent = k + ' is last in its cycle, so it maps back to the first entry, ' + image + '.';
        else view.clue.textContent = 'In the highlighted cycle, the entry after ' + k + ' is ' + image + '. Follow the arrow on the circle.';
        const allRead = visited.size === i;
        view['next-term'].hidden = allRead;
        view.terms.hidden = !allRead || i === 1;
        if (view.terms.hidden) return;
        // Mark both occurrences of each cancelled parameter without giving
        // away the simplified coefficient.
        view.terms.replaceChildren();
        function term(index, cancels) {
            const el = document.createElement(cancels ? 's' : 'span');
            el.textContent = parameter(index);
            return el;
        }
        prefix.forEach((value, j) => {
            const pair = document.createElement('span');
            if (j) view.terms.append(' + ');
            pair.append('(', term(value, value <= i), ' − ', term(j + 1, prefix.includes(j + 1)), ')');
            view.terms.append(pair);
        });
    }

    const headers = document.createElement('div');
    headers.innerHTML = '<span>k</span><span>w<sub>F</sub>(k)</span>';
    view.positions.append(headers);
    permutation.forEach((image, j) => {
        const k = j + 1;
        const column = ui.button('', () => readColumn(k));
        const top = document.createElement('span');
        const bottom = document.createElement('span');
        top.textContent = k;
        bottom.textContent = image;
        column.append(top, bottom);
        column.disabled = k > i;
        column.setAttribute('aria-label', k + ' maps to ' + image + (k > i ? ', outside the sum' : ''));
        view.positions.append(column);
        columns.push(column);
    });

    function show(next) {
        stage = next;
        const cut = stage >= 1;
        const reading = stage === 2;
        view.feedback.textContent = '';
        view.partition.hidden = cut;
        view.permute.hidden = stage !== 1;
        view.back.hidden = !cut;
        view.back.textContent = reading ? '← Back to partition' : '← Back to forest';
        view['target-figure'].hidden = view.notation.hidden = !cut;
        view.cycles.hidden = view.positions.hidden = view.reading.hidden = view.entry.hidden = !reading;
        view.source.replaceChildren(draw(source, { label: cut ? 'Forest after cuts' : 'Source forest',
            partition: cut ? partition : null }));
        if (!cut) {
            view.heading.textContent = 'From forest to partition';
            view.instruction.textContent = 'Find each internal node that is a right child. Cut the edge from that node to its left child. The leaves still connected to one another form a block.';
            view.clue.textContent = 'Start with F. Each block of the noncrossing partition will give one cycle of the permutation.';
            return;
        }
        view['target-label'].textContent = 'Noncrossing partition';
        if (!reading) {
            view.target.replaceChildren(disk());
            blockLabels.forEach(label => label.classList.remove('eq-trace'));
            view.heading.textContent = 'From blocks to cycles';
            view.instruction.textContent = 'Read each block in decreasing order to make a cycle. Each entry maps to the next, and the last maps to the first. A singleton stays fixed.';
            view.clue.textContent = cutLabels.length
                ? 'A cross marks each cut. Match the connected leaves to the blocks of the same color on the circle.'
                : 'No edge needs cutting here. Each tree gives one block. Try code (2, 1) to see a cut.';
            view.permute.focus({ preventScroll: true });
            return;
        }
        view.heading.textContent = 'Compute the diagonal coefficient';
        view.instruction.innerHTML = (i === 1 ? 'Use the first column.' : 'Select each of the first ' + i + ' columns.') +
            ' Read t<sub>w<sub>F</sub>(k)</sub> from the bottom row and subtract t<sub>k</sub> from the top row. ' +
            (i === 1 ? 'Enter 0 for a fixed point.' : 'Add the differences. Enter 0 if all terms cancel.');
        readColumn(selected);
        columns[selected - 1].focus({ preventScroll: true });
    }

    view.partition.addEventListener('click', () => show(1));
    view.permute.addEventListener('click', () => show(2));
    view.back.addEventListener('click', () => {
        show(stage - 1);
        if (stage === 0) view.partition.focus({ preventScroll: true });
    });
    view['next-term'].addEventListener('click', () => {
        const next = prefix.findIndex((_, j) => !visited.has(j + 1));
        if (next < 0) return;
        readColumn(next + 1);
        columns[next].scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
        if (visited.size === i) view.answer.focus({ preventScroll: true });
    });
    view.move.hidden = true;
    view.board.classList.add('eq-diagonal');
    show(0);

    return {
        finish() {
            view.steps.hidden = view.positions.hidden = view.reading.hidden = true;
            view.notation.hidden = view['target-figure'].hidden = true;
            view.board.classList.remove('eq-diagonal');
            view.move.hidden = false;
        }
    };
};
