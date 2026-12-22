// JSON 战斗策略（BetterGI 0.62+）的可读化工具：
// 把动作串与条件表达式翻译成中文，供策略详情页渲染。

const KEY_NAMES = {
  LBUTTON: '左键', RBUTTON: '右键', MBUTTON: '中键',
};

const MOVE_NAMES = {
  w: '前进', s: '后退', a: '左移', d: '右移',
};

function keyName(raw) {
  const base = raw.replace(/^VK_/i, '').toUpperCase();
  return KEY_NAMES[base] || base;
}

function fmtSec(x) {
  const n = Number(Number(x).toFixed(4));
  return `${n} 秒`;
}

// 条件中引用的动作名仅作为标识符，不能把其中的字母或数字当成操作。
export function combatTextParts(text) {
  const parts = [];
  const tokens = /「[^」]*」|(?<![a-z_])[eq]+(?![a-z_])|(?:\d+(?:\.\d+)?|\.\d+)\s*秒/gi;
  let start = 0;
  for (const {0: token, index} of text.matchAll(tokens)) {
    if (token.startsWith('「')) continue;
    const prefix = text.slice(start, index);
    // 仅用时钟代替独立的等待指令，保留“按住”“重击”等动作及条件中的时间关系。
    const wait = token.endsWith('秒') && start === 0 && (prefix === '等 ' || prefix === '(等 ');
    const label = wait ? prefix.slice(0, -2) : prefix;
    if (label) parts.push({type: 'text', text: label});
    if (token.endsWith('秒')) {
      const seconds = Number(token.slice(0, -1));
      parts.push({type: 'time', text: `${seconds} 秒`, seconds, wait});
    } else {
      for (const key of token) parts.push({type: 'key', text: key.toUpperCase()});
    }
    start = index + token.length;
  }
  if (start < text.length) parts.push({type: 'text', text: text.slice(start)});
  return parts;
}

// 按顶层逗号切分，避免拆开函数参数里的逗号
export function splitCmds(action) {
  const out = [];
  let buf = '';
  let depth = 0;
  for (const ch of String(action || '')) {
    if (ch === '(') depth += 1;
    else if (ch === ')') depth -= 1;
    if (ch === ',' && depth === 0) {
      out.push(buf);
      buf = '';
    } else {
      buf += ch;
    }
  }
  if (buf.trim()) out.push(buf);
  return out.map((x) => x.trim()).filter(Boolean);
}

