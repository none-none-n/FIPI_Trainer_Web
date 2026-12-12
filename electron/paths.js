const { app } = require('electron')
const fs = require('fs')
const path = require('path')

const projectRoot = path.join(__dirname, '..')
const isPackaged = app.isPackaged
const resourcesRoot = isPackaged ? process.resourcesPath : projectRoot

function ensureDir(dir) {
  try {
    fs.mkdirSync(dir, { recursive: true })
  } catch (_) {}
  return dir
}

function writableRoot() {
  const portableDir = process.env.PORTABLE_EXECUTABLE_DIR
  let preferred = projectRoot
  if (portableDir) preferred = portableDir
  else if (isPackaged) preferred = app.getPath('userData')
  try {
    ensureDir(preferred)
    const probe = path.join(preferred, '.write-test')
    fs.writeFileSync(probe, 'ok')
    fs.unlinkSync(probe)
    return preferred
  } catch (_) {
    return ensureDir(app.getPath('userData'))
  }
}

const dataDir = path.join(resourcesRoot, 'data')
const imagesDir = path.join(resourcesRoot, 'images')
const assetsDir = path.join(resourcesRoot, 'assets')
const userDir = writableRoot()
const dbPath = path.join(ensureDir(path.join(userDir, 'data')), 'progress.db')
const configPath = path.join(userDir, 'config.json')
const complaintsDir = ensureDir(path.join(userDir, 'data', 'complaints'))

module.exports = {
  projectRoot,
  resourcesRoot,
  isPackaged,
  dataDir,
  imagesDir,
  assetsDir,
  userDir,
  dbPath,
  configPath,
  complaintsDir,
  ensureDir,
}
