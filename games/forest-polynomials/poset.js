window.mountPoset = function mountPoset(root, ui) {
    const engine = ForestEngine;
    const limit = Math.max(5, engine.windowEnd(ui.forest));
    const initial = ui.pad(ui.forest, limit);
    const ancestry = [initial];
    const gallery = new Map();
    let trace = [];
    const pageSize = 5;
    let all = [];
    let found;
    let page = 0;
    root.innerHTML = `
        <div class="fg-title-row"><div><h2>Build a cover</h2>
        <p>Join two adjacent components, then stop or rotate. Each stopping point gives a cover of the starting forest.</p></div></div>
        <div class="fg-layout" data-p="board">
          <div class="fg-work">
            <div class="fg-board fg-pair"><figure><figcaption>Starting forest</figcaption><div data-p="base"></div></figure>
            <figure data-p="result" hidden><figcaption data-p="caption"></figcaption><div data-p="target"></div></figure></div>
            <div class="fg-path" data-p="path"></div><p class="fg-note" data-p="prompt"></p>
          </div>
          <div class="fg-controls">
            <form data-p="verify" hidden>
              <h3 tabindex="-1">Read the interval [a, b)</h3>
              <div class="fg-endpoints"><label>Leftmost leaf <input name="a" type="number" min="1" required></label>
              <label>Rightmost leaf <input name="b" type="number" min="1" required></label></div>
              <button class="fg-primary" data-p="record">Record cover</button>
            </form>
            <div class="fg-branch-title"><h3 data-p="heading" tabindex="-1"></h3><span data-p="progress"></span></div>
            <div data-p="moves"></div>
            <p role="status" data-p="feedback"></p>
            <div class="fg-actions" data-p="back"></div>
          </div>
        </div>
        <details><summary>Which rotations are allowed?</summary>
        <p>Write A ∨ B for a join. Starting at the active node, follow left children to choose a subtree (A ∨ B) ∨ C. A left Tamari move turns it into A ∨ (B ∨ C) and activates the root of B ∨ C. Along the right branch, the reverse move activates the root of A ∨ B. The ring marks the new active node after each move.</p>
        <p>When you stop, the smallest and largest leaf below the ring give a and b. A forest with one more internal node covers the source if one of these constructions reaches it. Taking chains of covers gives the partial order.</p></details>
        <div class="fg-register"><h3>Your Hasse diagram</h3><p data-p="window"></p><div data-p="pages" class="fg-actions"></div>
        <div class="fg-scroll"><div data-p="hasse" class="fg-hasse" hidden>
        <div data-p="gallery"></div><div data-p="edges"></div><div data-p="origin" class="fg-origin"></div>
        </div></div></div>`;
    const el = Object.fromEntries([...root.querySelectorAll('[data-p]')].map(n => [n.dataset.p,n]));
    const form = el.verify;
    const span = (a,b) => a === b ? String(a) : a + '–' + b;
    function moveLabel(step) {
        const [a,b] = step.active;
        if (step.move !== 'Join') return step.move + ' at ' + span(...step.pivot);
        const joined = step.forest.find(t => engine.leaf(t,0) === a);
        const middle = engine.leaf(joined[0],1);
        return 'Join ' + span(a,middle) + ' with ' + span(middle+1,b);
    }
    function resetBase() {
        trace = [];
        page = 0;
        const base = ancestry.at(-1);
        const key = engine.key(base);
        if (!gallery.has(key)) gallery.set(key, new Map());
        found = gallery.get(key);
        all = engine.allCovers(base, limit).map(edge => ({
            steps: edge.steps,
            key: engine.key(edge.forest)
        }));
        render();
        renderGallery();
    }

    // Covers with a common prefix share the same step objects in the engine.
    // Count all stops below each move, including the stop at the move itself.
    function branches() {
        const counts = new Map();
        const step = trace.at(-1);
        for (const edge of all) {
            if (step && edge.steps[trace.length-1] !== step) continue;
            const next = edge.steps[trace.length];
            if (!next) continue;
            if (!counts.has(next)) counts.set(next, { total: 0, recorded: 0 });
            const branch = counts.get(next);
            branch.total++;
            if (found.has(edge.key)) branch.recorded++;
        }
        return [...counts].map(([move, count]) => ({
            label: moveLabel(move),
            ...count,
            choose() {
                trace.push(move);
                render();
                const heading = form.hidden ? el.heading : form.querySelector('h3');
                heading.focus({ preventScroll: true });
            }
        }));
    }

    function markLeaves() {
        const a = form.elements.a.value;
        const b = form.elements.b.value;
        for (const group of el.target.querySelectorAll('[data-leaf]')) {
            const selected = group.dataset.leaf === a || group.dataset.leaf === b;
            group.setAttribute('aria-pressed', String(selected));
        }
        el.feedback.textContent = '';
    }
    form.addEventListener('input', markLeaves);
    function pick(n) {
        if (!form.elements.a.value || form.elements.b.value) {
            form.elements.a.value = n;
            form.elements.b.value = '';
        } else form.elements.b.value = n;
        markLeaves();
    }
    function returnToJoin() {
        trace = [];
        render();
        el.heading.focus({ preventScroll: true });
        const bounds = el.board.getBoundingClientRect();
        if (bounds.top < 0 || bounds.top > window.innerHeight / 2) {
            el.board.scrollIntoView({ block: 'start' });
        }
    }
    function render() {
        const base = ancestry.at(-1);
        const step = trace.at(-1);
        const choices = branches();
        const recorded = step && found.get(engine.key(step.forest));
        el.result.hidden = !step;
        el.base.replaceChildren(ui.draw(base, {
            label: 'Source ' + ui.format(base),
            joins: step ? undefined : choices
        }));
        const directJoin = step?.move === 'Join';
        el.record.textContent = directJoin ? 'Record direct cover' : 'Record cover';
        form.hidden = !step || Boolean(recorded);
        form.reset();
        form.elements.a.max = form.elements.b.max = limit;
        el.target.replaceChildren();
        if (step) {
            el.caption.textContent = directJoin ? 'Cover by direct join' : 'Cover after ' + step.move.toLowerCase();
            el.target.append(ui.draw(step.forest, {
                active: step.active, onLeaf: recorded ? undefined : pick, label: 'Cover ' + ui.format(step.forest)
            }));
        }
        el.path.textContent = ancestry.map(ui.format).join(' ⋖ ') + (step ? ' ⋖ ' + ui.format(step.forest) : '');
        if (recorded) {
            el.prompt.textContent = 'Already recorded with interval [' + recorded.interval.join(', ') + ').';
        } else if (step) {
            el.prompt.textContent = 'Select the leftmost and rightmost leaves below the ring, in that order.';
        } else {
            el.prompt.textContent = choices.length ? 'Select a + between two components or choose a join from the list.' : 'All visible leaves belong to one tree.';
        }
        el.heading.textContent = step ? (recorded ? 'Continue rotating' : 'Optional rotations') : 'Choose a join';
        el.progress.textContent = found.size + ' / ' + all.length + ' found';
        el.moves.replaceChildren();
        for (const choice of choices) {
            const move = ui.button(choice.label, choice.choose);
            const count = document.createElement('span');
            const done = choice.recorded === choice.total;
            count.textContent = (done ? '✓ ' : '') + choice.recorded + ' / ' + choice.total;
            move.setAttribute('aria-label', choice.label + ', ' + choice.recorded + ' of ' + choice.total + ' covers found');
            move.append(count);
            el.moves.append(move);
        }
        if (!choices.length) {
            el.heading.textContent = step ? 'End of this branch' : 'Top of the diagram';
            el.moves.textContent = step ? 'No further rotation is possible.' : 'Go back to explore another branch.';
        }
        el.feedback.textContent = '';
        el.back.replaceChildren();
        if (trace.length > 1) el.back.append(ui.button('Undo rotation',() => { trace.pop(); render(); }));
        if (step) el.back.append(ui.button('Back to joins',returnToJoin));
        if (ancestry.length > 1) el.back.append(ui.button('Previous forest',() => { ancestry.pop(); resetBase(); }));
    }
    function renderGallery() {
        const base = ancestry.at(-1);
        el.window.textContent = found.size + ' of ' + all.length + ' covers from ' + ui.format(base) + ' within leaves 1–' + limit + '.';
        el.gallery.replaceChildren();
        el.hasse.hidden = !found.size;
        const shown = [...found.values()].slice(page*pageSize,(page+1)*pageSize);
        el.pages.replaceChildren();
        if (found.size > pageSize) {
            const prev = ui.button('Previous covers',() => { page--; renderGallery(); });
            const next = ui.button('Next covers',() => { page++; renderGallery(); });
            prev.disabled = !page; next.disabled = (page+1)*pageSize >= found.size;
            el.pages.append(prev,(page+1) + ' / ' + Math.ceil(found.size/pageSize),next);
        }
        el.hasse.style.minWidth = Math.max(1,shown.length)*150 + 'px';
        el.gallery.style.gridTemplateColumns = 'repeat(' + Math.max(1,shown.length) + ', minmax(0, 1fr))';
        for (const edge of shown) {
            const tile = ui.button('',() => {
                ancestry.push(edge.forest);
                resetBase();
                root.scrollIntoView({ block: 'start' });
            });
            tile.append(ui.draw(edge.forest,{active:edge.interval}), ui.format(edge.forest) + ' · [' + edge.interval.join(', ') + ')', document.createElement('br'), 'Explore its covers →');
            el.gallery.append(tile);
        }
        el.edges.replaceChildren();
        if (found.size) {
            const ns = 'http://www.w3.org/2000/svg';
            const connectors = document.createElementNS(ns,'svg');
            const width = shown.length * 150;
            connectors.setAttribute('viewBox','0 0 ' + width + ' 38');
            connectors.setAttribute('preserveAspectRatio','none');
            connectors.setAttribute('aria-hidden','true');
            for (let j = 0; j < shown.length; j++) {
                const line = document.createElementNS(ns,'line');
                line.setAttribute('x1',75 + 150*j); line.setAttribute('y1',0);
                line.setAttribute('x2',width/2); line.setAttribute('y2',38);
                connectors.append(line);
            }
            el.edges.append(connectors);
            el.origin.replaceChildren(ui.draw(base),ui.format(base));
        }
    }
    form.addEventListener('submit', event => {
        event.preventDefault();
        const step = trace.at(-1);
        if (!step || form.hidden) return;
        const [a,b] = step.active;
        if (Number(form.elements.a.value) !== a || Number(form.elements.b.value) !== b) {
            el.feedback.textContent = Number(form.elements.a.value) !== a
                ? 'Check the left endpoint. Follow the left branch from the ring all the way down.'
                : 'Check the right endpoint. Follow the right branch from the ring all the way down.';
            return;
        }
        const key = engine.key(step.forest);
        found.set(key,{forest:step.forest,interval:step.active});
        page = Math.floor((found.size-1)/pageSize);
        ui.complete();
        renderGallery();
        returnToJoin();
        el.feedback.textContent = 'Recorded ' + ui.format(step.forest) + ' with interval [' + a + ', ' + b + ').'
            + (found.size === all.length ? ' All covers in this window found.' : '');
    });
    resetBase();
};
