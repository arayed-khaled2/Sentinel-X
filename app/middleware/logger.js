// middleware/logger.js
// Écrit un log JSON (une ligne) pour chaque requête, selon le CONTRACT.md

const fs = require('fs')
const path = require('path')

// ---------- Réglages ----------

// Fichier où on écrit les logs (dans Docker : /var/log/sentinel/app.json)
const LOG_FILE_PATH = process.env.LOG_FILE_PATH || path.join(__dirname, '..', 'logs', 'app.json')

// On crée le dossier s'il n'existe pas, puis on ouvre le fichier en mode "ajout"
fs.mkdirSync(path.dirname(LOG_FILE_PATH), { recursive: true })
const logFile = fs.createWriteStream(LOG_FILE_PATH, { flags: 'a' })

// Taille max de query et body (évite des logs énormes)
const MAX_LENGTH = 1024

// Champs à cacher dans les logs
const SECRET_FIELDS = ['password', 'token', 'secret', 'authorization']

// Pages où une redirection vers /login est normale
const PUBLIC_PATHS = ['/', '/login', '/logout']

// Niveau de gravité de chaque event_type (voir contrat §4.3)
const LEVELS = {
  app_start: 'INFO',
  http_request: 'INFO',
  auth_success: 'INFO',
  auth_failure: 'WARN',
  access_denied: 'WARN',
  not_found: 'INFO',
  validation_error: 'WARN',
  server_error: 'ERROR'
}

// Message lisible pour chaque event_type
const MESSAGES = {
  app_start: 'Application started',
  http_request: 'Request completed',
  auth_success: 'Login successful',
  auth_failure: 'Invalid credentials',
  access_denied: 'Access denied',
  not_found: 'Resource not found',
  validation_error: 'Invalid input',
  server_error: 'Internal server error'
}

// ---------- Petites fonctions utiles ----------

// Enlève le préfixe "::ffff:" que Node ajoute parfois devant les IPv4
function cleanIp (ip) {
  if (!ip) return null
  return ip.replace('::ffff:', '')
}

// Coupe un texte trop long
function truncate (text) {
  if (text === null || text === undefined) return null
  if (text.length > MAX_LENGTH) return text.slice(0, MAX_LENGTH) + '...'
  return text
}

// Récupère ce qu'il y a après le "?" dans l'URL, en version lisible
function getQuery (req) {
  const index = req.originalUrl.indexOf('?')
  if (index === -1) return null
  const raw = req.originalUrl.slice(index + 1)
  try {
    return truncate(decodeURIComponent(raw.replace(/\+/g, ' ')))
  } catch (err) {
    return truncate(raw) // si le texte est mal encodé, on garde la version brute
  }
}

// Récupère le corps de la requête, en cachant les mots de passe
function getBody (req) {
  if (!req.body || Object.keys(req.body).length === 0) return null
  const copy = { ...req.body }
  for (const key of Object.keys(copy)) {
    if (SECRET_FIELDS.includes(key.toLowerCase())) {
      copy[key] = '***'
    }
  }
  return truncate(JSON.stringify(copy))
}

// Devine ce qui s'est passé, à partir de la réponse envoyée
function getEventType (req, res, endpoint) {
  const status = res.statusCode
  const location = res.getHeader('Location') || ''

  // Login : on regarde où la redirection envoie
  if (req.method === 'POST' && endpoint === '/login') {
    if (location.startsWith('/login?error')) return 'auth_failure'
    if (location === '/dashboard') return 'auth_success'
  }

  if (status === 403) return 'access_denied'

  // Pas connecté : l'app renvoie vers /login
  if (status === 302 && location === '/login' && !PUBLIC_PATHS.includes(endpoint)) {
    return 'access_denied'
  }

  if (status === 404) return 'not_found'
  if (status === 400) return 'validation_error'
  if (status >= 500) return 'server_error'
  return 'http_request'
}

// ---------- Écriture d'un log ----------

function writeLog (fields) {
  const log = {
    timestamp: new Date().toISOString(),
    level: LEVELS[fields.event_type] || 'INFO',
    event_type: null,
    source_ip: null,
    peer_ip: null,
    user: null,
    method: null,
    endpoint: null,
    status_code: null,
    query: null,
    body: null,
    message: null,
    ...fields // les valeurs données remplacent les null
  }
  const line = JSON.stringify(log)
  console.log(line)          // dans le terminal
  logFile.write(line + '\n') // dans le fichier lu par Wazuh
}

// ---------- Le middleware ----------

function logger (req, res, next) {
  // On note certaines infos AVANT que la route s'exécute
  const endpoint = req.originalUrl.split('?')[0]
  const userBefore = req.session ? req.session.username : null
  const sourceIp = cleanIp(req.ip)
  const peerIp = cleanIp(req.socket.remoteAddress)

  // 'finish' = la réponse vient d'être envoyée au client
  res.on('finish', () => {
    const eventType = getEventType(req, res, endpoint)
    const userNow = req.session ? req.session.username : null
    const emailTried = req.body ? req.body.email : null

    writeLog({
      event_type: eventType,
      source_ip: sourceIp,
      peer_ip: peerIp,
      user: userNow || userBefore || emailTried || null,
      method: req.method,
      endpoint: endpoint,
      status_code: res.statusCode,
      query: getQuery(req),
      body: getBody(req),
      message: res.locals.errorMessage || MESSAGES[eventType]
    })
  })

  next()
}

module.exports = logger
module.exports.writeLog = writeLog