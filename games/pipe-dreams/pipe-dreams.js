const pipeGameEngine = (() => {
    const boardsBySize = new Map();

    function analyze(n, mask = 0) {
        if (!Number.isInteger(n) || n < 0 || n > 5) {
            throw new RangeError("Board size must be an integer from 0 to 5.");
        }
        const tileCount = n * (n - 1) / 2;
        if (!Number.isInteger(mask) || mask < 0 || mask >= 2 ** tileCount) {
            throw new RangeError("Tile mask is outside the board.");
        }

        const pipesFromAbove = Array.from({ length: n + 1 }, (_, col) => col);
        const crossedPairs = new Set();
        const cells = [];
        const exits = [];
        let nextBit = 0;
        let beta = 0;

        for (let row = 1; row <= n; row++) {
            const boundaryCol = n + 1 - row;
            let east = null;
            for (let col = boundaryCol; col >= 1; col--) {
                const north = pipesFromAbove[col];
                const bit = col === boundaryCol ? null : nextBit++;
                const selected = bit !== null && (mask & (1 << bit)) !== 0;
                let tile = "elbow";

                // An already crossed pair turns without crossing again.
                // Selecting that tile marks its turns, contributing one beta.
                if (selected) {
                    const pair = Math.min(north, east) * (n + 1) + Math.max(north, east);
                    if (crossedPairs.has(pair)) {
                        tile = "mark";
                        beta++;
                    } else {
                        tile = "cross";
                        crossedPairs.add(pair);
                    }
                }

                cells.push({ row, col, bit, tile, north, east });
                if (tile !== "cross") {
                    pipesFromAbove[col] = east;
                    east = north;
                }
            }
            exits.push(east);
        }

        return { word: exits.join(""), beta, cells };
    }

    function permutationWord(target) {
        const word = Array.isArray(target) ? target.join("") : target;
        if (typeof word !== "string" || word.length > 5) {
            throw new TypeError("Expected a permutation of at most five entries.");
        }
        const sorted = [...word].sort().join("");
        if (sorted !== "12345".slice(0, word.length)) {
            throw new RangeError("Expected each entry from 1 to the permutation size once.");
        }
        return word;
    }

    function solutions(target) {
        const word = permutationWord(target);
        const n = word.length;
        if (!boardsBySize.has(n)) {
            const boards = new Map();
            const allMasks = 2 ** (n * (n - 1) / 2);
            for (let mask = 0; mask < allMasks; mask++) {
                const { word, beta } = analyze(n, mask);
                if (!boards.has(word)) boards.set(word, []);
                boards.get(word).push({ mask, beta });
            }
            boardsBySize.set(n, boards);
        }
        return boardsBySize.get(n).get(word) || [];
    }

    function specialization(target) {
        const coefficients = [0];
        for (const { beta } of solutions(target)) {
            while (coefficients.length <= beta) coefficients.push(0);
            coefficients[beta]++;
        }
        return coefficients;
    }

    function core(target) {
        const word = permutationWord(target);
        const coefficients = [0];
        for (let mask = 0; mask < 2 ** word.length; mask++) {
            const subword = [...word].filter((_, index) => (mask & (1 << index)) !== 0);
            const pattern = subword.map(entry => 1 + subword.filter(other => other < entry).length).join("");
            const sign = (word.length - subword.length) % 2 === 0 ? 1 : -1;
            specialization(pattern).forEach((coefficient, degree) => {
                coefficients[degree] = (coefficients[degree] || 0) + sign * coefficient;
            });
        }
        while (coefficients.length > 1 && coefficients.at(-1) === 0) coefficients.pop();
        return coefficients;
    }

    return { analyze, solutions, specialization, core };
})();

const pipeReductionEngine = (() => {
    function pipeLabels({ word, labels }) {
        return labels ?? Array.from(word, Number).sort((a, b) => a - b);
    }

    function key(row, col) {
        return row + ',' + col;
    }

    function removablePipes(board) {
        const { cells } = board;
        const byPosition = new Map(cells.map(cell => [key(cell.row, cell.col), cell]));
        return pipeLabels(board).filter((pipe, index) => cells.every(cell => {
            const traversed = cell.north === pipe || cell.east === pipe;
            const entryColumn = cell.col === index + 1;
            if (cell.tile === 'mark') return !traversed && !entryColumn;
            if (cell.tile !== 'cross') return true;
            if (entryColumn && !traversed) return false;
            return !traversed || byPosition.get(key(cell.row - 1, cell.col))?.tile !== 'elbow';
        }));
    }

    function reduce(board, pipe) {
        if (!removablePipes(board).includes(pipe)) throw new RangeError('Choose a removable pipe.');

        const labels = pipeLabels(board);
        const deletedColumn = labels.indexOf(pipe) + 1;
        const pathFromEast = new Map(board.cells.filter(cell => cell.east === pipe && cell.col < deletedColumn)
            .map(cell => [cell.col, cell]));
        const deletedCells = board.cells.map(cell => {
            const kept = { ...cell, region: 'whole', shiftRow: 0, shiftCol: 0 };
            const { row, col } = cell;
            if (col === deletedColumn) {
                return { ...kept, region: 'none', north: null, east: null };
            }
            if (col > deletedColumn) {
                return { ...kept, shiftCol: -1 };
            }
            const encountered = pathFromEast.get(col);
            if (row < encountered.row) return kept;
            if (row === encountered.row) {
                // A horizontal crossing disappears. At a turn, keep the
                // northwest semi-tile above the deleted pipe.
                if (encountered.tile === 'cross') {
                    return { ...kept, region: 'none', north: null, east: null };
                }
                return { ...kept, region: 'nw', east: null };
            }
            if (encountered.tile === 'elbow' && row === encountered.row + 1) {
                return { ...kept, region: 'se', north: null, shiftRow: -1 };
            }
            return { ...kept, shiftRow: -1 };
        });

        const moved = new Map();
        for (const cell of deletedCells) {
            if (cell.region === 'none') continue;
            const position = key(cell.row + cell.shiftRow, cell.col + cell.shiftCol);
            const prior = moved.get(position);
            // The two retained semi-tiles form a single unmarked bumping tile.
            moved.set(position, {
                tile: cell.tile,
                north: cell.north ?? prior?.north ?? null,
                east: cell.east ?? prior?.east ?? null
            });
        }

        const mergedCells = [];
        const rank = labels.length - 1;
        let bit = 0;
        for (let row = 1; row <= rank; row++) {
            const boundaryCol = rank + 1 - row;
            for (let col = boundaryCol; col >= 1; col--) {
                mergedCells.push({ row, col, bit: col === boundaryCol ? null : bit++, ...moved.get(key(row, col)) });
            }
        }

        return {
            deleted: { word: board.word, labels, beta: board.beta, deletedColumn, cells: deletedCells },
            merged: {
                word: board.word.replace(String(pipe), ''),
                labels: labels.filter(label => label !== pipe),
                beta: board.beta,
                cells: mergedCells
            }
        };
    }

    return { reduce, removablePipes };
})();