function parseSteps(action) {
  const steps = [];
  const parts = splitCmds(action);

  for (const p of parts) {
    let m;

    if ((m = p.match(/^keypress\(([A-Za-z0-9_]+)\)$/))) {
      const base = m[1].replace(/^VK_/i, '').toUpperCase();
      if (base === 'LBUTTON') steps.push(['attack', '普攻']);
      else if (base === 'E') steps.push(['skill', 'E']);
      else if (base === 'Q') steps.push(['skill', 'Q']);
      else steps.push(['hold', `点按 ${keyName(base)}`]);
      continue;
    }

    if ((m = p.match(/^(e|q|skill|burst)(?:\((hold)\))?$/i))) {
      const label = /^(e|skill)$/i.test(m[1]) ? 'E' : 'Q';
      steps.push(['skill', m[2] ? `长按 ${label}` : label]);
      continue;
    }

    if ((m = p.match(/^(?:attack|普攻|普通攻击)(?:\(([\d.]+)\))?$/))) {
      steps.push(['attack', m[1] ? `普攻 ${fmtSec(m[1])}` : '普攻']);
      continue;
    }

    if ((m = p.match(/^(?:charge|重击)(?:\(([\d.]+)\))?$/))) {
      steps.push(['charge', m[1] ? `重击 ${fmtSec(m[1])}` : '重击']);
      continue;
    }

    if ((m = p.match(/^(?:wait|after|等待)\(([\d.]+)\)$/))) {
      steps.push(['wait', Number(m[1])]);
      continue;
    }

    if (Object.hasOwn(MOVE_NAMES, p.toLowerCase())) {
      steps.push(['move', MOVE_NAMES[p.toLowerCase()]]);
      continue;
    }

    if ((m = p.match(/^([wasdWASD])\(([\d.]+)\)$/))) {
      steps.push(['move', `${MOVE_NAMES[m[1].toLowerCase()]} ${fmtSec(m[2])}`]);
      continue;
    }

    if (p === 'j' || p === 'jump' || p === '跳跃') {
      steps.push(['move', '跳跃']);
      continue;
    }

    if (p === 'dash' || p === '冲刺') {
      steps.push(['move', '冲刺']);
      continue;
    }
    if ((m = p.match(/^(?:dash|冲刺)\(([\d.]+)\)$/))) {
      steps.push(['move', `冲刺 ${fmtSec(m[1])}`]);
      continue;
    }

    if ((m = p.match(/^click\((left|middle|right)\)$/i))) {
      const button = {left: '左键', middle: '中键', right: '右键'}[m[1].toLowerCase()];
      steps.push(['text', `点按${button}`]);
      continue;
    }
    if (p === 'check' || p === '检测') {
      steps.push(['text', '检查战斗是否结束']);
      continue;
    }
    if (p === 'ready' || p === '完成') {
      steps.push(['text', '等角色就绪']);
      continue;
    }
    if (p === 'round') {
      steps.push(['text', '回合标记']);
      continue;
    }

    if ((m = p.match(/^(?:verticalscroll|scroll)\(\s*(-?\d+)\s*\)$/))) {
      const n = Number(m[1]);
      steps.push(['text', n < 0 ? `滚轮向下 ${Math.abs(n)} 格` : `滚轮向上 ${n} 格`]);
      continue;
    }

    if ((m = p.match(/^(?:walk|行走)\(\s*([wasdWASD])\s*,\s*([\d.]+)\s*\)$/))) {
      steps.push(['move', `${MOVE_NAMES[m[1].toLowerCase()]} ${fmtSec(m[2])}`]);
      continue;
    }

    if ((m = p.match(/^moveby\(\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*\)$/))) {
      const dx = Number(m[1]);
      const dy = Number(m[2]);
      if (dy === 0 && dx !== 0) steps.push(['move', `视角向${dx > 0 ? '右' : '左'}转 ${Math.abs(dx)}`]);
      else if (dx === 0 && dy !== 0) steps.push(['move', `视角向${dy > 0 ? '下' : '上'}转 ${Math.abs(dy)}`]);
      else steps.push(['move', `视角转动 (${dx}, ${dy})`]);
      continue;
    }

    steps.push(['other', p]);
  }

  return steps;
}

function mergeSteps(steps) {
  const merged = [];
  for (const [kind, val] of steps) {
    if (kind === 'attack') {
      if (merged.length && merged[merged.length - 1][0] === 'attack') {
        merged[merged.length - 1][1].push(val);
      } else {
        merged.push([kind, [val]]);
      }
      continue;
    }
    if (merged.length && kind === 'wait' && merged[merged.length - 1][0] === 'wait') {
      merged[merged.length - 1][1] += val;
      continue;
    }
    merged.push([kind, val]);
  }
  return merged;
}

function joinSteps(items) {
  const out = [];
  for (const [kind, val] of items) {
    if (kind === 'attack') {
      const uniq = new Set(val);
      if (uniq.size === 1) out.push(val.length > 1 ? `${val[0]} ×${val.length}` : val[0]);
      else out.push(val.join('、'));
    } else if (kind === 'wait') {
      out.push(`等 ${fmtSec(val)}`);
    } else {
      out.push(val);
    }
  }
  return out;
}

// 只合并中间没有其他操作的按键。移动中冲刺等组合保留按下和松开的次序。
function wrapHolds(items) {
  const out = [];
  for (let i = 0; i < items.length; i++) {
    const [kind, val] = items[i];
    const match = kind === 'other' && val.match(/^key(down|up)\(([A-Za-z0-9_]+)\)$/i);
    if (!match) {
      out.push(items[i]);
      continue;
    }
    const name = keyName(match[2]);
    const key = /^[A-Z0-9_]+$/.test(name) ? ` ${name}` : name;
    if (match[1].toLowerCase() === 'up') {
      out.push(['hold', `松开${key}`]);
      continue;
    }
    const hasWait = items[i + 1]?.[0] === 'wait';
    const wait = hasWait ? items[i + 1][1] : 0;
    const end = i + (hasWait ? 2 : 1);
    if (items[end]?.[1] === `keyup(${match[2]})`) {
      out.push(['hold', wait <= 0.05 ? `点按${key}` : `按住${key} ${fmtSec(wait)}`]);
      i = end;
    } else {
      out.push(['hold', `按住${key}`]);
    }
  }
  return out;
}

