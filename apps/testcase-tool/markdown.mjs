export const fields = ['REQ', 'Priority', 'Type', 'Technique', 'Precondition', 'Data', 'Steps', 'Expected'];
export const roleKey = /^[a-z][a-z0-9-]{0,31}$/;
export const sessionRole = item => /^\s*\[SESSION:\s*([a-z][a-z0-9-]{0,31})\s*\]/mi.exec(item.values.Precondition || '')?.[1].toLowerCase() || '';
export const authKeys = role => ['USERNAME', 'PASSWORD'].map(field => 'AUTH_' + role.toUpperCase().replaceAll('-', '_') + '_' + field);
export const inputKeys = item => [...new Set((item.values.Data || '').match(/\b[A-Z][A-Z0-9]+(?:_[A-Z0-9]+)+\b/g) || [])];
export const caseSignature = item => JSON.stringify(Object.fromEntries(fields.map(field => [field, item.values[field]?.trim()])));
export const requirementRow = /^\s*\|\s*(REQ-[A-Z0-9]+-\d{3})\s*\|/;
export const requirementIds = markdown => [...new Set(markdown.split(/\r?\n/).map(line => requirementRow.exec(line)?.[1]).filter(Boolean))];

export function checkCoverage(cases, requirements) {
  const unique = new Map();
  for (const original of cases) {
    const refs = original.values.REQ.split(/[,;]/).map(ref => ref.trim());
    const key = JSON.stringify(['Precondition', 'Data', 'Steps', 'Expected'].map(name => original.values[name].trim()));
    const previous = unique.get(key);
    if (!previous) {
      unique.set(key, { ...original, values: { ...original.values, REQ: [...new Set(refs)].join(', ') } });
      continue;
    }
    previous.values.REQ = [...new Set([...previous.values.REQ.split(', '), ...refs])].join(', ');
    if (original.values.Priority < previous.values.Priority) previous.values.Priority = original.values.Priority;
    if (original.values.Type === 'smoke') previous.values.Type = 'smoke';
    if (original.title.endsWith('[ASSUMPTION]') && !previous.title.endsWith('[ASSUMPTION]')) previous.title += ' [ASSUMPTION]';
  }
  const merged = [...unique.values()];
  const covered = new Set(merged.flatMap(item => item.values.REQ.split(', ')));
  return {
    cases: merged,
    quality: { duplicates: cases.length - merged.length, checked: requirements.length, uncovered: requirements.filter(id => !covered.has(id)) },
  };
}

export function parseMarkdown(markdown) {
  const sections = markdown.replace(/^\uFEFF/, '').split(/\r?\n/);
  const start = sections.findIndex(line => /^## Danh sách test case\s*$/.test(line));
  if (start < 0) throw new Error('Thiếu mục “Danh sách test case”.');
  const cases = [];
  let current;
  let field;
  for (const line of sections.slice(start + 1)) {
    if (line.startsWith('## ')) break;
    const heading = /^### (TC-[A-Z0-9]+-\d{3})\s+[—–-]\s+(.+)$/.exec(line);
    if (heading) {
      current = { id: heading[1], title: heading[2], status: 'DRAFT', values: {}, extras: [] };
      cases.push(current);
      field = undefined;
    } else if (current && line.startsWith('- ')) {
      const entry = /^- ([^:]+):\s?(.*)$/.exec(line);
      field = fields.find(name => name.toLowerCase() === entry?.[1].toLowerCase());
      if (field) current.values[field] = entry[2];
      else current.extras.push(line);
    } else if (current && field && /^\s+\S/.test(line)) {
      const value = current.values[field];
      const text = field === 'Steps' ? line.trim().replace(/^\d+\.\s+/, '') : line.trim();
      current.values[field] = value ? value + '\n' + text : text;
    } else if (line.startsWith('### ')) {
      throw new Error('Tiêu đề test case chưa đúng định dạng: ' + line);
    }
  }
  if (!cases.length) throw new Error('Không tìm thấy test case.');
  if (new Set(cases.map(item => item.id)).size !== cases.length) throw new Error('Tệp có ID test case trùng nhau.');
  const code = cases[0].id.split('-')[1];
  if (cases.some(item => item.id.split('-')[1] !== code)) throw new Error('Các test case phải có cùng feature code.');
  return { header: sections.slice(0, start).join('\n').trimEnd(), code, cases, next: Math.max(...cases.map(item => Number(item.id.split('-')[2]))) + 1, version: 1, approved: null };
}

export function validate(item, fieldLabels = {}) {
  const missing = ['title', ...fields].filter(name => !(name === 'title' ? item.title : item.values[name])?.trim());
  if (missing.length) return 'Thiếu trường: ' + missing.map(name => fieldLabels[name] || name).join(', ');
  if (!/^REQ-[A-Z0-9]+-\d{3}(?:\s*[,;]\s*REQ-[A-Z0-9]+-\d{3})*$/.test(item.values.REQ.trim())) return 'REQ phải có dạng REQ-CODE-001.';
  if (!['P1', 'P2', 'P3'].includes(item.values.Priority) || !['smoke', 'regression'].includes(item.values.Type)) return 'Priority hoặc Type chưa hợp lệ.';
  return '';
}

export function serializeApproved(state) {
  const cases = state.cases.filter(item => item.status === 'ACCEPTED' || item.status === 'APPROVED');
  const matrix = new Map();
  const entries = cases.map(item => {
    const refs = item.values.REQ.split(/[,;]/).map(ref => ref.trim());
    for (const ref of refs) matrix.set(ref, [...(matrix.get(ref) || []), item.id]);
    return [
      '### ' + item.id + ' — ' + item.title,
      ...fields.map(field => {
        const value = item.values[field].trim();
        if (field === 'Steps') {
          return '- Steps:\n' + value.split('\n').filter(line => line.trim()).map((line, i) => '  ' + (i + 1) + '. ' + line.trim()).join('\n');
        }
        return '- ' + field + ': ' + value.replaceAll('\n', '\n  ');
      }),
      ...item.extras,
    ].join('\n');
  });
  const traceability = [...matrix].map(([req_id, testcase_ids]) => ({ req_id, testcase_ids }));
  const md = [
    state.header, '## Danh sách test case', entries.join('\n\n'), '## Ma trận truy vết',
    ['| REQ | Test cases |', '|---|---|', ...traceability.map(row => '| ' + row.req_id + ' | ' + row.testcase_ids.join(', ') + ' |')].join('\n'),
  ].join('\n\n') + '\n\n';
  return { md, traceability, cases };
}
