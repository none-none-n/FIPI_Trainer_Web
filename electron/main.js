const { app, BrowserWindow, ipcMain, protocol, net, dialog, shell, clipboard } = require('electron')
const { autoUpdater } = require('electron-updater')
const fs = require('fs')
const path = require('path')
const { pathToFileURL } = require('url')

const paths = require('./paths')
const data = require('./data')
const db = require('./db')
const { buildStats } = require('./stats')
const { exportStats } = require('./exporter')
const { buildReport, encryptForTeacher } = require('./report')

const DEFAULT_CONFIG = {
  theme: 'light',
  themeChosen: false,
  welcomeSeen: false,
  soundSuccess: true,
  soundError: true,
  learnerName: '',
  sidebarCollapsed: false,
  window: null,
}

const CONTACTS = [
  { name: 'Алексей Александрович', kind: 'Telegram', url: 'https://t.me/crysbar' },
  { name: 'Елизавета Марсельевна', kind: 'Telegram', url: 'https://t.me/phiseliz' },
  { name: 'Курс на Stepik', kind: 'Stepik', url: 'https://stepik.org/course/229521/promo' },
]
const COMPLAINT_EMAIL = 'supphysege@gmail.com'

let mainWindow = null

const logPath = path.join(paths.userDir, 'startup.log')
function log(...args) {
  try {
    fs.appendFileSync(logPath, `${new Date().toISOString()} ${args.join(' ')}\n`)
  } catch (_) {}
}

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'fipi',
    privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true },
  },
])

function loadConfig() {
  const config = { ...DEFAULT_CONFIG }
  try {
    const text = fs.readFileSync(paths.configPath, 'utf8').replace(/^\uFEFF/, '')
    const raw = JSON.parse(text)
    Object.assign(config, raw)
  } catch (_) {}
  if (!config.themeChosen) config.theme = 'light'
  return config
}

function saveConfig(config) {
  try {
    fs.writeFileSync(paths.configPath, JSON.stringify(config, null, 2), 'utf8')
  } catch (error) {
    console.error('config save failed', error)
  }
}

let config = null

function createWindow() {
  config = loadConfig()
  const bounds = config.window || {}
  mainWindow = new BrowserWindow({
    width: bounds.width || 1440,
    height: bounds.height || 900,
    x: bounds.x,
    y: bounds.y,
    minWidth: 1180,
    minHeight: 720,
    show: false,
    backgroundColor: '#f4f6fb',
    autoHideMenuBar: true,
    title: 'ФИПИ · Тренажёр ЕГЭ 2027 · Физика',
    icon: path.join(paths.assetsDir, 'app.ico'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  })

  if (process.env.VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL)
  } else {
    const options = {}
    if (process.env.FIPI_VIEW) options.search = `view=${encodeURIComponent(process.env.FIPI_VIEW)}`
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'), options)
  }

  mainWindow.webContents.on('did-finish-load', () => log('did-finish-load'))
  mainWindow.webContents.on('console-message', (_event, level, message, line, source) => {
    log(`[renderer:${level}] ${message} (${source}:${line})`)
  })
  mainWindow.webContents.on('did-fail-load', (_event, code, description) => {
    log('renderer load failed', code, description)
  })
  mainWindow.webContents.on('render-process-gone', (_event, details) => {
    log('renderer gone', JSON.stringify(details))
  })

  mainWindow.once('ready-to-show', () => mainWindow.show())

  mainWindow.on('close', () => {
    if (!mainWindow) return
    try {
      const b = mainWindow.getBounds()
      config.window = b
      saveConfig(config)
    } catch (_) {}
  })
}

