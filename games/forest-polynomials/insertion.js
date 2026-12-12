window.mountInsertion = function mountInsertion(root, ui) {
    'use strict';
    const { draw, forest, i, code, button, complete } = ui;
    const { availableRoots, assess, insert, indexedForest } = InsertionEngine;
    const display = values => values.join(' ') || 'ε';
    const size = code(forest).split(',').reduce((n, v) => n + Number(v), 0);
    const formatLetter = ({ value, sign }) => value + (sign > 0 ? '[1]' : sign < 0 ? '[−1]' : '');
    let word = [];
    let p, trace, turn, phase, picked, catalogue, lastResult;

    root.innerHTML = `
        <div class="fg-title-row">
            <div><h2>Word insertion</h2>
                <p>Work through one insertion. Then compare all readings and positions to recover the Monk rule.</p>
            </div>
        </div>
        <ol class="ins-stages" aria-label="Insertion stages">
            <li data-ins="read-step">Read the word</li>
            <li data-ins="insert-step">Insert &amp; resolve</li>
            <li data-ins="test-step">Test legality</li>
            <li data-ins="merge-step">Group by forest</li>
        </ol>
        <div class="fg-layout" data-ins="game">
            <div class="fg-work">
                <figure class="fg-figure" data-ins="figure">
                    <figcaption data-ins="caption"></figcaption>
                    <div class="fg-board" data-ins="drawing"></div>
                </figure>
                <p class="ins-label" data-ins="label"></p>
                <div data-ins="word" class="ins-word" role="group" aria-label="Current word"></div>
                <p data-ins="note" class="fg-note"></p>
                <details data-ins="history" hidden>
                    <summary>Insertion steps</summary>
                    <ol class="ins-log" data-ins="log"></ol>
                </details>
            </div>
            <div class="fg-controls">
                <h3 data-ins="heading" tabindex="-1"></h3>
                <p data-ins="instruction" class="fg-note"></p>
                <div data-ins="read" class="ins-controls">
                    <div class="fg-actions"><button type="button" data-ins="undo">Undo letter</button></div>
                    <details>
                        <summary>Enter a whole word</summary>
                        <form data-ins="whole" class="ins-controls">
                            <label>Root labels in reading order
                                <input type="text" data-ins="typed" placeholder="ex. 3 1" autocomplete="off">
                            </label>
                            <button type="submit">Use word</button>
                        </form>
                    </details>
                </div>
                <form data-ins="insert" class="ins-controls" hidden>
                    <label>Position <i>p</i> <select data-ins="slot"></select></label>
                    <label>Missing value <i>A</i> <input type="number" step="1" data-ins="a" required autocomplete="off"></label>
                    <button type="submit" class="fg-primary">Insert A<sup>[1]</sup></button>
                </form>
                <div data-ins="locate" class="fg-actions" hidden>
                    <button type="button" data-ins="stop">No repeat · erase decorations</button>
                </div>
                <div data-ins="resolve" class="ins-controls" hidden>
                    <div class="ins-interval">
                        J = [ <input type="number" data-ins="lo" aria-label="Minimum of J" autocomplete="off"> ,
                        <input type="number" data-ins="hi" aria-label="Maximum of J" autocomplete="off"> ]
                    </div>
                    <p class="ins-label" data-ins="selected"></p>
                    <div class="ins-branches">
                        <button type="button" data-ins="lower">(min J − 1)<sup>[1]</sup></button>
                        <button type="button" data-ins="higher">(max J + 1)<sup>[−1]</sup></button>
                    </div>
                    <details>
                        <summary>Which replacement applies?</summary>
                        <p>Order letters by value. For ties use a<sup>[−1]</sup> &lt; a &lt; a<sup>[1]</sup>.</p>
                        <p>If the earlier letter is smaller than the selected suffix letter, use (min J − 1)<sup>[1]</sup>. If it is larger, use (max J + 1)<sup>[−1]</sup>.</p>
                    </details>
                </div>
                <div data-ins="test" class="fg-actions" hidden>
                    <button type="button" data-ins="legal">Legal</button>
                    <button type="button" data-ins="illegal">Not legal</button>
                </div>
                <div data-ins="done" class="ins-controls" hidden>
                    <button type="button" class="fg-primary" data-ins="all">See all insertions ↓</button>
                    <button type="button" data-ins="grouped">Compare forests ↓</button>
                    <button type="button" data-ins="sum">See the Monk rule ↓</button>
                    <button type="button" data-ins="again">Try another position</button>
                </div>
                <p class="ins-feedback" role="status" data-ins="feedback"></p>
                <div class="fg-actions ins-reset">
                    <button type="button" data-ins="back" hidden>← Back</button>
                    <button type="button" data-ins="reread" hidden>Read another word</button>
                    <button type="button" data-ins="return" hidden>Return to results</button>
                </div>
            </div>
        </div>
        <div data-ins="results" hidden></div>
        <details>
            <summary>From insertion to the forest</summary>
            <p>At position p, insert the least integer A ≥ i missing from the suffix, with decoration [1]. When its value already occurs to the left, replace the earlier occurrence and repeat with its new value. Remove the decorations when the values are distinct.</p>
            <p>For a positive output, split the set of labels into maximal consecutive intervals. Each interval gives a tree whose root is its first letter in the word. Apply the same rule to the smaller labels on the left and the larger labels on the right.</p>
            <a href="https://arxiv.org/html/2611.11321v1#S5.SS1" target="_blank" rel="noopener">Insertion algorithm · Definition 5.7 ↗</a>
        </details>`;
    const el = Object.fromEntries([...root.querySelectorAll('[data-ins]')].map(node => [node.dataset.ins, node]));
    const feedback = text => { el.feedback.textContent = text; };
    function enter(next, title, instruction) {
        phase = next;
        for (const name of ['read', 'insert', 'locate', 'resolve', 'test', 'done']) el[name].hidden = next !== name;
        const step = { read: 0, insert: 1, locate: 1, resolve: 1, test: 2, done: 3 }[next];
        ['read', 'insert', 'test', 'merge'].forEach((name, j) => {
            const item = el[name + '-step'];
            if (j === step) item.setAttribute('aria-current', 'step');
            else item.removeAttribute('aria-current');
            item.classList.toggle('ins-checked', j < step);
        });
        el.heading.textContent = title;
        el.instruction.textContent = instruction;
        el.back.hidden = !['locate', 'resolve', 'test'].includes(next);
        el.reread.hidden = next === 'read' || !size;
        el.return.hidden = !lastResult || next === 'done';
        el.figure.hidden = false;
        el.results.hidden = next !== 'done';
        el.history.hidden = next === 'read' || next === 'insert';
        el.word.replaceChildren();
        feedback('');
        complete(next === 'done' || Boolean(lastResult));
    }

    function source(interactive = false) {
        el.caption.textContent = 'F · Code (' + code(forest) + ') · i = ' + i;
        el.drawing.replaceChildren(draw(forest, {
            label: 'Source forest', canonical: !interactive, onFork: interactive ? readLetter : null, read: word
        }));
    }

    function token(letter, j, action) {
        const item = action ? button('', action) : document.createElement('span');
        item.classList.add('ins-letter');
        const glyph = document.createElement('span');
        glyph.textContent = letter.value;
        if (letter.sign) {
            const sup = document.createElement('sup');
            sup.textContent = letter.sign > 0 ? '[1]' : '[−1]';
            glyph.append(sup);
        }
        item.append(glyph);
        if (j) {
            const position = document.createElement('small');
            position.textContent = j;
            item.append(position);
            item.setAttribute('aria-label', 'Position ' + j + ', letter ' + formatLetter(letter));
        }
        el.word.append(item);
        return item;
    }

    function readLetter(label) {
        if (!availableRoots(forest, word).includes(label)) {
            feedback('Fork ' + label + ' still has an unread ancestor. Read its parent first.');
            return;
        }
        word.push(label);
        read();
        if (phase === 'insert') el.slot.focus({ preventScroll: true });
        else el.drawing.querySelector('[aria-disabled="false"]')?.focus({ preventScroll: true });
    }

    function read() {
        if (word.length === size) return prepare();
        enter('read', 'Read a Sylvester word', 'Select the numbered forks in the forest. A parent must appear before its children. You can interleave different branches.');
        source(true);
        el.label.textContent = 'w  ·  ' + word.length + ' of ' + size + ' letters';
        for (let j = 0; j < size; j++) {
            const item = token({ value: word[j] ?? '·' });
            if (j >= word.length) item.classList.add('ins-blank');
        }
        el.note.textContent = 'Each fork carries the label of the rightmost leaf in its left subtree.';
        el.undo.disabled = word.length === 0;
    }

    el.whole.addEventListener('submit', event => {
        event.preventDefault();
        const raw = el.typed.value.trim();
        if (!/^\d+(?:[\s,]+\d+)*$/.test(raw)) return feedback('Separate the labels with spaces or commas.');
        const prefix = [];
        for (const label of raw.split(/[\s,]+/).map(Number)) {
            if (!availableRoots(forest, prefix).includes(label)) return feedback('After ' + display(prefix) + ', ' + label + ' is not an unread root.');
            prefix.push(label);
        }
        if (prefix.length < size) return feedback('The word still needs ' + (size - prefix.length) + ' more letters.');
        word = prefix;
        prepare();
        el.slot.focus({ preventScroll: true });
    });
    el.undo.addEventListener('click', () => { word.pop(); read(); });
    el.reread.addEventListener('click', () => { word = []; el.typed.value = ''; read(); });

    // Prefer a position that makes the replacement rule visible. Ties keep
    // the earlier position so that the reader has a suffix to inspect.
    function prepare(requested) {
        el.slot.replaceChildren();
        let best = 1;
        let score = -1;
        for (let k = 1; k <= size + 1; k++) {
            const result = insert(word, i, k);
            const rank = result.steps.length * 2 + Number(assess(result.output).legal);
            if (rank > score) { score = rank; best = k; }
            const option = document.createElement('option');
            option.value = String(k);
            option.textContent = k + (k <= size ? ' · before ' + word[k - 1] : ' · at the end');
            el.slot.append(option);
        }
        el.slot.value = String(requested ?? best);
        setup();
    }

    function setup() {
        p = Number(el.slot.value);
        trace = insert(word, i, p);
        turn = 0;
        enter('insert', 'Find the inserted letter', 'Choose a gap p. Find the smallest integer A ≥ ' + i + ' absent from the suffix starting at p. Ignore letters before the gap.');
        source();
        el.label.textContent = 'w = ' + display(word) + '   ·   p = ' + p;
        for (let j = 0; j <= size; j++) {
            if (j === p - 1) {
                const gap = token({ value: 'A' });
                gap.classList.add('ins-gap');
            }
            if (j < size) {
                const item = token({ value: word[j] });
                if (j >= p - 1) item.classList.add('ins-suffix');
            }
        }
        el.note.textContent = p > size ? 'The suffix is empty. All letters are to the left of the gap.'
            : 'The shaded letters form the suffix. A letter may repeat in the prefix.';
        el.a.value = '';
        el.history.open = false;
    }
    el.slot.addEventListener('change', setup);
    el.insert.addEventListener('submit', event => {
        event.preventDefault();
        const value = el.a.valueAsNumber;
        if (value !== trace.A) {
            if (!Number.isInteger(value) || value < i) return feedback('Use an integer at least ' + i + '.');
            if (word.includes(value, p - 1)) return feedback(value + ' already occurs in the suffix. Try a larger value.');
            return feedback('A smaller value is also missing. Start at ' + i + ' and stop at the first gap.');
        }
        locate();
    });

    function log() {
        el.log.replaceChildren();
        function add(text) {
            const li = document.createElement('li');
            li.textContent = text;
            el.log.append(li);
        }
        add('Insert ' + trace.A + '[1] at p = ' + p + ' in ' + display(word) + '.');
        for (const step of trace.steps.slice(0, turn)) {
            const compared = step.letters[step.t - 1];
            add('At r = ' + step.r + ', J = [' + step.lo + ', ' + step.hi + ']. ' + step.q +
                (step.sign > 0 ? ' < ' : ' > ') + formatLetter(compared) + ' at t = ' + step.t +
                '. Replace ' + step.q + ' by ' + formatLetter(step) + '.');
        }
    }

    function decorated(selecting) {
        const step = trace.steps[turn];
        const letters = step?.letters ?? trace.decorated;
        const j = step?.j ?? trace.steps.at(-1)?.r ?? p;
        el.label.textContent = 'p = ' + p + '   ·   q = ' + letters[j - 1].value + '   ·   j = ' + j +
            (selecting ? '   ·   r = ' + step.r : '');
        letters.forEach((letter, index) => {
            const k = index + 1;
            const item = token(letter, k, () => {
                if (selecting) {
                    if (k <= step.r) return feedback('The suffix starts just after position ' + step.r + '.');
                    picked = k;
                    feedback('');
                    el.selected.textContent = 't = ' + k + '   ·   compare ' + step.q + ' with ' + formatLetter(letter);
                    [...el.word.children].forEach((node, pos) => node.setAttribute('aria-pressed', String(pos === index)));
                } else if (step && k === step.r) resolve();
                else if (k >= j) feedback('Look strictly to the left of position ' + j + '.');
                else feedback('Look for the same numerical value as the gold letter, ignoring decorations.');
            });
            if (k === j) item.classList.add('ins-current');
            if (selecting && k === step.r) item.classList.add('ins-earlier');
            if (selecting && k > step.r) item.classList.add('ins-suffix');
        });
        log();
    }

    function locate() {
        enter('locate', 'Is there a collision?', 'Select the earlier letter with the same value as the gold letter. If there is none, erase the decorations.');
        decorated(false);
        el.note.textContent = 'Small numbers mark positions. The gold letter is at j. Its numerical value is q.';
    }

    function resolve() {
        picked = null;
        enter('resolve', 'Resolve collision ' + (turn + 1), 'Find the maximal interval J of consecutive values in the shaded suffix containing q. Select the first letter in that suffix whose value lies in J. Then choose the replacement for the earlier letter.');
        decorated(true);
        el.lo.value = el.hi.value = '';
        el.selected.textContent = 'Select the first suffix letter in J.';
        el.note.innerHTML = 'Use numerical values to find J. For the comparison, a<sup>[−1]</sup> &lt; a &lt; a<sup>[1]</sup>. A smaller earlier letter goes below J, a larger one goes above J.';
    }

    function replace(sign) {
        const step = trace.steps[turn];
        if (el.lo.valueAsNumber !== step.lo || el.hi.valueAsNumber !== step.hi) {
            return feedback('Check both endpoints. Begin at ' + step.q + ' and extend in both directions until a neighboring value is missing.');
        }
        if (picked !== step.t) return feedback('Read from left to right after r = ' + step.r + '. Stop at the first value in J, even if another value is smaller.');
        if (sign !== step.sign) return feedback('Compare ' + step.q + ' with ' + formatLetter(step.letters[step.t - 1]) +
            '. A smaller earlier letter goes below J, a larger one goes above J.');
        turn++;
        locate();
        feedback('Replaced the earlier ' + step.q + ' by ' + formatLetter(step) + '. Now look to its left.');
    }
    el.lower.addEventListener('click', () => replace(1));
    el.higher.addEventListener('click', () => replace(-1));
    el.stop.addEventListener('click', () => {
        if (turn < trace.steps.length) return feedback('A repeat remains. Find the earlier copy of the gold value.');
        test();
    });

    function test() {
        enter('test', 'Is the output word legal?', 'Start a new decreasing run at every ascent. In run k, each letter must be at least k. A nonpositive letter always fails.');
        el.figure.hidden = true;
        el.label.textContent = 'Output · Φ' + sub(i) + '(' + display(word) + ', ' + p + ')';
        for (const [j, run] of assess(trace.output).runs.entries()) {
            const card = token({ value: display(run) });
            const number = document.createElement('small');
            number.textContent = 'run ' + (j + 1);
            card.append(number);
        }
        el.note.textContent = 'The decorations are gone. Read the smallest letter of each run and compare it with its run number.';
    }

    function classify(legal) {
        const status = assess(trace.output);
        const reason = status.legal ? 'Every run meets its lower bound.'
            : 'In run ' + status.failure.run + ', the letter ' + status.failure.value + ' is smaller than ' + status.failure.run + '.';
        if (legal !== status.legal) return feedback(reason + ' Try again.');
        lastResult = { word: [...word], p, trace };
        enter('done', legal ? 'Legal output' : 'Output excluded', reason);
        log();
        const positive = trace.output.every(v => v > 0);
        el.figure.hidden = !positive;
        if (positive) {
            const target = indexedForest(trace.output);
            el.caption.textContent = 'G · Code (' + code(target) + ')' + (legal ? '' : ' · excluded for this word');
            el.drawing.replaceChildren(draw(target, { canonical: true, label: 'Forest of the output word' }));
        }
        el.label.textContent = 'w = ' + display(word) + '  ·  i = ' + i + '  ·  p = ' + p;
        trace.output.forEach(value => token({ value }));
        el.note.textContent = positive ? 'The first letter in each block of consecutive values gives the root of its tree.'
            : 'There is no indexed forest for this word because its labels are not all positive.';
        catalogue ??= InsertionEngine.enumerate(forest, i);
        const selected = catalogue.rows.find(row => row.p === p && display(row.source.word) === display(word));
        window.mountInsertionResults(el.results, ui, catalogue, selected, row => {
            word = [...row.source.word];
            prepare(row.p);
            el.game.scrollIntoView({ block: 'start' });
            el.slot.focus({ preventScroll: true });
        });
        el.all.textContent = catalogue.rows.length === 1 ? 'See insertion ↓' : 'See all ' + catalogue.rows.length + ' insertions ↓';
        el.grouped.textContent = catalogue.groups.length === 1 ? 'See the forest group ↓' : 'Compare ' + catalogue.groups.length + ' forests ↓';
        el.instruction.textContent += ' All readings and positions have now been checked.';
    }
    const sub = k => String(k).replace(/\d/g, d => '₀₁₂₃₄₅₆₇₈₉'[d]);
    el.legal.addEventListener('click', () => classify(true));
    el.illegal.addEventListener('click', () => classify(false));
    el.again.addEventListener('click', () => prepare(p));
    el.return.addEventListener('click', () => {
        ({ word, p, trace } = lastResult);
        turn = trace.steps.length;
        classify(assess(trace.output).legal);
        jump(el.results.querySelector('[data-res="title"]'));
    });
    function jump(target) {
        target.scrollIntoView({ block: 'start' });
        target.focus({ preventScroll: true });
    }
    el.all.addEventListener('click', () => jump(el.results.querySelector('[data-res="title"]')));
    el.grouped.addEventListener('click', () => jump(el.results.querySelector('[data-res="group-title"]')));
    el.sum.addEventListener('click', () => jump(el.results.querySelector('[data-res="monk"]')));
    el.back.addEventListener('click', () => {
        if (phase === 'resolve' || phase === 'test') locate();
        else if (turn) { turn--; resolve(); }
        else setup();
    });
    read();
};
