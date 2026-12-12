// A tree is a leaf index or a pair of trees. A forest records a finite
// prefix of the infinite sequence of components (Definition 2.2).
const ForestEngine = (() => {
    function leaf(tree, side) {
        while (Array.isArray(tree)) tree = tree[side];
        return tree;
    }

    function key(forest) {
        let end = forest.length;
        while (end > 0 && !Array.isArray(forest[end - 1])) end--;
        return JSON.stringify(forest.slice(0, end));
    }

    // Forest code: entry j counts internal nodes whose leftmost leaf is j.
    function code(forest) {
        const counts = [];
        function count(tree) {
            if (!Array.isArray(tree)) return tree;
            const first = count(tree[0]);
            counts[first - 1] = (counts[first - 1] || 0) + 1;
            count(tree[1]);
            return first;
        }
        forest.forEach(count);
        return counts.length ? Array.from(counts, value => value || 0).join(',') : '0';
    }

    function fromCode(counts) {
        if (!Array.isArray(counts) || Array.from(counts).some(n => !Number.isSafeInteger(n) || n < 0)) {
            throw new RangeError('Each forest code entry must be a nonnegative integer.');
        }
        let last = counts.length;
        while (last && counts[last - 1] === 0) last--;
        if (!last) return [1];
        const roots = [];
        let nextLeaf = last + 1;
        // Each parent on the left branch above j takes the next component
        // on its right as its other child. Process larger leaf labels first.
        for (let j = last; j > 0; j--) {
            let tree = j;
            for (let n = 0; n < counts[j - 1]; n++) {
                tree = [tree, roots.length ? roots.pop() : nextLeaf++];
            }
            roots.push(tree);
        }
        return roots.reverse();
    }

    function replace(tree, oldNode, newNode) {
        if (tree === oldNode) return newNode;
        if (!Array.isArray(tree)) return tree;
        const left = replace(tree[0], oldNode, newNode);
        const right = replace(tree[1], oldNode, newNode);
        return left === tree[0] && right === tree[1] ? tree : [left, right];
    }

    // Beyond the final nontrivial component the infinite tail consists of
    // singleton leaves. A join touching i cannot reach past this bound.
    function windowEnd(forest, i = 1) {
        if (!Number.isSafeInteger(i) || i < 1) throw new RangeError('Choose a positive integer index.');
        let end = i + 1;
        for (const tree of forest) {
            if (Array.isArray(tree)) end = Math.max(end, leaf(tree, 1) + 1);
        }
        return end;
    }

    function withLeaves(forest, lastLeaf) {
        const components = forest.slice();
        let last = components.length ? leaf(components.at(-1), 1) : 0;
        while (last < lastLeaf) components.push(++last);
        return components;
    }

    function enumerateCovers(forest, lastLeaf, i) {
        if (!Number.isSafeInteger(lastLeaf) || lastLeaf < 1) throw new RangeError('Choose a positive leaf index.');
        const components = withLeaves(forest, lastLeaf);
        const outputs = [];
        for (let index = 0; index + 1 < components.length; index++) {
            if (leaf(components[index + 1], 1) > lastLeaf) break;
            const joined = [components[index], components[index + 1]];
            const prefix = components.slice(0, index);
            const suffix = components.slice(index + 2);

            function visit(tree, active, move, history, pivot) {
                const interval = [leaf(active, 0), leaf(active, 1)];
                // Each new active subtree spans a strictly smaller interval.
                // Once it excludes i, no later stop can give a cover at i.
                if (i !== null && (i < interval[0] || i >= interval[1])) return;
                const result = [...prefix, tree, ...suffix];
                const steps = [...history, { forest: result, active: interval, move, pivot }];
                outputs.push({ forest: result, interval, steps });

                // Left moves are permitted along the active node's left
                // spine; right moves run down its right spine (Def. 4.3).
                for (let node = active; Array.isArray(node[0]); node = node[0]) {
                    const [[r, s], t] = node;
                    const next = [s, t];
                    visit(replace(tree, node, [r, next]), next, 'Left rotation', steps, [leaf(node,0),leaf(node,1)]);
                }
                for (let node = active; Array.isArray(node[1]); node = node[1]) {
                    const [r, [s, t]] = node;
                    const next = [r, s];
                    visit(replace(tree, node, [next, t]), next, 'Right rotation', steps, [leaf(node,0),leaf(node,1)]);
                }
            }

            visit(joined, joined, 'Join', []);
        }
        return outputs;
    }

    function allCovers(forest, lastLeaf) {
        return enumerateCovers(forest, lastLeaf, null);
    }

    function covers(forest, i) {
        return enumerateCovers(forest, windowEnd(forest, i), i);
    }

    function accepts(previous, next, rule, endpoint = 'left') {
        if (!previous) return true;
        if (endpoint === 'right') return rule === 'h' ? previous[1] < next[1] : previous[1] >= next[1];
        return rule === 'h' ? previous[0] <= next[0] : previous[0] > next[0];
    }

    function chains(forest, i, length, rule, endpoint = 'left') {
        const result = [];
        function extend(current, path) {
            if (path.length === length) {
                result.push(path);
                return;
            }
            for (const cover of covers(current, i)) {
                if (accepts(path.at(-1)?.interval, cover.interval, rule, endpoint)) {
                    extend(cover.forest, [...path, cover]);
                }
            }
        }
        extend(forest, []);
        return result;
    }

    const example = fromCode([1, 0, 1]);
    return { example, key, code, fromCode, leaf, windowEnd, withLeaves, allCovers, covers, accepts, chains };
})();