function registerProtocol() {
  protocol.handle('fipi', (request) => {
    try {
      const url = new URL(request.url)
      let base = paths.imagesDir
      let name = decodeURIComponent(url.pathname).replace(/^\/+/, '')
      if (url.hostname === 'ref') {
        base = paths.assetsDir
        name = 'reference.png'
      } else if (url.hostname === 'app') {
        base = paths.assetsDir
      }
      const safe = path.basename(name)
      const file = path.join(base, safe)
      if (!file.startsWith(base)) return new Response('forbidden', { status: 403 })
      return net.fetch(pathToFileURL(file).toString())
    } catch (_) {
      return new Response('not found', { status: 404 })
    }
  })
}

function bootstrapPayload() {
  return {
    version: app.getVersion(),
    config,
    tasks: data.tasks,
    plan: data.plan,
    statusMap: db.statusMap(),
    favorites: db.favorites(),
    dailyMap: db.dailyMap(),
    stats: buildStats(),
    variants: db.listVariants(),
    theory: currentContent(),
    variantProgress: db.variantProgress(),
    contacts: CONTACTS,
    complaintEmail: COMPLAINT_EMAIL,
    paths: {
      images: paths.imagesDir,
      data: paths.userDir,
      db: paths.dbPath,
    },
  }
}