// 用相邻片段的相等项数找重复连招，避免为每个候选片段反复 slice 和拼接字符串。
function compressAll(steps) {
  const result = [];
  for (let start = 0; start < steps.length;) {
    let length = 1;
    let count = 1;
    for (let size = 1; size <= 32 && start + size * 2 <= steps.length; size++) {
      let matched = 0;
      while (start + size + matched < steps.length &&
             steps[start + matched] === steps[start + size + matched]) matched++;
      const repeats = 1 + Math.floor(matched / size);
      if (repeats > 1 && size * repeats >= 6 && size * repeats > length * count) {
        length = size;
        count = repeats;
      }
    }
    result.push(count === 1 ? steps[start] : `(${steps.slice(start, start + length).join(' → ')}) ×${count}`);
    start += length * count;
  }
  return result;
}

export function translateAction(action) {
  const steps = wrapHolds(mergeSteps(parseSteps(action)));
  return compressAll(joinSteps(steps));
}

// ---------- 条件表达式 ----------

// 只在括号外拆分，保留每层的逻辑分组和函数参数。
function splitTop(expr, operators) {
  const parts = [];
  let start = 0;
  let depth = 0;
  for (let i = 0; i < expr.length; i++) {
    if (expr[i] === '(') depth++;
    if (expr[i] === ')') depth--;
    if (depth !== 0) continue;
    const op = operators.find((candidate) => expr.startsWith(candidate, i));
    if (!op) continue;
    parts.push(expr.slice(start, i).trim(), op);
    i += op.length - 1;
    start = i + 1;
  }
  parts.push(expr.slice(start).trim());
  return parts;
}

function unwrap(expr) {
  for (let n = 0; n < 32 && expr.startsWith('(') && expr.endsWith(')'); n++) {
    let depth = 0;
    for (let i = 0; i < expr.length - 1; i++) {
      if (expr[i] === '(') depth++;
      if (expr[i] === ')') depth--;
      if (!depth) return expr;
    }
    if (depth !== 1) return expr;
    expr = expr.slice(1, -1).trim();
  }
  return expr;
}

const numberPattern = /^-?(?:\d+(?:\.\d*)?|\.\d+)$/;
const comparison = { '>=': '≥', '<=': '≤', '==': '=', '!=': '≠', '>': '>', '<': '<', '=': '=' };
const opposite = { '>': '≤', '<': '≥', '≥': '<', '≤': '>', '=': '≠', '≠': '=' };

function countPeriod(start, end = 't') {
  if (!start) return '';
  const time = (s) => s.replace(/\s+/g, '').replace(/^t\(\)/i, 't');
  const from = time(start);
  const to = time(end);
  if (/^t-[\d.]+$/.test(from)) {
    if (to === 't') return `近 ${from.slice(2)} 秒内 `;
    if (/^t-[\d.]+$/.test(to)) return `${from.slice(2)} 秒前至 ${to.slice(2)} 秒前 `;
  }
  if (numberPattern.test(from) && (to === 't' || numberPattern.test(to))) {
    return to === 't' ? `开战 ${from} 秒后 ` : `开战后 ${from} 至 ${to} 秒内 `;
  }
  return null;
}

