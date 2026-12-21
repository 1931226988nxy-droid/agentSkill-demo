import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { camelize, toHandlerKey } from 'vue';
import { parse } from 'vue/compiler-sfc';

const components = fileURLToPath(new URL('../src/components/', import.meta.url));
const declarations = fileURLToPath(new URL('../types/components.d.ts', import.meta.url));

function readScript(file) {
  const source = readFileSync(join(components, file), 'utf8');
  const script = file.endsWith('.vue') ? parse(source).descriptor.scriptSetup.content : source;
  return ts.createSourceFile(file, script, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
}

// 两个附件组件共用同一组属性和事件。只读声明，不执行组件或加载 Ant。
const shared = new Map();
for (const statement of readScript('internal/uploadCollection.js').statements) {
  if (!ts.isVariableStatement(statement)) continue;
  for (const field of statement.declarationList.declarations) {
    shared.set(field.name.text, field.initializer);
  }
}

function optionKeys(node) {
  if (ts.isIdentifier(node) && shared.has(node.text)) return optionKeys(shared.get(node.text));
  if (ts.isArrayLiteralExpression(node)) return node.elements.map((item) => item.text);
  if (ts.isObjectLiteralExpression(node)) {
    return node.properties.flatMap((field) =>
      ts.isSpreadAssignment(field) ? optionKeys(field.expression) : field.name.text,
    );
  }
  throw new Error(`无法读取组件属性或事件 ${node.getText()}`);
}

function sourceKeys(file) {
  const keys = [];
  function visit(node) {
    if (ts.isCallExpression(node)) {
      const macro = node.expression.getText();
      if (macro === 'defineProps') keys.push(...optionKeys(node.arguments[0]));
      if (macro === 'defineEmits') {
        for (const event of optionKeys(node.arguments[0])) keys.push(toHandlerKey(camelize(event)));
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(readScript(file));
  return keys;
}

// 只查源码声明但公开类型缺失的键。透传给 Ant 的属性可以只出现在公开类型中。
export function checkComponentTypes(program) {
  const checker = program.getTypeChecker();
  const module = checker.getSymbolAtLocation(program.getSourceFile(declarations));
  const exports = checker.getExportsOfModule(module);
  const errors = [];
  for (const file of readdirSync(components).filter((name) => name.endsWith('.vue'))) {
    const name = file.slice(0, -4);
    const component = exports.find((entry) => entry.name === name);
    if (!component) {
      errors.push(`${name} 缺少公开组件声明`);
      continue;
    }
    // 与 InstanceType 一致，取最后一个重载，即组件未显式指定泛型时的签名。
    const constructor = checker.getTypeOfSymbol(component).getConstructSignatures().at(-1);
    const props = checker.getTypeOfSymbol(constructor.getReturnType().getProperty('$props'));
    const missing = sourceKeys(file).filter((key) => !props.getProperty(key));
    if (missing.length) errors.push(`${name} 缺少 ${missing.join('、')}`);
  }
  if (errors.length) throw new Error(`组件公开类型检查失败\n${errors.join('\n')}`);
}