function registerIpc() {
  ipcMain.handle('app:bootstrap', async () => bootstrapPayload())

  ipcMain.handle('app:setConfig', async (_event, patch) => {
    config = { ...config, ...patch }
    if (patch.theme) config.themeChosen = true
    saveConfig(config)
    return config
  })

  ipcMain.handle('attempt:add', async (_event, input) => {
    const info = db.addAttempt(input)
    const daily = db.dailyMap()[input.uid] || null
    return {
      info: { ...info, ...(daily || {}) },
      statusMap: db.statusMap(),
      dailyMap: db.dailyMap(),
      stats: buildStats(),
    }
  })

  ipcMain.handle('favorite:toggle', async (_event, uid) => {
    const isFavorite = db.toggleFavorite(uid)
    return { isFavorite, favorites: db.favorites() }
  })

  ipcMain.handle('stats:get', async () => buildStats())

  ipcMain.handle('usage:add', async (_event, seconds) => {
    db.addUsage(seconds)
    return true
  })

  ipcMain.handle('report:share', async (_event, name) => {
    const student = String(name || '').trim().slice(0, 60)
    if (!student) return { ok: false, reason: 'no-name' }
    const envelope = encryptForTeacher(buildReport(student))
    const stamp = new Date().toISOString().slice(0, 10)
    const safe = student.replace(/[^\wА-Яа-яЁё-]+/g, '_')
    const result = await dialog.showSaveDialog(mainWindow, {
      title: 'Статистика для преподавателя',
      defaultPath: path.join(app.getPath('documents'), `статистика_${safe}_${stamp}.ege18`),
      filters: [{ name: 'Статистика ЕГЭ 18', extensions: ['ege18'] }],
    })
    if (result.canceled || !result.filePath) return { ok: false }
    fs.writeFileSync(result.filePath, JSON.stringify(envelope), 'utf8')
    return { ok: true, path: result.filePath }
  })

  ipcMain.handle('export:excel', async () => {
    const stats = buildStats()
    const stamp = new Date().toISOString().slice(0, 10)
    const result = await dialog.showSaveDialog(mainWindow, {
      title: 'Экспорт статистики',
      defaultPath: path.join(app.getPath('documents'), `ФИПИ_статистика_${stamp}.xlsx`),
      filters: [{ name: 'Excel', extensions: ['xlsx'] }],
    })
    if (result.canceled || !result.filePath) return { ok: false }
    await exportStats(result.filePath, stats, db.allAttempts())
    return { ok: true, path: result.filePath }
  })

  ipcMain.handle('variant:create', async (_event, payload) => {
    const id = db.createVariant(payload.name, payload.uids)
    return { id, variants: db.listVariants() }
  })

  ipcMain.handle('variant:list', async () => db.listVariants())

  ipcMain.handle('complaint:save', async (_event, text) => {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-')
    const file = path.join(paths.complaintsDir, `complaint_${stamp}.txt`)
    fs.writeFileSync(file, text, 'utf8')
    clipboard.writeText(text)
    return { ok: true, path: file, email: COMPLAINT_EMAIL }
  })

  ipcMain.handle('shell:openPath', async (_event, target) => {
    if (!target) return false
    await shell.openPath(target)
    return true
  })

  ipcMain.handle('shell:openExternal', async (_event, url) => {
    if (!/^https?:\/\//i.test(url)) return false
    await shell.openExternal(url)
    return true
  })
}

const UPDATE_INTERVAL_MS = 60 * 60 * 1000
const CONTENT_URL = 'https://raw.githubusercontent.com/none-none-n/FIPI_Trainer_Web/main/public/content/content.json'
const bundledContentPath = path.join(__dirname, '..', 'dist', 'content', 'content.json')
const cachedContentPath = path.join(paths.userDir, 'content.json')
let contentState = null
let installingUpdate = false

function isValidContent(json) {
  return Boolean(json) && typeof json.version === 'string' && Array.isArray(json.sections)
}

function readContentFile(file) {
  try {
    const json = JSON.parse(fs.readFileSync(file, 'utf8'))
    return isValidContent(json) ? json : null
  } catch (_) {
    return null
  }
}

function currentContent() {
  if (!contentState) {
    const bundled = readContentFile(bundledContentPath)
    const cached = readContentFile(cachedContentPath)
    contentState = cached && (!bundled || cached.version > bundled.version) ? cached : bundled
  }
  return contentState
}

async function syncContent() {
  try {
    const res = await fetch(CONTENT_URL, { cache: 'no-store', signal: AbortSignal.timeout(8000) })
    if (!res.ok) return
    const json = await res.json()
    if (!isValidContent(json)) return
    const current = currentContent()
    if (current && json.version <= current.version) return
    fs.writeFileSync(cachedContentPath, JSON.stringify(json))
    contentState = json
    mainWindow?.webContents.send('content:updated', json)
    log('content updated', json.version)
  } catch (error) {
    log('content sync skipped', error?.message || String(error))
  }
}

function setupUpdates() {
  if (!app.isPackaged) return
  const send = (payload) => mainWindow?.webContents.send('app:update', payload)
  let version = ''
  autoUpdater.autoDownload = true
  autoUpdater.autoInstallOnAppQuit = false
  autoUpdater.on('update-available', (info) => {
    version = info.version
    log('update available', version)
    send({ status: 'available', version })
  })
  autoUpdater.on('download-progress', (progress) => {
    send({ status: 'downloading', version, percent: Math.round(progress.percent) })
  })
  autoUpdater.on('error', (error) => log('update error', error?.message || String(error)))
  autoUpdater.on('update-downloaded', (info) => {
    if (installingUpdate) return
    installingUpdate = true
    log('update downloaded, installing', info.version)
    db.persist()
    send({ status: 'ready', version: info.version, seconds: 10 })
    setTimeout(() => autoUpdater.quitAndInstall(true, true), 10000)
  })
  ipcMain.handle('app:installUpdate', () => autoUpdater.quitAndInstall(true, true))
  const check = () => autoUpdater.checkForUpdates().catch((error) => log('update check skipped', error?.message || String(error)))
  check()
  setInterval(check, UPDATE_INTERVAL_MS)
}

app.whenReady().then(async () => {
  log('ready', `packaged=${app.isPackaged}`, `resources=${process.resourcesPath}`)
  try {
    registerProtocol()
    log('protocol registered')
    await db.open()
    log('db opened', paths.dbPath)
    registerIpc()
    log('ipc registered')
    createWindow()
    log('window created')
    setupUpdates()
    syncContent()
    setInterval(syncContent, UPDATE_INTERVAL_MS)
  } catch (error) {
    log('FATAL', error?.stack || String(error))
    dialog.showErrorBox('Ошибка запуска', String(error?.stack || error))
    app.quit()
  }
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

app.on('before-quit', () => {
  db.persist()
})
