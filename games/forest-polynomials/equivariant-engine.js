// Definitions 2.15–16 and 4.17–18. Trees carry their original leaf indices
// throughout a local replacement, including replacements inside a component.
const EquivariantMonk = (() => {
    const leaf = (tree, side) => ForestEngine.leaf(tree, side);
    const gamma = tree => leaf(tree[0], 1);

    function diagonal(forest, i) {
        const blocks = [];
        const cutLabels = [];
        function visit(tree, block, isRightChild) {
            if (typeof tree === 'number') {
                block.push(tree);
                return;
            }
            // Cut the edge from a right internal child to its left child.
            const leftBlock = isRightChild ? [] : block;
            if (isRightChild) {
                blocks.push(leftBlock);
                cutLabels.push(gamma(tree));
            }
            visit(tree[0], leftBlock, false);
            visit(tree[1], block, true);
        }
        // Display only the support and the positions needed to read the sum.
        // Beyond the support the partition has singleton blocks.
        for (const tree of ForestEngine.withLeaves(forest, i)) {
            const block = [];
            blocks.push(block);
            visit(tree, block, false);
        }
        // The traversal lists leaves in increasing order. Each block gives
        // a decreasing cycle, including the return from its last entry.
        const cycles = blocks.map(block => [...block].reverse());
        const permutation = [];
        for (const cycle of cycles) {
            cycle.forEach((n, j) => { permutation[n - 1] = cycle[(j + 1) % cycle.length]; });
        }
        const prefix = permutation.slice(0, i);
        const positive = prefix.filter(n => n > i).sort((a, b) => b - a);
        const negative = Array.from({ length: i }, (_, j) => j + 1).filter(n => !prefix.includes(n));
        return { forest, kind: 'Diagonal', blocks, cutLabels, cycles, permutation, prefix, positive, negative };
    }

    function sameSize(forest, i) {
        const outputs = [];
        function visit(v, side, ancestors, replace) {
            if (!Array.isArray(v)) return;
            const leftMove = side !== 1;
            const pivot = v[leftMove ? 0 : 1];
            if (Array.isArray(pivot)) {
                const a = leftMove ? pivot[1] : v[0];
                const b = leftMove ? v[1] : pivot[0];
                const first = leaf(a, 0);
                const last = leaf(b, 1);
                if (first <= i && i < last) {
                    const boundary = leftMove ? 0 : 1;
                    let x = v;
                    for (let j = ancestors.length - 1; j >= 0; j--) {
                        if (leaf(ancestors[j], boundary) !== leaf(v, boundary)) break;
                        x = ancestors[j];
                    }
                    const componentRoot = x === (ancestors[0] || v);
                    const high = leftMove ? (componentRoot ? leaf(x, 1) : gamma(x)) : gamma(v);
                    const low = leftMove ? gamma(v) : gamma(x);
                    // Restrict to the chosen adjacent pair. covers may also
                    // join the second tree to an implicit trailing singleton.
                    for (const cover of ForestEngine.covers([a, b], i)) {
                        const joined = cover.steps[0].active;
                        if (joined[0] !== first || joined[1] !== last) continue;
                        const u = cover.forest[0];
                        const next = leftMove ? [pivot[0], u] : [u, pivot[1]];
                        outputs.push({
                            forest: replace(next), interval: cover.interval, kind: 'Same-size move',
                            leftMove, componentRoot, vSpan: [leaf(v, 0), leaf(v, 1)],
                            xSpan: [leaf(x, 0), leaf(x, 1)], positive: [high], negative: [low]
                        });
                    }
                }
            }
            const parents = [...ancestors, v];
            visit(v[0], 0, parents, node => replace([node, v[1]]));
            visit(v[1], 1, parents, node => replace([v[0], node]));
        }
        forest.forEach((tree, index) => visit(tree, null, [], node =>
            [...forest.slice(0, index), node, ...forest.slice(index + 1)]));
        return outputs;
    }

    function targets(forest, i) {
        const source = diagonal(forest, i);
        const growing = ForestEngine.covers(forest, i).map(cover => ({
            forest: cover.forest, interval: cover.interval, kind: 'Ordinary cover'
        }));
        return [...(source.positive.length ? [source] : []), ...sameSize(forest, i), ...growing];
    }

    function expression(target) {
        if (target.kind === 'Ordinary cover') return '1';
        return target.positive.map(n => 't' + n).join(' + ') +
            target.negative.map(n => ' − t' + n).join('') || '0';
    }

    // Compare linear forms after collecting terms, so both a reader's
    // diagonal sum and its simplified expression are accepted.
    function linearForm(value) {
        const input = value.replace(/\s/g, '').replace(/−/g, '-')
            .replace(/[₀-₉]/g, ch => '₀₁₂₃₄₅₆₇₈₉'.indexOf(ch)).replace(/t_(?:\{(\d+)\}|(\d+))/g, 't$1$2');
        let pos = 0;
        const terms = new Map();
        function sum(factor) {
            let sign = 1;
            do {
                if (input[pos] === '+' || input[pos] === '-') sign = input[pos++] === '-' ? -1 : 1;
                if (input[pos] === '(') {
                    pos++;
                    if (!sum(factor * sign) || input[pos++] !== ')') return false;
                } else {
                    const token = /^(?:([1-9]\d*)?t([1-9]\d*)|(\d+))/.exec(input.slice(pos));
                    if (!token) return false;
                    const key = token[2] || '0';
                    const n = Number(token[3] ?? token[1] ?? '1');
                    const coefficient = (terms.get(key) || 0) + factor * sign * n;
                    if (!Number.isSafeInteger(coefficient)) return false;
                    terms.set(key, coefficient);
                    pos += token[0].length;
                }
            } while (input[pos] === '+' || input[pos] === '-');
            return true;
        }
        if (input.length > 250 || !sum(1) || pos !== input.length) return null;
        return JSON.stringify([...terms].filter(([, n]) => n).sort(([a], [b]) => a.localeCompare(b)));
    }

    return { diagonal, sameSize, targets, expression, linearForm };
})();
