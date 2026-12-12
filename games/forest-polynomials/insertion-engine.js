const InsertionEngine = (() => {
    'use strict';

    // Removing a read vertex releases its two children. Each remaining
    // root is a possible next letter of a Sylvester word.
    function availableRoots(forest, prefix) {
        const read = new Set(prefix);
        const choices = [];
        function scan(tree) {
            if (!Array.isArray(tree)) return;
            const label = ForestEngine.leaf(tree[0], 1);
            if (read.has(label)) {
                scan(tree[0]);
                scan(tree[1]);
            } else choices.push(label);
        }
        forest.forEach(scan);
        return choices;
    }

    // Lemma 5.2. Within each consecutive block of labels, the first
    // letter in the word determines the root. Gaps separate components.
    function indexedForest(word, lastLeaf = 1) {
        const labels = new Set(word);
        if (labels.size !== word.length || word.some(v => !Number.isSafeInteger(v) || v < 1)) {
            throw new RangeError('A forest requires a positive injective word.');
        }
        function tree(lo, hi) {
            if (lo > hi) return lo;
            const root = word.find(value => lo <= value && value <= hi);
            return [tree(lo, root - 1), tree(root + 1, hi)];
        }
        lastLeaf = Math.max(lastLeaf, ...word.map(value => value + 1));
        const forest = [];
        let leaf = 1;
        while (leaf <= lastLeaf) {
            let end = leaf;
            while (labels.has(end)) end++;
            forest.push(tree(leaf, end - 1));
            leaf = end + 1;
        }
        return forest;
    }

    // Definition 5.5, for injective words. Keep all runs even after the
    // first failure so that the reader can inspect the full decomposition.
    function assess(word) {
        const runs = [];
        let failure = null;
        for (let k = 0; k < word.length; k++) {
            const value = word[k];
            if (!k || word[k - 1] < value) runs.push([]);
            runs.at(-1).push(value);
            if (value < runs.length && !failure) failure = { value, run: runs.length };
        }
        return { legal: !failure, runs, failure };
    }

    // Definition 5.7. All recorded positions are one-based. Only single
    // insertions need a snapshot before every replacement.
    function insert(word, i, slot, trace = true) {
        if (!Number.isSafeInteger(i) || i < 1 || !Number.isSafeInteger(slot) || slot < 1 || slot > word.length + 1) {
            throw new RangeError('Choose a positive index and a position in the word or at its end.');
        }
        let A = i;
        while (word.includes(A, slot - 1)) A++;
        const decorated = word.map(value => ({ value, sign: 0 }));
        decorated.splice(slot - 1, 0, { value: A, sign: 1 });
        const steps = [];
        let q = A;
        let j = slot;
        while (true) {
            const r = word.indexOf(q) + 1;
            if (!r || r >= j) break;
            const suffix = decorated.slice(r);
            const values = new Set(suffix.map(letter => letter.value));
            let lo = q;
            let hi = q;
            while (values.has(lo - 1)) lo--;
            while (values.has(hi + 1)) hi++;
            const t = r + 1 + suffix.findIndex(letter => lo <= letter.value && letter.value <= hi);
            const first = decorated[t - 1];
            // At equal values the decorated order is q^[-1] < q < q^[1].
            const above = q > first.value || (q === first.value && first.sign < 0);
            const value = above ? hi + 1 : lo - 1;
            const sign = above ? -1 : 1;
            if (trace) steps.push({ letters: decorated.slice(), q, j, r, lo, hi, t, value, sign });
            decorated[r - 1] = { value, sign };
            q = value;
            j = r;
        }
        return { A, steps, decorated, output: decorated.map(letter => letter.value) };
    }

    // Record every reading and every position for inspection. Only legal
    // outputs of legal readings contribute to the sets in Lemma 5.21.
    function enumerate(forest, i) {
        const sources = [];
        const rows = [];
        const groups = new Map();
        function visit(word) {
            const choices = availableRoots(forest, word);
            if (choices.length) {
                for (const label of choices) visit([...word, label]);
                return;
            }
            const source = { word, status: assess(word) };
            sources.push(source);
            for (let p = 1; p <= word.length + 1; p++) {
                const { output } = insert(word, i, p, false);
                const status = assess(output);
                const target = output.every(n => n > 0) ? indexedForest(output) : null;
                const key = target ? ForestEngine.key(target) : null;
                const row = { source, p, output, status, key };
                rows.push(row);
                if (!source.status.legal || !status.legal) continue;
                if (!groups.has(key)) groups.set(key, { key, forest: target, rows: [] });
                groups.get(key).rows.push(row);
            }
        }
        visit([]);
        return { sources, rows, groups: [...groups.values()] };
    }

    return { availableRoots, indexedForest, insert, assess, enumerate };
})();
