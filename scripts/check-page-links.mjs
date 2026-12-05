import fs from 'node:fs'
import path from 'node:path'
import ts from 'typescript'

const root = process.cwd()
const appRoot = path.join(root, 'app')
const sourceFiles = []
const routes = []

function walk(directory, onFile) {
  if (!fs.existsSync(directory)) return
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const fullPath = path.join(directory, entry.name)
    if (entry.isDirectory()) walk(fullPath, onFile)
    else onFile(fullPath)
  }
}

function appRouteFromFile(file) {
  const relative = path.relative(appRoot, file).split(path.sep).join('/')
  if (relative.endsWith('/page.tsx') || relative === 'page.tsx') {
    const pathname = `/${relative.replace(/\/page\.tsx$/, '').replace(/^page\.tsx$/, '')}`
    return pathname === '/' ? '/' : pathname.replace(/\/$/, '')
  }
  if (relative.endsWith('/route.ts') || relative === 'route.ts') {
    const routePath = relative.replace(/\/route\.ts$/, '').replace(/^route\.ts$/, '')
    return `/${routePath}`.replace(/\/$/, '')
  }
  return null
}

walk(appRoot, file => {
  const route = appRouteFromFile(file)
  if (route) routes.push(route)
  if (/\.(tsx|ts)$/.test(file)) sourceFiles.push(file)
})

function routeMatches(pathname) {
  const candidate = pathname.split('/').filter(Boolean)
  return routes.some(route => {
    const pattern = route.split('/').filter(Boolean)
    let i = 0
    for (; i < pattern.length; i += 1) {
      const segment = pattern[i]
      if (/^\[\.\.\.[^\]]+\]$/.test(segment)) return i <= candidate.length
      if (/^\[\[\.\.\.[^\]]+\]\]$/.test(segment)) return true
      if (candidate[i] === undefined) return false
      if (/^\[[^\]]+\]$/.test(segment)) continue
      if (segment !== candidate[i]) return false
    }
    return i === candidate.length
  })
}

const failures = []
const checked = new Set()

function checkLiteral(value, file, node, sourceFile) {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//')) return
  const pathname = value.split(/[?#]/, 1)[0].replace(/\/$/, '') || '/'
  // Public files and framework assets are not App Router pages.
  if (pathname.startsWith('/_next/') || /\.[a-z0-9]{2,8}$/i.test(pathname)) return
  if (!checked.has(pathname)) checked.add(pathname)
  if (!routeMatches(pathname)) {
    const { line } = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile))
    failures.push(`${path.relative(root, file)}:${line + 1} -> ${value}`)
  }
}

for (const file of sourceFiles) {
  const text = fs.readFileSync(file, 'utf8')
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS)

  function visit(node) {
    if (ts.isJsxAttribute(node) && node.name.getText(source) === 'href' && node.initializer && ts.isStringLiteral(node.initializer)) {
      checkLiteral(node.initializer.text, file, node.initializer, source)
    }

    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
      const method = node.expression.name.text
      if ((method === 'push' || method === 'replace') && node.arguments.length > 0 && ts.isStringLiteral(node.arguments[0])) {
        checkLiteral(node.arguments[0].text, file, node.arguments[0], source)
      }
    }

    if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.EqualsToken && ts.isPropertyAccessExpression(node.left) && node.left.name.text === 'href' && ts.isStringLiteral(node.right)) {
      checkLiteral(node.right.text, file, node.right, source)
    }

    ts.forEachChild(node, visit)
  }

  visit(source)
}

if (failures.length) {
  console.error(`Found ${failures.length} static internal link(s) with no matching App Router page/API route:`)
  for (const failure of failures) console.error(`  - ${failure}`)
  process.exitCode = 1
} else {
  console.log(`Page-link check passed: ${routes.length} App Router routes checked; ${checked.size} static internal paths resolve.`)
}
