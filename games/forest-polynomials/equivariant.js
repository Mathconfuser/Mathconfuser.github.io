window.mountEquivariant = function mountEquivariant(root, ui) {
    const { forest, i, code, draw, format } = ui;
    const engine = EquivariantMonk;
    const { key, leaf } = ForestEngine;
    const targets = engine.targets(forest, i);
    // A vanishing diagonal is still worth computing, but is absent from the product.
    const diag = targets.find(t => t.kind === 'Diagonal') || engine.diagonal(forest, i);
    const moves = targets.filter(t => t.kind === 'Same-size move');
    const ordinary = targets.filter(t => t.kind === 'Ordinary cover');
    const questions = [diag, ...moves];
    const lastLeaf = Math.max(i + 1, leaf(forest.at(-1), 1) + (moves.length ? 1 : 0));
    const span = ([a, b]) => a + '–' + b;
    const interval = ([a, b]) => '[' + a + ', ' + b + ')';
    const subscript = n => String(n).replace(/\d/g, d => '₀₁₂₃₄₅₆₇₈₉'[d]);
    const parameter = n => 't' + subscript(n);
    const weight = t => engine.expression(t).replace(/t(\d+)/g, (_, n) => parameter(n));
    const label = f => 'Code ' + format(f);
    let current = 0;
    ui.complete(false);

    root.innerHTML = `
        <div class="fg-title-row">
            <div><h2>Equivariant Monk rule</h2>
                <p>The product has three parts. Compute the diagonal and off-diagonal coefficients. The ordinary covers are filled in.</p>
            </div>
        </div>
        <ol class="eq-parts">
            <li data-eq="part-diag">
                <strong>Diagonal</strong> · G = F
                <div class="eq-math">∑<sub>k = 1</sub><sup>i</sup> (t<sub>w<sub>F</sub>(k)</sub> − t<sub>k</sub>)</div>
                Turn F into a noncrossing partition, then read the first <i>i</i> images of its permutation.
            </li>
            <li data-eq="part-off">
                <strong>Off-diagonal</strong> · |G| = |F|, G ≠ F
                <div class="eq-math">t<sub>p</sub> − t<sub>q</sub> &nbsp; (p &gt; q)</div>
                Keep moves with <i>i</i> in the active interval. Read <i>p</i> and <i>q</i> from the source.
            </li>
            <li>
                <strong>Ordinary covers</strong> · |G| = |F| + 1
                <div class="eq-math">1 &nbsp; for each cover at <i>i</i></div>
                Join adjacent trees, with or without allowed rotations. Keep intervals containing <i>i</i>.
            </li>
        </ol>
        <div class="fg-layout">
            <div class="fg-work">
                <div class="fg-board fg-canvases" data-eq="board">
                    <figure class="fg-figure">
                        <figcaption data-eq="source-label"></figcaption>
                        <div data-eq="source"></div>
                    </figure>
                    <figure class="fg-figure fg-preview" data-eq="target-figure" hidden>
                        <figcaption data-eq="target-label"></figcaption>
                        <div data-eq="target"></div>
                    </figure>
                </div>
                <div class="eq-notation" data-eq="notation" hidden>
                    <div data-eq="blocks"></div>
                    <div data-eq="cycles" hidden></div>
                </div>
                <div class="eq-positions" data-eq="positions" role="group" aria-label="Permutation by position" hidden></div>
                <p class="fg-path" data-eq="move"></p>
                <p class="fg-note" data-eq="clue"></p>
                <details data-eq="permutation">
                    <summary>Why this gives w<sub>F</sub></summary>
                    <p>Cut the left edge of every internal node that is a right child. The leaves that remain connected form a block. Read each block as a decreasing cycle. Each leaf maps to the next smaller leaf in its block, and the smallest maps to the largest.</p>
                    <a href="https://arxiv.org/html/2611.11321v1#S2.SS1" target="_blank" rel="noopener">Definitions 2.15–2.16 ↗</a>
                </details>
                <details data-eq="rule">
                    <summary>How to find and weight off-diagonal forests</summary>
                    <p>Write A ∨ B for a join. At a fork v, the purple label γ(v) is the rightmost leaf under its left child. R(v) is the rightmost leaf of the entire subtree at v.</p>
                    <ol class="eq-rule">
                        <li><b>Root or left child.</b> At v of shape (A ∨ B) ∨ C, join B and C to form U and replace v by A ∨ U.
                            <p>Climb from v to the highest node x with the same <b>leftmost</b> leaf. Take q = γ(v). If x is a component root, take p = R(x). Otherwise take p = γ(x).</p>
                        </li>
                        <li><b>Right child.</b> At v of shape A ∨ (B ∨ C), join A and B to form U and replace v by U ∨ C.
                            <p>Climb from v to the highest node x with the same <b>rightmost</b> leaf. Take p = γ(v) and q = γ(x).</p>
                        </li>
                    </ol>
                    <p>In either case, U may be the direct join or the result of allowed rotations on that join. Its final active node spans leaves a through b. Keep the forest exactly when a ≤ i &lt; b. Its coefficient is t<sub>p</sub> − t<sub>q</sub>.</p>
                    <a href="https://arxiv.org/html/2611.11321v1#S4.SS3" target="_blank" rel="noopener">Definitions 4.17–4.18 and Theorem 4.19 ↗</a>
                </details>
            </div>
            <div class="fg-controls">
                <div class="eq-progress" data-eq="progress"></div>
                <h3 data-eq="heading" tabindex="-1"></h3>
                <p class="fg-note" data-eq="instruction"></p>
                <div class="eq-steps" data-eq="steps">
                    <button type="button" class="fg-primary" data-eq="partition">Show noncrossing partition →</button>
                    <button type="button" class="fg-primary" data-eq="permute" hidden>Show permutation →</button>
                    <button type="button" class="eq-back" data-eq="back" hidden></button>
                </div>
                <div class="eq-reading" data-eq="reading" hidden>
                    <div data-eq="term" aria-live="polite"></div>
                    <div class="eq-sum" data-eq="terms"></div>
                    <button type="button" data-eq="next-term">Read next column →</button>
                </div>
                <div class="eq-gallery" role="group" aria-label="Same-size candidates" data-eq="gallery" hidden></div>
                <div class="fg-actions" data-eq="actions" hidden>
                    <button type="button" data-eq="check" class="fg-primary">Check forests</button>
                </div>
                <form data-eq="entry" class="eq-entry" hidden>
                    <label>Coefficient <input data-eq="answer" type="text" maxlength="240" autocomplete="off" spellcheck="false" placeholder="ex. t5 - t1"></label>
                    <button type="submit" class="fg-primary">Check coefficient</button>
                </form>
                <p class="fg-note" data-eq="feedback" role="status"></p>
                <div class="eq-worked" data-eq="worked"></div>
                <div class="fg-actions" data-eq="restart" hidden><button type="button" data-eq="again">Play again</button></div>
            </div>
        </div>
        <div class="eq-product" data-eq="expansion" hidden>
            <h3>Completed product</h3>
            <p class="fg-formula" data-eq="sum"></p>
        </div>
        <div class="eq-ordinary">
            <h3>Ordinary covers <span data-eq="count"></span></h3>
            <div class="eq-covers" data-eq="covers" role="region" aria-label="Ordinary covers and their coefficients" tabindex="0"></div>
        </div>`;
    const view = Object.fromEntries([...root.querySelectorAll('[data-eq]')].map(el => [el.dataset.eq, el]));
    function diagram(f, active) {
        return draw(ui.pad(f, lastLeaf), { active, canonical: true, label: label(f) });
    }

    view.count.textContent = '· ' + ordinary.length + ' included automatically';
    for (const t of ordinary) {
        const figure = document.createElement('figure');
        const caption = document.createElement('figcaption');
        const coefficient = document.createElement('strong');
        coefficient.textContent = 'Coefficient 1';
        caption.append(label(t.forest) + ' · ' + interval(t.interval), coefficient);
        figure.append(draw(t.forest, { active: t.interval, label: label(t.forest) }), caption);
        view.covers.append(figure);
    }

    function polynomial(f) {
        const term = document.createElement('span');
        const sub = document.createElement('sub');
        sub.textContent = format(f);
        term.append('𝔓', sub);
        return term;
    }

    function complete() {
        ui.complete();
        if (!moves.length) {
            view.steps.hidden = view.reading.hidden = view.positions.hidden = true;
            view.clue.textContent = 'The diagonal sum uses the first ' + i + (i === 1 ? ' image' : ' images') + ' of the permutation.';
        }
        view.heading.textContent = 'Equivariant Monk complete';
        view.instruction.textContent = moves.length ? 'All same-size coefficients are accounted for.'
            : 'No off-diagonal move has an interval containing ' + i + '. Only the diagonal needed checking.';
        view.entry.hidden = true;
        view.restart.hidden = false;
        view.expansion.hidden = false;
        view.sum.append(polynomial(forest), ' 𝔖', Object.assign(document.createElement('sub'), { textContent: 's' + subscript(i) }), ' = ');
        targets.forEach((t, index) => {
            if (index) view.sum.append(' + ');
            if (t.kind !== 'Ordinary cover') view.sum.append('(' + weight(t) + ')');
            view.sum.append(polynomial(t.forest));
        });
        view.again.focus({ preventScroll: true });
    }

    function showTarget(f, active) {
        view['target-figure'].hidden = !f;
        if (!f) return;
        view['target-label'].textContent = 'G · ' + label(f);
        view.target.replaceChildren(diagram(f, active));
    }

    // A move at a neighboring index may fail the interval test here.
    // For a short comb also offer a different component split of the same size.
    function candidates() {
        const pool = new Map(moves.map(t => [key(t.forest), t.forest]));
        function add(f) {
            if (key(f) !== key(forest) && pool.size < moves.length + 2) pool.set(key(f), f);
        }
        for (const j of [i - 1, i + 1]) {
            if (j < 1) continue;
            for (const t of engine.sameSize(forest, j)) add(t.forest);
        }
        if (pool.size === moves.length) {
            const counts = code(forest).split(',').map(Number);
            counts[counts.findIndex(n => n > 0)]--;
            // Start a separate fork on the final two leaves of the diagram.
            while (counts.length < lastLeaf - 2) counts.push(0);
            counts.push(1);
            add(ForestEngine.fromCode(counts));
        }
        return [...pool.values()].sort((a, b) => code(a).localeCompare(code(b), 'en', { numeric: true }));
    }

    function findMoves() {
        guide.finish();
        view.source.replaceChildren(diagram(forest));
        view.entry.hidden = true;
        view.gallery.hidden = view.actions.hidden = false;
        view.heading.textContent = 'Find the off-diagonal forests';
        view.instruction.textContent = 'Select all same-size forests G ≠ F obtained by a move with a ≤ ' + i + ' < b.';
        view.move.textContent = 'Keep the component boundaries fixed.';
        view.clue.textContent = 'At a root or left child, regroup (A ∨ B) ∨ C as A ∨ (B ∨ C). At a right child, reverse this pattern. You may rotate the new inner join before testing its active interval.';
        const picked = new Set();
        for (const f of candidates()) {
            const id = key(f);
            const card = ui.button('', () => {
                view.feedback.textContent = '';
                if (picked.has(id)) picked.delete(id);
                else picked.add(id);
                card.setAttribute('aria-pressed', String(picked.has(id)));
                showTarget(f);
            });
            card.dataset.forest = id;
            card.setAttribute('aria-pressed', 'false');
            card.append(draw(ui.pad(f, lastLeaf), { label: label(f) }), label(f));
            view.gallery.append(card);
        }
        view.check.addEventListener('click', () => {
            const required = new Set(moves.map(t => key(t.forest)));
            const extra = [...picked].filter(id => !required.has(id)).length;
            const missing = [...required].filter(id => !picked.has(id)).length;
            if (extra || missing) {
                const notes = [];
                if (extra) notes.push(extra + ' selected ' + (extra === 1 ? 'forest has' : 'forests have') + ' zero coefficient. Check the component boundaries and the active interval.');
                if (missing) notes.push(missing + ' ' + (missing === 1 ? 'forest is' : 'forests are') + ' still missing.');
                view.feedback.textContent = notes.join(' ');
                return;
            }
            view.feedback.textContent = '';
            view.gallery.hidden = view.actions.hidden = true;
            showQuestion();
            view.answer.focus();
        });
        view.heading.focus({ preventScroll: true });
    }

    function indices(t) {
        if (!t.leftMove) return ['γ(v)', 'γ(x)'];
        return [t.componentRoot ? 'R(x)' : 'γ(x)', 'γ(v)'];
    }

    function showQuestion() {
        const t = questions[current];
        view.entry.hidden = false;
        view.answer.value = '';
        view.source.replaceChildren(diagram(forest, t.vSpan));
        const [p, q] = indices(t);
        view.heading.textContent = 'Compute the off-diagonal coefficient';
        view.instruction.innerHTML = 'Use p = ' + p + ' and q = ' + q + '. Enter the positive root t<sub>p</sub> − t<sub>q</sub>.';
        view.move.textContent = (t.leftMove ? 'Root or left child' : 'Right child') + ' · ' + i + ' ∈ ' + interval(t.interval);
        const side = t.leftMove ? 'leftmost' : 'rightmost';
        const same = t.vSpan.join() === t.xSpan.join();
        view.clue.textContent = 'In F, the gold fork v spans ' + span(t.vSpan) + '. ' +
            (same ? 'It is already the highest fork with this ' + side + ' leaf, so x = v.'
                : 'Climb to x spanning ' + span(t.xSpan) + ', keeping the ' + side + ' leaf fixed.') +
            ' Purple labels give γ.' + (t.leftMove && t.componentRoot ? ' Since x is a component root, use its rightmost leaf R(x).' : '') +
            ' In G, gold marks the active node.';
        showTarget(t.forest, t.interval);
    }

    function record(t) {
        const row = document.createElement('div');
        const title = document.createElement('strong');
        title.textContent = (t === diag ? 'Diagonal' : 'Off-diagonal') + ' · ' + format(t.forest);
        const calculation = document.createElement('span');
        if (t === diag) {
            const sum = t.prefix.map((n, j) => '(' + parameter(n) + ' − ' + parameter(j + 1) + ')').join(' + ');
            calculation.textContent = sum + ' = ' + weight(t) + (t.positive.length ? '' : ' · omitted');
        } else {
            const [p, q] = indices(t);
            calculation.textContent = 'p = ' + p + ' = ' + t.positive[0] + ',   q = ' + q + ' = ' + t.negative[0] + '   →   ' + weight(t);
        }
        row.append(title, calculation);
        view.worked.append(row);
    }

    function progress() {
        view.progress.textContent = current + ' of ' + questions.length + ' same-size coefficients computed';
        view['part-diag'].classList.toggle('eq-current', current === 0);
        view['part-off'].classList.toggle('eq-current', current > 0 && current < questions.length);
    }

    view.entry.addEventListener('submit', event => {
        event.preventDefault();
        if (view.entry.hidden) return;
        const t = questions[current];
        const answer = engine.linearForm(view.answer.value);
        if (answer === null) {
            view.feedback.textContent = 'Enter a sum or difference such as t5 - t1, or enter 0.';
            return;
        }
        if (answer !== engine.linearForm(engine.expression(t))) {
            view.feedback.textContent = t === diag
                ? 'Try again. Add the parameters for the displayed images, then subtract the parameters for 1 through ' + i + '.'
                : 'Try again. Read both indices in F. The larger index belongs to the positive term.';
            return;
        }
        view.feedback.textContent = 'Correct. ' + format(t.forest) + ' has coefficient ' + weight(t) + '.';
        record(t);
        current++;
        progress();
        if (current === questions.length) complete();
        else if (current === 1) findMoves();
        else {
            showQuestion();
            view.answer.focus({ preventScroll: true });
        }
    });
    view.again.addEventListener('click', () => window.mountEquivariant(root, ui));
    view['source-label'].textContent = 'F · ' + label(forest) + ' · i = ' + i;
    progress();
    const guide = window.mountDiagonalGuide(view, ui, diag, parameter);
};