const pipeCounterexampleEngine = (() => {
    const inspections = new Map();

    function patternWitness(word) {
        for (let i = 0; i < word.length - 3; i++) {
            for (let j = i + 1; j < word.length - 2; j++) {
                for (let k = j + 1; k < word.length - 1; k++) {
                    for (let l = k + 1; l < word.length; l++) {
                        if (word[i] < word[k] && word[k] < word[l] && word[l] < word[j]) {
                            return [i, j, k, l];
                        }
                    }
                }
            }
        }
        return null;
    }

    function key({ word, cells }) {
        return word + ':' + cells.map(({ tile }) => tile[0]).join('');
    }

    function weights(boards) {
        const coefficient = [0];
        for (const { beta } of boards) {
            while (coefficient.length <= beta) coefficient.push(0);
            coefficient[beta]++;
        }
        return coefficient;
    }

    function inspect(target) {
        if (inspections.has(target)) return inspections.get(target);

        const image = new Map();
        for (const { mask } of pipeGameEngine.solutions(target)) {
            let board = pipeGameEngine.analyze(target.length, mask);
            let [pipe] = pipeReductionEngine.removablePipes(board);
            while (pipe !== undefined) {
                board = pipeReductionEngine.reduce(board, pipe).merged;
                [pipe] = pipeReductionEngine.removablePipes(board);
            }
            image.set(key(board), board);
        }

        const codomain = [];
        const missing = [];
        for (let subset = 0; subset < 2 ** target.length; subset++) {
            const entries = Array.from(target, Number).filter((_, index) => subset & (1 << index));
            const labels = [...entries].sort((a, b) => a - b);
            const pattern = entries.map(label => labels.indexOf(label) + 1).join('');
            for (const { mask } of pipeGameEngine.solutions(pattern)) {
                const board = pipeGameEngine.analyze(pattern.length, mask);
                if (pipeReductionEngine.removablePipes(board).length) continue;
                const core = {
                    word: entries.join(''),
                    labels,
                    beta: board.beta,
                    cells: board.cells.map(cell => ({
                        ...cell,
                        north: labels[cell.north - 1] ?? null,
                        east: labels[cell.east - 1] ?? null
                    }))
                };
                codomain.push(core);
                if (!image.has(key(core))) missing.push(core);
            }
        }

        const result = {
            image: [...image.values()],
            imageSize: image.size,
            codomainSize: codomain.length,
            imageWeights: weights(image.values()),
            codomainWeights: weights(codomain),
            missing
        };
        inspections.set(target, result);
        return result;
    }

    function augmentation({ word, beta }) {
        if (word !== '143' || (beta !== 0 && beta !== 1)) return null;

        // Figure 10 keeps crossings as crossings, including the repeated pair.
        const rows = beta === 0 ? ['ECEE', 'CCE', 'CE', 'E'] : ['ECCE', 'MCE', 'CE', 'E'];
        const type = { E: 'elbow', C: 'cross', M: 'mark' };
        const labels = [1, 2, 3, 4];
        const north = [null, ...labels];
        const cells = [];
        const crossings = [];
        const exits = [];
        let bit = 0;
        rows.forEach((tiles, index) => {
            let east = null;
            for (let col = tiles.length; col >= 1; col--) {
                const tile = type[tiles[col - 1]];
                const cell = { row: index + 1, col, tile, north: north[col], east, bit: col === tiles.length ? null : bit++ };
                cells.push(cell);
                if (tile === 'cross') {
                    if ((cell.north === 2 && east === 3) || (cell.north === 3 && east === 2)) crossings.push(cell);
                } else {
                    [north[col], east] = [east, north[col]];
                }
            }
            exits.push(east);
        });
        return { word: exits.join(''), labels, cells, beta, crossings };
    }

    return { patternWitness, inspect, augmentation };
})();

