function toNum(v) {
    if (typeof v === 'number' && Number.isFinite(v))
        return v;
    if (typeof v === 'string') {
        const n = Number(v.replace(/,/g, '').trim());
        if (Number.isFinite(n))
            return n;
    }
    return null;
}
/**
 * Safe recursive-descent arithmetic evaluator (ZERO eval()).
 */
function evalArithmetic(expr) {
    const tokens = expr.match(/\d+(?:\.\d+)?|[+\-*/()]/g);
    if (!tokens || tokens.length === 0)
        return 0;
    let pos = 0;
    const peek = () => tokens[pos];
    const consume = () => tokens[pos++];
    function parsePrimary() {
        const tok = peek();
        if (tok === '(') {
            consume();
            const val = parseExpr();
            if (peek() === ')')
                consume();
            return val;
        }
        if (tok === '-') {
            consume();
            return -parsePrimary();
        }
        if (tok === '+') {
            consume();
            return parsePrimary();
        }
        const n = Number(consume());
        return Number.isFinite(n) ? n : 0;
    }
    function parseTerm() {
        let left = parsePrimary();
        while (peek() === '*' || peek() === '/') {
            const op = consume();
            const right = parsePrimary();
            left = op === '*' ? left * right : right === 0 ? 0 : left / right;
        }
        return left;
    }
    function parseExpr() {
        let left = parseTerm();
        while (peek() === '+' || peek() === '-') {
            const op = consume();
            const right = parseTerm();
            left = op === '+' ? left + right : left - right;
        }
        return left;
    }
    const res = parseExpr();
    return Number.isFinite(res) ? Math.round(res * 10000) / 10000 : 0;
}
export function aggregateRows(rows, field, agg) {
    if (!field && agg === 'count')
        return rows.length;
    if (agg === 'count') {
        return rows.filter((r) => r[field] !== null && r[field] !== undefined && r[field] !== '').length;
    }
    if (agg === 'distinct') {
        return new Set(rows
            .map((r) => r[field])
            .filter((v) => v !== null && v !== undefined && v !== '')
            .map(String)).size;
    }
    const nums = rows.map((r) => toNum(r[field])).filter((n) => n !== null);
    if (nums.length === 0)
        return 0;
    if (agg === 'sum')
        return Math.round(nums.reduce((a, b) => a + b, 0) * 100) / 100;
    if (agg === 'avg')
        return Math.round((nums.reduce((a, b) => a + b, 0) / nums.length) * 100) / 100;
    if (agg === 'min')
        return Math.min(...nums);
    if (agg === 'max')
        return Math.max(...nums);
    return 0;
}
export function evaluateDaxMeasureClient(expression, rows) {
    let expr = String(expression || '').trim();
    if (!expr)
        return { value: 0, error: 'Enter a DAX expression' };
    try {
        // Expand DIVIDE(a, b) safely
        for (let iter = 0; iter < 5; iter += 1) {
            const m = /DIVIDE\s*\(([^()]+|\([^()]*\))+,\s*([^()]+|\([^()]*\))+\)/i.exec(expr);
            if (!m)
                break;
            const inner = m[0].slice(m[0].indexOf('(') + 1, -1);
            let depth = 0;
            let commaIdx = -1;
            for (let i = 0; i < inner.length; i += 1) {
                if (inner[i] === '(')
                    depth += 1;
                else if (inner[i] === ')')
                    depth -= 1;
                else if (inner[i] === ',' && depth === 0) {
                    commaIdx = i;
                    break;
                }
            }
            if (commaIdx === -1)
                break;
            const numVal = evaluateDaxMeasureClient(inner.slice(0, commaIdx), rows).value;
            const denVal = evaluateDaxMeasureClient(inner.slice(commaIdx + 1), rows).value;
            expr = expr.replace(m[0], String(denVal === 0 ? 0 : numVal / denVal));
        }
        const fnRegex = /(DISTINCTCOUNT|AVERAGE|MEDIAN|COUNT|SUM|AVG|MIN|MAX)\s*\(\s*([^)]+)\s*\)/gi;
        expr = expr.replace(fnRegex, (_full, fn, arg) => {
            const col = arg.trim().replace(/^['"[]|['"\]]$/g, '');
            const upper = fn.toUpperCase();
            if (upper === 'MEDIAN') {
                const nums = rows
                    .map((r) => toNum(r[col]))
                    .filter((n) => n !== null)
                    .sort((a, b) => a - b);
                if (nums.length === 0)
                    return '0';
                const mid = Math.floor(nums.length / 2);
                return String(nums.length % 2 === 0 ? (nums[mid - 1] + nums[mid]) / 2 : nums[mid]);
            }
            const mapped = upper === 'AVERAGE' || upper === 'AVG'
                ? 'avg'
                : upper === 'DISTINCTCOUNT'
                    ? 'distinct'
                    : upper.toLowerCase();
            return String(aggregateRows(rows, col, mapped));
        });
        if (!/^[\d\s+\-*/().]+$/.test(expr)) {
            return {
                value: 0,
                error: 'Use SUM(col), AVERAGE(col), COUNT(col), DISTINCTCOUNT(col), DIVIDE(a,b), + - * /',
            };
        }
        return { value: evalArithmetic(expr), error: null };
    }
    catch (err) {
        return { value: 0, error: err instanceof Error ? err.message : 'Syntax error' };
    }
}
/**
 * Evaluates a row-level calculated column formula, e.g.:
 *   [revenue] - [profit]
 *   ([profit] / [revenue]) * 100
 */
export function applyCalculatedColumns(rows, calcs) {
    if (!calcs || calcs.length === 0)
        return rows;
    return rows.map((row) => {
        const out = { ...row };
        for (const calc of calcs) {
            let expr = calc.expression.trim();
            expr = expr.replace(/\[([^\]]+)\]/g, (_m, colName) => {
                const val = toNum(out[colName.trim()]);
                return String(val ?? 0);
            });
            if (/^[\d\s+\-*/().]+$/.test(expr)) {
                out[calc.name] = Math.round(evalArithmetic(expr) * 100) / 100;
            }
            else {
                out[calc.name] = null;
            }
        }
        return out;
    });
}
export function formatMeasureValue(value, format = 'number') {
    if (!Number.isFinite(value))
        return '0';
    if (format === 'percent')
        return `${value.toFixed(1)}%`;
    const abs = Math.abs(value);
    const prefix = format === 'currency' ? '₹' : '';
    if (abs >= 10_000_000)
        return `${prefix}${(value / 10_000_000).toFixed(2)}Cr`;
    if (abs >= 100_000)
        return `${prefix}${(value / 100_000).toFixed(2)}L`;
    if (abs >= 1_000)
        return `${prefix}${(value / 1_000).toFixed(1)}K`;
    return `${prefix}${Number.isInteger(value) ? value.toLocaleString() : value.toFixed(2)}`;
}