export function translateCondition(exprRaw, character = '', actionName = '') {
  const source = String(exprRaw ?? '').trim();
  if (!source) return '';
  const target = (name) => {
    if (!name || name === actionName) return '';
    return /^-?\d+$/.test(name) ? `#${name}` : `「${name}」`;
  };

  function value(raw, op = '', depth = 0) {
    if (depth > 32) return null;
    const src = unwrap(raw);
    if (numberPattern.test(src)) return { text: src, numeric: true };
    const offset = src.match(/^t(?:\(\))?\s*([-+])\s*([\d.]+)$/i);
    if (offset) return { text: `开战时长 ${offset[1]} ${offset[2]} 秒`, unit: '秒' };
    const match = src.match(/^([a-z-]+)(?:\s*\((.*)\))?$/is);
    if (!match) return null;
    const fn = match[1].toLowerCase();
    const args = match[2]?.trim() ? splitTop(match[2], [',']).filter((_, i) => i % 2 === 0) : [];
    const [a, b, c] = args;
    if (args.includes('')) return null;
    if (!['min', 'max', 'count', 'last-exec', 'battle-time'].includes(fn) && args.length > 1) return null;
    if (a && !['min', 'max'].includes(fn) && /[()&|*/]/.test(a)) return null;
    const role = a && a !== character ? `${a} ` : '';
    const subject = target(a);
    const elapsed = (id) => !id ? '执行间隔' : id.startsWith('#') ? `距 ${id} 上次执行` : `距${id}上次执行`;

    switch (fn) {
      case 'e-ready':
      case 'q-ready': return { text: `${role}${fn[0].toUpperCase()} 就绪`, negative: `${role}${fn[0].toUpperCase()} 未就绪` };
      case 'in-party': return a ? { text: `${a}在队中`, negative: `${a}不在队中` } : null;
      case 'onfield': return { text: '在场', negative: '不在场' };
      case 'low-hp': return { text: '血量偏低', negative: '血量正常' };
      case 'last-check': return { text: '距上次战斗检测', unit: '秒' };
      case 't': return { text: '开战时长', unit: '秒' };
      case 'e-cd': return { text: `${role}E 剩余冷却`, unit: '秒', fn, subject: a || character || '本角色' };
      case 'since': return { text: elapsed(subject), unit: '秒', fn, subject: subject || '本动作' };
      case 'count': {
        const period = countPeriod(b, c);
        if (period === null || args.length > 3) return null;
        const prefix = period + (subject ? subject + ' ' : '');
        return { text: prefix + (op ? '执行' : '执行次数'), unit: '次', prefix, period, fn, subject: subject || '本动作' };
      }
      case 'last-exec':
      case 'battle-time': {
        if (!numberPattern.test(a) || (b && b !== 'true' && b !== 'false')) return null;
        const label = fn === 'last-exec' ? elapsed(target(c)) : '开战时长';
        return { text: `${label} ${b === 'false' ? '<' : '>'} ${a} 秒` };
      }
      case 'min':
      case 'max': {
        const items = args.map((arg) => value(arg, '', depth + 1));
        if (!items.length || items.some((item) => !item)) return null;
        const first = items[0];
        const same = items.every((item) => item.fn === first.fn && item.period === first.period);
        const names = items.map((item) => item.subject).join('、');
        const min = fn === 'min';
        if (same && first.fn === 'since') return { text: min ? `距${names}最近一次执行` : `${names}距上次执行的最长时间`, unit: '秒' };
        if (same && first.fn === 'e-cd') return { text: `${names}的 E 剩余冷却${min ? '最短' : '最长'}`, unit: '秒' };
        if (same && first.fn === 'count' && ['>', '<', '≥', '≤'].includes(op)) {
          const all = min === (op === '>' || op === '≥');
          const subjects = items.map(item => item.subject).join(all ? '、' : ' 或 ');
          return { text: `${first.period}${subjects} ${all ? '均' : ''}执行`, unit: '次' };
        }
        const unit = items.every((item) => item.unit === first.unit) ? first.unit : '';
        return { text: `${min ? '最小值' : '最大值'}（${items.map((item) => item.text).join('、')}）`, unit };
      }
      default: return null;
    }
  }

  function condition(raw, parent = '', negated = false, depth = 0) {
    const expr = unwrap(raw);
    if (!expr || depth > 32) return null;
    if (expr === 'true' || expr === 'false') return (expr === 'true') !== negated ? '' : '不触发';

    for (const logical of ['||', '&&']) {
      const split = splitTop(expr, [logical]);
      if (split.length === 1) continue;
      const parts = split.filter((_, i) => i % 2 === 0);
      const or = logical === '||';
      const group = or ? /^in-party\(([^(),]+)\)$/i : /^!\s*in-party\(([^(),]+)\)$/i;
      const names = [];
      const labels = [];
      for (const part of parts) {
        const member = unwrap(part).match(group);
        if (member) names.push(member[1].trim());
        else labels.push(condition(part, logical, false, depth + 1));
      }
      if (names.length) {
        const list = names.join('、');
        labels.unshift(or ? `队中有${list}${names.length > 1 ? '之一' : ''}` : `队中无${list}`);
      }
      if (labels.includes(null)) return null;
      const visible = or ? labels.filter((s) => s !== '不触发') : labels.filter(Boolean);
      if ((or && labels.includes('')) || (!or && !visible.length)) return negated ? '不触发' : '';
      if (!visible.length || (!or && visible.includes('不触发'))) return negated ? '' : '不触发';
      const text = visible.join(or ? ' 或 ' : '，');
      if (negated) return `不满足（${text}）`;
      return parent && parent !== logical && visible.length > 1 ? `（${text}）` : text;
    }

    const parts = splitTop(expr, Object.keys(comparison));
    if (parts.length === 3) {
      const [left, operator, right] = parts;
      const op = negated ? opposite[comparison[operator]] : comparison[operator];
      const lhs = value(left, op);
      const rhs = value(right);
      if (!lhs || !rhs) return null;
      if (lhs.fn === 'count' && rhs.numeric) {
        const zero = /^0(?:\.0+)?$/.test(rhs.text);
        const one = /^1(?:\.0+)?$/.test(rhs.text);
        if ((zero && ['=', '≤'].includes(op)) || (one && op === '<')) return lhs.prefix + '未执行过';
        if ((zero && ['≠', '>'].includes(op)) || (one && op === '≥')) return lhs.prefix + '已执行过';
      }
      if (lhs.fn === 'since' && lhs.subject === '本动作' && rhs.fn === 'since' && op === '>') {
        return `比 ${rhs.subject} 更久未执行`;
      }
      if (lhs.unit && rhs.numeric && (op === '>' || op === '<')) {
        const word = op === '>' ? '超过' : lhs.unit === '秒' ? '不足' : '少于';
        return `${lhs.text}${word} ${rhs.text} ${lhs.unit}`;
      }
      return `${lhs.text} ${op} ${rhs.text}${rhs.numeric && lhs.unit ? ' ' + lhs.unit : ''}`;
    }
    if (expr.startsWith('!')) return condition(expr.slice(1).trim(), parent, !negated, depth + 1);
    const atom = value(expr);
    if (!atom) return null;
    return negated ? atom.negative || `不满足（${atom.text}）` : atom.text;
  }

  return condition(source) ?? source;
}