(() => {
    const root = document.getElementById('principal-puzzle');
    const storageKey = 'haojun-bai:pipe-dreams:v1';
    const presets = ['132', '2143', '35142', '1423'];
    const levels = new Map(presets.map(target => [target, createLevel(target)]));
    const elements = Object.fromEntries(Array.from(root.querySelectorAll('[data-role]'), element => [element.dataset.role, element]));
    const commands = Object.fromEntries(Array.from(root.querySelectorAll('[data-command]'), element => [element.dataset.command, element]));
    const levelButtons = Array.from(root.querySelectorAll('[data-level]'));
    const tileLayer = root.querySelector('.pp-tiles');
    const canvas = root.querySelector('canvas');
    const ink = ['#89506e', '#695b99', '#7e0c6e', '#487b79', '#a46b45'];
    const plate = 420;
    const margin = 43;
    let active = presets[0];
    let inspection = null;
    let hinted = null;
    let tileButtons = new Map();
    let tileTarget = '';
    let notify = '';
    let selectedPipes = null;
    let judgment = '';
    let pipeButtons = [];
    let reduction = null;
    const pipeList = new Intl.ListFormat('en');
    const reductionButtons = ink.map((_, index) => {
        const pipe = index + 1;
        const button = pipeButton(pipe, 'Select pipe ' + pipe + ' for deletion');
        button.dataset.reducePipe = pipe;
        button.addEventListener('click', () => {
            reduction.selected = pipe;
            render();
        });
        return button;
    });
    elements['reduction-pipes'].append(...reductionButtons);

    function createLevel(target) {
        const witness = pipeCounterexampleEngine.patternWitness(target);
        const occurrence = witness?.map(index => target[index]).join('');
        return {
            target,
            occurrence,
            expected: pipeGameEngine.specialization(target),
            solutions: pipeGameEngine.solutions(target).map(({ mask }) => mask),
            mask: 0,
            collected: new Set(),
            judged: new Set(),
            reviewIndex: 0,
            reviewing: false
        };
    }
    function validTarget(target) {
        return typeof target === 'string' && /^[1-5]{1,5}$/.test(target)
            && [...target].sort().join('') === '12345'.slice(0, target.length);
    }
    function polynomial(vals) {
        const terms = vals.flatMap((value, index) => {
            if (!value) return [];
            const power = index === 0 ? '' : index === 1 ? 'β' : 'β' + ({2:'²',3:'³',4:'⁴',5:'⁵'}[index] || '^' + index);
            return [(value === 1 && index > 0 ? '' : String(value)) + power];
        });
        return terms.join(' + ') || '0';
    }
    function exponent(degree) {
        return degree === 0 ? '1' : polynomial(Array.from({length: degree + 1}, (_, index) => Number(index === degree)));
    }
    function subscript(word) {
        return Array.from(word, digit => '₀₁₂₃₄₅₆₇₈₉'[Number(digit)]).join('');
    }
    function currentLevel() { return levels.get(active); }
    function tileSize(n) { return (plate - margin - 15) / n; }
    const { removablePipes } = pipeReductionEngine;
    function popcount(bits) {
        let count = 0;
        while (bits) { bits &= bits - 1; count++; }
        return count;
    }
    function digitRow(element, word) {
        const nodes = Array.from(word, digit => {
            const tile = document.createElement('span');
            tile.textContent = digit;
            return tile;
        });
        element.replaceChildren(...nodes);
    }
    function pipeButton(pipe, label) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'cursor-interaction';
        button.setAttribute('aria-label', label);
        const swatch = document.createElement('span');
        swatch.className = 'pp-swatch';
        swatch.style.background = ink[pipe - 1];
        swatch.setAttribute('aria-hidden', 'true');
        button.append(swatch, String(pipe));
        return button;
    }
    function placeTiles(result, n) {
        tileTarget = currentLevel().target;
        tileButtons = new Map();
        tileLayer.replaceChildren();
        const unit = tileSize(n);
        for (const cell of result.cells) {
            if (cell.bit === null) continue;
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'pp-tile cursor-interaction';
            button.dataset.bit = cell.bit;
            button.style.left = (margin + (cell.col - 1) * unit) / plate * 100 + '%';
            button.style.top = (margin + (cell.row - 1) * unit) / plate * 100 + '%';
            button.style.width = unit / plate * 100 + '%';
            button.style.height = unit / plate * 100 + '%';
            button.addEventListener('click', () => {
                currentLevel().mask ^= 1 << cell.bit;
                hinted = null;
                notify = '';
                render();
                save();
            });
            tileButtons.set(cell.bit, button);
            tileLayer.append(button);
        }
    }
    function paint(board, result, n, { highlight = null, thumbnail = false, deletedPipe = null, crossings = [] } = {}) {
        const ctx = board.getContext('2d');
        const unit = tileSize(n);
        const half = unit / 2, arc = half * .5522847498;
        const scale = board.width / plate;
        ctx.setTransform(scale, 0, 0, scale, 0, 0);
        ctx.clearRect(0, 0, plate, plate);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'center';
        if (!result.word) {
            ctx.fillStyle = ink[2];
            ctx.font = '400 36px Georgia';
            ctx.fillText('∅', plate / 2, plate / 2);
            return;
        }
        for (const cell of result.cells) {
            const x = margin + (cell.col - 1) * unit;
            const y = margin + (cell.row - 1) * unit;
            const cut = cell.region && cell.region !== 'whole';
            if (cut) {
                ctx.fillStyle = '#f1e2e8';
                ctx.strokeStyle = '#ba859f';
                ctx.lineWidth = 1;
                ctx.setLineDash([3, 3]);
                ctx.fillRect(x, y, unit, unit);
                ctx.strokeRect(x, y, unit, unit);
                ctx.setLineDash([]);
                if (cell.region === 'none') continue;
                ctx.save();
                ctx.beginPath();
                ctx.moveTo(x + unit, y);
                ctx.lineTo(x, y + unit);
                ctx.lineTo(cell.region === 'nw' ? x : x + unit, cell.region === 'nw' ? y : y + unit);
                ctx.closePath();
                ctx.clip();
            }
            ctx.fillStyle = cell.tile === 'mark' ? '#f1d7eb' : cell.tile === 'cross' ? '#f4e6ef' : cell.bit === null ? '#f8f1f6' : '#fffbfd';
            ctx.fillRect(x, y, unit, unit);
            ctx.strokeStyle = '#e4d2e0';
            ctx.lineWidth = 1;
            ctx.strokeRect(x, y, unit, unit);
            if (cut) ctx.restore();
            if (cell.north !== null) {
                ctx.strokeStyle = ink[cell.north - 1];
                ctx.lineWidth = thumbnail ? 5 : highlight?.has(cell.north) ? 4.8 : 2.9;
                ctx.globalAlpha = highlight?.size && !highlight.has(cell.north) ? .36 : 1;
                ctx.beginPath();
                ctx.moveTo(x + half, cell.row === 1 ? y - 13 : y);
                if (cell.row === 1) ctx.lineTo(x + half, y);
                if (cell.tile === 'cross') ctx.lineTo(x + half, y + unit);
                else ctx.bezierCurveTo(x + half, y + arc, x + arc, y + half, x, y + half);
                if (cell.col === 1 && cell.tile !== 'cross') ctx.lineTo(x - 12, y + half);
                ctx.stroke();
                ctx.globalAlpha = 1;
            }
            if (cell.east !== null) {
                ctx.strokeStyle = ink[cell.east - 1];
                ctx.lineWidth = thumbnail ? 5 : highlight?.has(cell.east) ? 4.8 : 2.9;
                ctx.globalAlpha = highlight?.size && !highlight.has(cell.east) ? .36 : 1;
                ctx.beginPath();
                ctx.moveTo(x + unit, y + half);
                if (cell.tile === 'cross') ctx.lineTo(cell.col === 1 ? x - 12 : x, y + half);
                else ctx.bezierCurveTo(x + unit - arc, y + half, x + half, y + unit - arc, x + half, y + unit);
                ctx.stroke();
                ctx.globalAlpha = 1;
            }
            if (cell.tile === 'mark') {
                ctx.fillStyle = '#7e0c6e';
                ctx.font = thumbnail ? 'italic 35px Georgia' : 'italic 20px Georgia';
                ctx.fillText('β', x + unit - (thumbnail ? 17 : 12), y + (thumbnail ? 19 : 13));
            }
            if (cut) {
                ctx.strokeStyle = '#ba859f';
                ctx.lineWidth = 1.2;
                ctx.beginPath();
                ctx.moveTo(x + unit, y);
                ctx.lineTo(x, y + unit);
                ctx.stroke();
            }
        }
        if (thumbnail) return;
        ctx.font = '600 21px Georgia';
        const labels = result.labels ?? Array.from(result.word, Number).sort((a, b) => a - b);
        for (const [index, pipe] of labels.entries()) {
            if (pipe !== deletedPipe) {
                ctx.fillStyle = ink[pipe - 1];
                ctx.fillText(String(pipe), margin + (index + .5) * unit, margin - 26);
            }
            const exit = Number(result.word[index]);
            if (exit !== deletedPipe) {
                ctx.fillStyle = ink[exit - 1];
                ctx.fillText(String(exit), margin - 25, margin + (index + .5) * unit);
            }
        }
        for (const { row, col } of crossings) {
            ctx.strokeStyle = '#a44157';
            ctx.lineWidth = 2.25;
            ctx.setLineDash([4, 3]);
            ctx.beginPath();
            ctx.arc(margin + (col - .5) * unit, margin + (row - .5) * unit, unit * .24, 0, 2 * Math.PI);
            ctx.stroke();
            ctx.setLineDash([]);
        }
    }
    function renderBuild(level, finished) {
        const result = pipeGameEngine.analyze(level.target.length, level.mask);
        const match = result.word === level.target;
        const duplicate = level.collected.has(level.mask);
        if (tileTarget !== level.target) placeTiles(result, level.target.length);
        for (const cell of result.cells) {
            const button = tileButtons.get(cell.bit);
            if (!button) continue;
            const label = cell.tile === 'mark' ? 'Marked bumping tile, weight β' : cell.tile === 'cross' ? 'Crossing tile' : 'Unmarked bumping tile';
            button.setAttribute('aria-label', `${label} at row ${cell.row}, column ${cell.col}`);
            button.setAttribute('aria-pressed', String(cell.tile !== 'elbow'));
            button.toggleAttribute('data-hint', cell.bit === hinted);
        }
        paint(canvas, result, level.target.length);
        canvas.setAttribute('aria-label', 'Pipe dream board');
        elements['board-title'].textContent = 'Pipes enter from the top and exit on the left.';
        digitRow(elements.target, level.target);
        digitRow(elements.current, result.word);
        elements.current.dataset.match = String(match);
        const counted = level.expected.map(() => 0);
        for (const mask of level.collected) counted[pipeGameEngine.analyze(level.target.length, mask).beta]++;
        elements.coefficients.replaceChildren(...level.expected.map((total, degree) => {
            const item = document.createElement('span');
            item.className = 'pp-coeff';
            const label = document.createElement('i');
            label.textContent = exponent(degree);
            const count = document.createElement('span');
            count.textContent = counted[degree] + ' / ' + total;
            item.append(label, count);
            return item;
        }));
        elements.progress.textContent = level.collected.size + ' / ' + level.solutions.length;
        elements['formula-label'].textContent = finished ? 'Υ' + subscript(level.target) + '(β) =' : 'Weight sum';
        elements.formula.textContent = polynomial(counted);
        commands.collect.disabled = !match || duplicate;
        commands.collect.textContent = duplicate ? 'Already collected' : 'Collect';
        commands.hint.disabled = finished;
        commands.clear.textContent = finished ? 'Restart permutation' : 'Clear board';
        elements.feedback.textContent = notify || (finished
            ? 'Collection complete. Continue to Step 2 to find removable pipes.'
            : match
                ? duplicate ? 'This pipe dream is in your collection. Try changing a tile.' : 'The exit order matches. Collect this pipe dream with weight ' + exponent(result.beta) + '.'
                : 'Toggle tiles until the exit order matches the target.');
    }
    function renderCoreGallery(level) {
        const complete = level.judged.size === level.solutions.length;
        const cores = level.solutions.flatMap((mask, index) => {
            if (!level.judged.has(mask)) return [];
            const result = pipeGameEngine.analyze(level.target.length, mask);
            return removablePipes(result).length ? [] : [{ index, result }];
        });
        elements.cores.hidden = !cores.length && !complete;
        elements['core-count'].textContent = cores.length;
        const galleryKey = level.target + ':' + cores.map(core => core.index).join(',');
        if (elements.gallery.dataset.key !== galleryKey) {
            elements.gallery.dataset.key = galleryKey;
            elements.gallery.replaceChildren(...cores.map(({ index, result }) => {
                const button = document.createElement('button');
                button.type = 'button';
                button.className = 'cursor-interaction';
                button.dataset.case = index;
                button.setAttribute('aria-label', `View core pipe dream ${index + 1}, weight ${exponent(result.beta)}`);
                const thumbnail = document.createElement('canvas');
                thumbnail.width = thumbnail.height = 144;
                thumbnail.setAttribute('aria-hidden', 'true');
                paint(thumbnail, result, level.target.length, { thumbnail: true });
                const caption = document.createElement('span');
                caption.textContent = '#' + (index + 1);
                button.append(thumbnail, caption);
                button.addEventListener('click', () => goToCase(index));
                return button;
            }));
        }
        for (const button of elements.gallery.children) {
            button.setAttribute('aria-pressed', String(Number(button.dataset.case) === level.reviewIndex));
        }
        elements['core-formula'].hidden = !complete;
        elements['coefficient-formula'].hidden = !complete || !level.occurrence;
        if (complete) {
            const counted = level.expected.map(() => 0);
            for (const { result } of cores) counted[result.beta]++;
            const suffix = subscript(level.target) + '(β)';
            elements['core-label'].textContent = (level.occurrence ? '' : 'c' + suffix + ' = ') + 'd' + suffix + ' =';
            elements['core-value'].textContent = polynomial(counted);
            if (level.occurrence) {
                elements['coefficient-label'].textContent = 'c' + suffix + ' =';
                elements['coefficient-value'].textContent = polynomial(level.coefficient ??= pipeGameEngine.core(level.target));
            }
        }
    }
    function renderReduction(original, n) {
        reduction ??= { result: original, selected: removablePipes(original)[0], pending: null };
        const { result, selected, pending } = reduction;
        const available = removablePipes(result);
        const rank = result.word.length;
        const merged = rank < n;
        const core = !available.length;
        for (const [index, button] of reductionButtons.entries()) {
            button.hidden = !available.includes(index + 1);
            button.disabled = Boolean(pending);
            button.setAttribute('aria-pressed', String(index + 1 === selected));
        }
        elements['reduction-pipes'].hidden = core;
        commands.delete.disabled = Boolean(pending) || core;
        commands.delete.hidden = core;
        commands.delete.textContent = 'Delete pipe ' + (selected ?? '');
        commands.delete.classList.toggle('pp-primary', !pending);
        commands.merge.disabled = !pending;
        commands.merge.hidden = core;
        commands.merge.classList.toggle('pp-primary', Boolean(pending));
        commands['restart-reduction'].hidden = !pending && !merged;
        elements['reduction-progress'].textContent = pending ? 'Rank ' + rank + ' → ' + (rank - 1) : 'Rank ' + rank;
        elements['reduction-note'].textContent = pending
            ? 'The shaded regions are deleted. To merge, shift the right-hand tiles one unit left and the surviving pieces below the cut one unit up.'
            : core
                ? 'The reduction ends at a core marked reduced pipe dream.'
                : 'Choose a removable pipe. Delete its entry column and cut away the tiles or semi-tiles along its path to the left.';
        elements['reduced-word'].hidden = Boolean(pending) || !merged;
        elements.subword.textContent = [...result.word].join(' ') || '∅';
        elements['reduced-weight'].textContent = exponent(result.beta);
        if (pending) {
            const title = 'Deletion · Pipe ' + selected;
            elements['board-title'].textContent = title;
            canvas.setAttribute('aria-label', title + '. Deleted regions are shaded.');
            paint(canvas, pending.deleted, n, { deletedPipe: selected });
        } else {
            if (merged) {
                const title = 'Merging · ' + (core ? 'Core pipe dream' : 'Reduced pipe dream');
                elements['board-title'].textContent = title;
                canvas.setAttribute('aria-label', title + ' of ' + ([...result.word].join(' ') || 'the empty subword'));
            }
            paint(canvas, result, n, { highlight: core ? null : new Set([selected]) });
        }
    }
    function renderReview(level) {
        const n = level.target.length;
        const mask = level.solutions[level.reviewIndex];
        const result = pipeGameEngine.analyze(n, mask);
        const answered = level.judged.has(mask);
        const marked = answered ? new Set(removablePipes(result)) : selectedPipes;
        if (pipeButtons.length !== n) {
            pipeButtons = Array.from({ length: n }, (_, index) => {
                const pipe = index + 1;
                const button = pipeButton(pipe, 'Pipe ' + pipe + ' is removable');
                button.dataset.pipe = pipe;
                button.addEventListener('click', () => {
                    const pipes = selectedPipes ?? new Set();
                    if (pipes.has(pipe)) pipes.delete(pipe);
                    else pipes.add(pipe);
                    selectedPipes = pipes.size ? pipes : null;
                    judgment = '';
                    render();
                });
                return button;
            });
            elements['pipe-options'].replaceChildren(...pipeButtons);
        }
        for (const [index, button] of pipeButtons.entries()) {
            button.setAttribute('aria-pressed', String(marked?.has(index + 1) ?? false));
            button.disabled = answered;
        }
        commands.none.setAttribute('aria-pressed', String(marked?.size === 0));
        commands.none.disabled = answered;
        commands.judge.disabled = answered || !selectedPipes;
        commands.judge.hidden = answered;
        elements['identification-options'].hidden = answered;
        elements['removal-heading'].textContent = answered ? 'Removable pipes' : 'Select all removable pipes';
        elements['review-progress'].textContent = 'Checked ' + level.judged.size + ' / ' + level.solutions.length;
        elements['case-number'].textContent = (level.reviewIndex + 1) + ' / ' + level.solutions.length;
        const boardTitle = `Pipe dream ${level.reviewIndex + 1} · Weight ${exponent(result.beta)}`;
        elements['board-title'].textContent = boardTitle;
        canvas.setAttribute('aria-label', `${boardTitle} for ${level.target}`);
        commands.previous.disabled = level.reviewIndex === 0;
        commands.next.disabled = level.reviewIndex === level.solutions.length - 1;
        elements.judgment.textContent = answered
            ? marked.size
                ? marked.size === 1
                    ? 'Pipe ' + [...marked][0] + ' is removable.'
                    : 'Pipes ' + pipeList.format(Array.from(marked, String)) + ' are removable.'
                : 'This is a core pipe dream.'
            : judgment || 'Select every pipe that satisfies the three conditions, or choose “No removable pipes”.';
        elements['reduction-panel'].hidden = !answered || !marked.size;
        if (elements['reduction-panel'].hidden) paint(canvas, result, n, { highlight: marked });
        else renderReduction(result, n);
        renderCoreGallery(level);
    }
    function renderInspection(level) {
        const { target, occurrence } = level;
        const result = level.image ??= pipeCounterexampleEngine.inspect(target);
        const { imageSize, codomainSize, missing, codomainWeights } = result;
        const options = elements['missing-options'];
        if (options.dataset.target !== target) {
            options.dataset.target = target;
            options.replaceChildren(...missing.map((board, index) => {
                const button = document.createElement('button');
                button.type = 'button';
                button.className = 'cursor-interaction';
                const label = board.word + ' · ' + exponent(board.beta);
                const sameWeight = missing.filter(other => other.word === board.word && other.beta === board.beta);
                button.textContent = sameWeight.length > 1 ? label + ' · #' + (sameWeight.indexOf(board) + 1) : label;
                button.setAttribute('aria-label', 'Missing core pipe dream ' + (index + 1) + ' of ' + board.word + ', weight ' + exponent(board.beta));
                button.addEventListener('click', () => {
                    inspection = { index, attempt: false };
                    render();
                    save();
                });
                return button;
            }));
        }
        if (!missing[inspection.index]) inspection.index = 0;
        const board = missing[inspection.index];
        for (const [index, button] of Array.from(options.children).entries()) {
            button.setAttribute('aria-pressed', String(index === inspection.index));
        }
        const attempt = target === '1423' && board ? pipeCounterexampleEngine.augmentation(board) : null;
        const showAttempt = Boolean(attempt && inspection.attempt);
        commands.augment.hidden = !attempt;
        commands.augment.setAttribute('aria-pressed', String(showAttempt));
        commands.augment.textContent = showAttempt ? 'Show missing core' : 'Apply Ψ₂';
        elements.occurrence.textContent = [...occurrence].join(' ');
        elements['image-summary'].textContent = missing.length
            ? 'Deleting all removable pipes defines the injection Φ. For ' + target + ', it reaches ' + imageSize + ' of ' + codomainSize + ' core pipe dreams of subwords.'
            : 'For ' + target + ', Φ reaches all ' + codomainSize + ' core pipe dreams of its subwords. Theorem 3.8 guarantees this for 1423-avoiding permutations.';
        elements['missing-detail'].textContent = showAttempt
            ? 'Augmenting by pipe 2 makes pipes 2 and 3 cross at both circled tiles. This line diagram fails the reducedness condition.'
            : board
                ? 'This core pipe dream of ' + (board.word || 'the empty subword') + ' lies outside the image of Φ.'
                    + (attempt ? ' Try inserting pipe 2 with the augmenting algorithm.' : '')
                : '';
        elements['missing-detail'].hidden = !board;
        elements['inspection-upsilon'].textContent = 'Υ' + subscript(target) + '(β)';
        elements['inspection-principal'].textContent = polynomial(level.expected);
        elements['inspection-sum'].textContent = polynomial(codomainWeights);
        const diagram = showAttempt ? attempt : board ?? pipeGameEngine.analyze(target.length, level.solutions[0]);
        const title = showAttempt ? 'Attempted augmentation Ψ₂'
            : board ? 'Missing core of ' + (board.word || 'the empty subword') + ' · Weight ' + exponent(board.beta) : 'A pipe dream of ' + target;
        elements['board-title'].textContent = title;
        canvas.setAttribute('aria-label', title + (showAttempt ? '. Pipes 2 and 3 cross twice.' : ''));
        paint(canvas, diagram, target.length, showAttempt ? { crossings: attempt.crossings } : {});
    }
    function render() {
        const level = currentLevel();
        const finished = level.collected.size === level.solutions.length;
        const reviewing = !inspection && level.reviewing;
        const building = !inspection && !level.reviewing;
        commands.build.setAttribute('aria-pressed', String(building));
        commands.review.setAttribute('aria-pressed', String(reviewing));
        commands.review.disabled = !finished;
        commands.inspect.hidden = !level.occurrence;
        commands.inspect.setAttribute('aria-pressed', String(Boolean(inspection)));
        elements['build-panel'].hidden = !building;
        elements['review-panel'].hidden = !reviewing;
        elements['inspection-panel'].hidden = !inspection;
        elements['case-nav'].hidden = !reviewing;
        tileLayer.hidden = !building;
        elements.expansion.hidden = level.target !== '2143' || level.judged.size !== level.solutions.length;
        for (const [index, button] of levelButtons.entries()) button.setAttribute('aria-pressed', String(presets[index] === active));
        commands.custom.textContent = presets.includes(active) ? 'Custom…' : 'Custom · ' + active;
        if (inspection) renderInspection(level);
        else if (reviewing) renderReview(level);
        else renderBuild(level, finished);
    }
    function goToCase(index) {
        const level = currentLevel();
        if (index < 0 || index >= level.solutions.length || index === level.reviewIndex) return;
        level.reviewIndex = index;
        selectedPipes = null;
        judgment = '';
        reduction = null;
        render();
        save();
    }
    function save() {
        const progress = {
            active,
            inspection,
            levels: Object.fromEntries([...levels].map(([target, level]) => [
                target, [level.mask, [...level.collected], [...level.judged], level.reviewIndex, level.reviewing]
            ]))
        };
        try {
            localStorage.setItem(storageKey, JSON.stringify(progress));
        } catch {
            // The current session remains playable with browser storage disabled.
        }
    }
    function clearSelection() {
        hinted = null;
        notify = '';
        judgment = '';
        selectedPipes = null;
        reduction = null;
    }
    function restore(stored) {
        const previous = currentLevel();
        const previousCase = previous.reviewIndex;
        const previousStage = previous.reviewing;
        if (stored?.levels && typeof stored.levels === 'object') {
            const entries = Array.isArray(stored.levels)
                ? stored.levels.map((entry, index) => [presets[index], entry])
                : Object.entries(stored.levels);
            for (const [target, entry] of entries) {
                if (!validTarget(target) || !Array.isArray(entry)) continue;
                if (!levels.has(target)) levels.set(target, createLevel(target));
                const level = levels.get(target);
                const size = level.target.length * (level.target.length - 1) / 2;
                if (Number.isInteger(entry[0]) && entry[0] >= 0 && entry[0] < (1 << size)) level.mask = entry[0];
                if (Array.isArray(entry[1])) level.collected = new Set(entry[1].filter(mask => level.solutions.includes(mask)));
                level.judged = new Set(Array.isArray(entry[2]) ? entry[2].filter(mask => level.collected.has(mask)) : []);
                level.reviewIndex = Number.isInteger(entry[3]) && level.solutions[entry[3]] !== undefined ? entry[3] : 0;
                level.reviewing = entry[4] === true && level.collected.size === level.solutions.length;
            }
            const savedTarget = Number.isInteger(stored.active) ? presets[stored.active] : stored.active;
            if (levels.has(savedTarget)) active = savedTarget;
            inspection = currentLevel().occurrence && Number.isInteger(stored.inspection?.index)
                ? { index: stored.inspection.index, attempt: stored.inspection.attempt === true } : null;
        }
        if (previous !== currentLevel() || previousCase !== previous.reviewIndex || previousStage !== previous.reviewing) {
            clearSelection();
        }
        render();
    }
    commands.collect.addEventListener('click', () => {
        const level = currentLevel();
        const result = pipeGameEngine.analyze(level.target.length, level.mask);
        if (result.word !== level.target || level.collected.has(level.mask)) return;
        level.collected.add(level.mask);
        notify = level.collected.size === level.solutions.length ? '' : 'Collected with weight ' + exponent(result.beta) + '.';
        render();
        save();
    });
    commands.hint.addEventListener('click', () => {
        const level = currentLevel();
        const unseen = level.solutions.filter(mask => !level.collected.has(mask));
        if (!unseen.length) return;
        const nearest = unseen.reduce((best, mask) => popcount(mask ^ level.mask) < popcount(best ^ level.mask) ? mask : best);
        const diff = nearest ^ level.mask;
        if (!diff) {
            notify = 'The exit order matches. Collect this pipe dream.';
        } else {
            hinted = 31 - Math.clz32(diff & -diff);
            const cell = pipeGameEngine.analyze(level.target.length, level.mask).cells.find(cell => cell.bit === hinted);
            notify = `Try toggling the tile at row ${cell.row}, column ${cell.col}.`;
        }
        render();
    });
    commands.clear.addEventListener('click', () => {
        const level = currentLevel();
        if (level.collected.size === level.solutions.length) {
            level.collected.clear();
            level.judged.clear();
            level.reviewIndex = 0;
        }
        level.mask = 0;
        hinted = null;
        notify = '';
        selectedPipes = null;
        judgment = '';
        reduction = null;
        render();
        save();
    });
    commands.build.addEventListener('click', () => {
        inspection = null;
        currentLevel().reviewing = false;
        render();
        save();
    });
    commands.review.addEventListener('click', () => {
        inspection = null;
        currentLevel().reviewing = true;
        render();
        save();
    });
    commands.inspect.addEventListener('click', () => {
        if (!currentLevel().occurrence) return;
        inspection ??= { index: 0, attempt: false };
        render();
        save();
    });
    commands.augment.addEventListener('click', () => {
        inspection.attempt = !inspection.attempt;
        render();
        save();
    });
    commands.none.addEventListener('click', () => {
        selectedPipes = selectedPipes?.size === 0 ? null : new Set();
        judgment = '';
        render();
    });
    commands.judge.addEventListener('click', () => {
        const level = currentLevel();
        const mask = level.solutions[level.reviewIndex];
        if (!selectedPipes || level.judged.has(mask)) return;
        const removable = removablePipes(pipeGameEngine.analyze(level.target.length, mask));
        if (removable.length !== selectedPipes.size || removable.some(pipe => !selectedPipes.has(pipe))) {
            judgment = 'Try again. Check the entry columns, crossing tiles, and marked bumping tiles.';
            render();
            return;
        }
        level.judged.add(mask);
        selectedPipes = null;
        judgment = '';
        render();
        save();
        const nextControl = !commands.next.disabled ? commands.next : commands.previous;
        if (removable.length) commands.delete.focus();
        else if (level.judged.size < level.solutions.length) nextControl.focus();
        else (elements.gallery.querySelector('[aria-pressed="true"]') ?? commands.review).focus();
    });
    commands.delete.addEventListener('click', () => {
        if (!reduction || reduction.pending || reduction.selected === undefined) return;
        reduction.pending = pipeReductionEngine.reduce(reduction.result, reduction.selected);
        render();
        commands.merge.focus();
    });
    commands.merge.addEventListener('click', () => {
        if (!reduction?.pending) return;
        reduction.result = reduction.pending.merged;
        reduction.selected = removablePipes(reduction.result)[0];
        reduction.pending = null;
        render();
        (commands.delete.hidden ? commands['restart-reduction'] : commands.delete).focus();
    });
    commands['restart-reduction'].addEventListener('click', () => {
        reduction = null;
        render();
        commands.delete.focus();
    });
    commands.previous.addEventListener('click', () => goToCase(currentLevel().reviewIndex - 1));
    commands.next.addEventListener('click', () => {
        goToCase(currentLevel().reviewIndex + 1);
    });
    function switchTarget(target) {
        if (!levels.has(target)) levels.set(target, createLevel(target));
        if (target !== active) {
            active = target;
            inspection = null;
            clearSelection();
        }
        render();
        save();
    }
    function setCustomForm(open) {
        elements['custom-form'].hidden = !open;
        commands.custom.setAttribute('aria-expanded', String(open));
        elements['custom-error'].hidden = true;
        elements['custom-word'].removeAttribute('aria-invalid');
        if (open) {
            if (!presets.includes(active)) elements['custom-word'].value = active;
            elements['custom-word'].focus();
            elements['custom-word'].select();
        }
    }
    for (const [index, button] of levelButtons.entries()) button.addEventListener('click', () => {
        setCustomForm(false);
        switchTarget(presets[index]);
    });
    commands.custom.addEventListener('click', () => setCustomForm(elements['custom-form'].hidden));
    elements['custom-form'].addEventListener('submit', event => {
        event.preventDefault();
        const input = elements['custom-word'];
        const formValue = input.value.trim();
        const target = formValue.replace(/[\s,]+/g, '');
        if (!validTarget(target)) {
            elements['custom-error'].textContent = 'Enter a permutation of 1 through n with n from 1 to 5 and no repeated digits.';
            elements['custom-error'].hidden = false;
            input.setAttribute('aria-invalid', 'true');
            input.focus();
            return;
        }
        setCustomForm(false);
        switchTarget(target);
        commands.custom.focus();
    });
    function loadProgress() {
        try {
            return JSON.parse(localStorage.getItem(storageKey));
        } catch {
            return null;
        }
    }
    restore(loadProgress());
})();
