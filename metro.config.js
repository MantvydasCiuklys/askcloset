const { getDefaultConfig } = require('expo/metro-config')
const path = require('node:path')
const config = getDefaultConfig(__dirname)
config.resolver.blockList = new RegExp(
  '^' +
    __dirname.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') +
    '[\\\\/](\\.venv|data|vision|dist|server)[\\\\/]',
)
// The Lucide package entry initializes every icon. Keep standard package
// resolution for native builds and dependencies with their own icon needs.
const resolveRequest = config.resolver.resolveRequest
const source = path.join(__dirname, 'src') + path.sep
config.resolver.resolveRequest = (context, name, platform) => {
  if (
    platform === 'web' &&
    name === 'lucide-react-native' &&
    (context.originModulePath.startsWith(source) ||
      context.originModulePath === path.join(__dirname, 'index.ts'))
  ) {
    return { type: 'sourceFile', filePath: path.join(source, 'icons.web.ts') }
  }
  return (resolveRequest ?? context.resolveRequest)(context, name, platform)
}
module.exports = config
