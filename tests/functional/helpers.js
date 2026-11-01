// tests/functional/helpers.js
// Petites fonctions partagées par tous les fichiers de tests.

const fs = require('fs')
const os = require('os')
const path = require('path')
const request = require('supertest')

// Charge l'application avec une base en mémoire et un fichier de logs temporaire.
// Chaque fichier de test a donc ses propres données, sans toucher à supportdesk.db.
function createTestApp () {
  const logFile = path.join(os.tmpdir(), `sentinel-test-${process.pid}-${Date.now()}.json`)
  process.env.DB_PATH = ':memory:'
  process.env.LOG_FILE_PATH = logFile
  const app = require('../../app/app')
  return { app, logFile }
}

// Connecte un utilisateur et renvoie un "agent" qui garde le cookie de session.
async function loginAs (app, email, password) {
  const agent = request.agent(app)
  await agent.post('/login').type('form').send({ email, password })
  return agent
}

// Lit toutes les lignes du fichier de logs (une ligne JSON = un log).
function readLogs (logFile) {
  if (!fs.existsSync(logFile)) return []
  return fs.readFileSync(logFile, 'utf8')
    .split('\n')
    .filter(line => line.trim() !== '')
    .map(line => JSON.parse(line))
}

// Cherche le dernier log qui correspond à la condition.
// Les logs sont écrits juste après la réponse, donc on réessaie pendant 2 secondes.
async function findLog (logFile, condition) {
  const end = Date.now() + 2000
  while (Date.now() < end) {
    const found = readLogs(logFile).reverse().find(condition)
    if (found) return found
    await new Promise(resolve => setTimeout(resolve, 50))
  }
  return null
}

const ADMIN = { email: 'admin@supportdesk.local', password: 'Admin_123' }
const USER = { email: 'jdupont@supportdesk.local', password: 'User_123' }

module.exports = { createTestApp, loginAs, readLogs, findLog, ADMIN, USER }