// ---------- 策略结构整理 ----------

export const isCombatFile = path => /^combat[\\/].+\.json$/i.test(path);

export function parseCombatFile(path, text) {
  if (!isCombatFile(path)) return null;
  try {
    const data = JSON.parse(text.replace(/^\uFEFF/, ''));
    const actions = data?.Actions ?? data?.actions;
    const info = data?.Info ?? data?.info ?? {};
    const before = info.PreActions ?? info.preActions ?? [];
    if (!Array.isArray(actions) || !Array.isArray(before)) return null;

    const rows = [];
    for (const [id, a] of actions.entries()) {
      if (!a || typeof a !== 'object' || Array.isArray(a)) return null;
      const ownIndex = a.Index ?? a.index ?? 0;
      const character = a.Character ?? a.character ?? '';
      const actionName = a.Name ?? a.name ?? '';
      const action = a.Action ?? a.action ?? '';
      const ensureCast = a.EnsureCast ?? a.ensureCast ?? false;
      const extra = a.MorePriorities ?? a.morePriorities ?? [];
      if (![character, actionName, action].every(x => typeof x === 'string') ||
          typeof ensureCast !== 'boolean' || !Array.isArray(extra)) return null;

      const steps = translateAction(action);
      const conditions = [a.Condition ?? a.condition ?? {}, ...extra];
      for (const [i, rule] of conditions.entries()) {
        const condition = rule.Expression ?? rule.expression ?? '';
        const priority = i ? (rule.Priority ?? rule.priority ?? 0) : ownIndex;
        if (typeof rule !== 'object' || Array.isArray(rule) ||
            typeof condition !== 'string' || !Number.isInteger(priority)) return null;
        rows.push({
          key: `${id}-${i}`, id, priority, ownIndex, isExtra: i > 0,
          character, actionName, steps, ensureCast,
          conditionText: translateCondition(condition, character, actionName),
        });
      }
    }

    // 同一优先级保持文件中的顺序，额外条件与主条件共用一个动作。
    rows.sort((a, b) => a.priority - b.priority);
    const preActions = before.map(raw => {
      const prefix = raw.match(/^[^\s,()]+\s+(?=\S)/)?.[0] || '';
      return prefix + translateAction(raw.slice(prefix.length)).join(' → ');
    });
    const description = info.Description ?? info.description;
    return { rows, preActions, description: typeof description === 'string' ? description : '' };
  } catch {
    // 格式不匹配时由详情页保留原文。
    return null;
  }
}
