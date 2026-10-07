// One-time migration helper; --check reports untranslated static copy.
import ts from 'typescript';
import { readFileSync, writeFileSync } from 'node:fs';
import { messages } from '../shared/messages.ts';
const files = ['mobile/App.tsx', 'mobile/src/ui.tsx', 'mobile/src/screens.tsx', 'mobile/src/forms.tsx', 'mobile/src/api.ts', 'src/App.tsx', 'src/components.tsx', 'src/pages.tsx'];
for (const file of files) {
  let source = readFileSync(file, 'utf8');
  const ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const changes = [], missing = new Set();
  const normalize = value => value.replace(/\s+/g, ' ').trim();
  function walk(node) {
    if (ts.isCallExpression(node) && node.expression.getText(ast) === 't') return;
    // These are stable question identifiers, not translated application state.
    if (file === 'src/pages.tsx' && ts.isCallExpression(node) && node.expression.getText(ast) === 'useState' && node.arguments.some(a => ts.isStringLiteral(a) && a.text === 'What needs my attention today?')) return;
    if (file === 'src/pages.tsx' && ts.isArrayLiteralExpression(node) && node.elements.some(a => ts.isStringLiteral(a) && a.text === 'What needs my attention today?')) return;
    if (ts.isJsxText(node)) {
      const key = normalize(node.text);
      if (messages[key]) changes.push([node.getStart(ast), node.end, `{t(${JSON.stringify(key)})}`]);
      else if (/[A-Za-z]/.test(key) && !['Siteflow', 'siteflow', 'PDF', 'Excel', 'AI', 'LIVE'].includes(key)) missing.add(key);
      return;
    }
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
      const key = normalize(node.text), parent = node.parent;
      if (!messages[key] || !/[A-Z]/.test(key)) return;
      if ((ts.isPropertyAssignment(parent) && parent.name === node) || ts.isImportDeclaration(parent) || ts.isLiteralTypeNode(parent)) return;
      // Stable values passed to choices remain unchanged; their labels use label().
      if (ts.isArrayLiteralExpression(parent) && ['No material', 'No work front', 'No prepared work front', 'Equipment failure', 'Weather delay', 'No operator', 'Management delay'].includes(key)) return;
      const replacement = `t(${JSON.stringify(key)})`;
      changes.push([node.getStart(ast), node.end, ts.isJsxAttribute(parent) ? `{${replacement}}` : replacement]);
      return;
    }
    ts.forEachChild(node, walk);
  }
  walk(ast);
  if (process.argv.includes('--check')) { console.log(file, 'UNTRANSLATED JSX', [...missing]); continue; }
  for (const [start,end,replacement] of changes.sort((a,b) => b[0]-a[0])) source = source.slice(0,start) + replacement + source.slice(end);
  const path = file === 'mobile/App.tsx' ? './src/i18n' : './i18n';
  if (!/import.*\bt\b.*from ["']\.\/(src\/)?i18n/.test(source)) source = `import { t, getLanguage, getLocale } from '${path}';\n` + source;
  writeFileSync(file, source);
  console.log(file, changes.length, 'replacements; remaining JSX:', [...missing]);
}
