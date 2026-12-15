const { getDefaultConfig } = require('expo/metro-config')
const config = getDefaultConfig(__dirname)
config.resolver.blockList = new RegExp(
  '^' + __dirname.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '/(\\.venv|data|vision|dist|server)/',
)
module.exports = config
