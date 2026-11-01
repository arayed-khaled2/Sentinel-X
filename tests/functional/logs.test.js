// tests/functional/logs.test.js
// Vérifie que les logs JSON respectent le CONTRACT.md (champs, event_type, masquage).

const request = require('supertest')
const { createTestApp, loginAs, readLogs, findLog, ADMIN } = require('./helpers')

let app
let logFile

// Les 12 champs obligatoires du contrat
const CONTRACT_FIELDS = [
  'timestamp', 'level', 'event_type', 'source_ip', 'peer_ip', 'user',
  'method', 'endpoint', 'status_code', 'query', 'body', 'message'
]

beforeAll(() => {
  jest.spyOn(console, 'log').mockImplementation(() => {})
  const testApp = createTestApp()
  app = testApp.app
  logFile = testApp.logFile
})

describe('Format des logs', () => {
  test('chaque log contient tous les champs du contrat, et seulement eux', async () => {
    await request(app).get('/login')
    const log = await findLog(logFile, l => l.endpoint === '/login' && l.method === 'GET')
    expect(log).not.toBeNull()
    expect(Object.keys(log).sort()).toEqual([...CONTRACT_FIELDS].sort())
  })

  test('le timestamp est au format ISO 8601 en UTC', async () => {
    await request(app).get('/login')
    const log = await findLog(logFile, l => l.endpoint === '/login')
    expect(log.timestamp).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/)
  })

  test('aucun champ ne contient d\'objet imbriqué (compatible décodeur JSON Wazuh)', async () => {
    await request(app).post('/login').type('form').send(ADMIN)
    await findLog(logFile, l => l.event_type === 'auth_success')
    for (const log of readLogs(logFile)) {
      for (const value of Object.values(log)) {
        expect(typeof value === 'object' && value !== null).toBe(false)
      }
    }
  })
})

describe('event_type', () => {
  test('login raté → auth_failure (WARN) avec l\'email tenté dans user', async () => {
    await request(app).post('/login').type('form')
      .send({ email: 'admin@supportdesk.local', password: 'mauvais' })
    const log = await findLog(logFile, l => l.event_type === 'auth_failure')
    expect(log).not.toBeNull()
    expect(log.level).toBe('WARN')
    expect(log.user).toBe('admin@supportdesk.local')
    expect(log.status_code).toBe(302)
  })

  test('login réussi → auth_success avec le nom d\'utilisateur', async () => {
    await request(app).post('/login').type('form').send(ADMIN)
    const log = await findLog(logFile, l => l.event_type === 'auth_success')
    expect(log.level).toBe('INFO')
    expect(log.user).toBe('admin')
  })

  test('page protégée sans connexion → access_denied', async () => {
    await request(app).get('/tickets')
    const log = await findLog(logFile, l => l.event_type === 'access_denied' && l.endpoint === '/tickets')
    expect(log).not.toBeNull()
    expect(log.level).toBe('WARN')
  })

  test('page admin pour un utilisateur normal → access_denied (403)', async () => {
    const agent = await loginAs(app, 'jdupont@supportdesk.local', 'User_123')
    await agent.get('/admin')
    const log = await findLog(logFile, l => l.endpoint === '/admin' && l.status_code === 403)
    expect(log.event_type).toBe('access_denied')
    expect(log.user).toBe('jdupont')
  })

  test('page inconnue → not_found', async () => {
    await request(app).get('/page-qui-n-existe-pas')
    const log = await findLog(logFile, l => l.endpoint === '/page-qui-n-existe-pas')
    expect(log.event_type).toBe('not_found')
    expect(log.status_code).toBe(404)
  })

  test('erreur de l\'application → server_error (ERROR) avec le vrai message', async () => {
    const agent = await loginAs(app, ADMIN.email, ADMIN.password)
    await agent.get('/tickets?sort=colonne_inexistante')
    const log = await findLog(logFile, l => l.event_type === 'server_error')
    expect(log).not.toBeNull()
    expect(log.level).toBe('ERROR')
    expect(log.status_code).toBe(500)
    expect(log.message).toContain('no such column')
  })

  test('requête normale → http_request', async () => {
    await request(app).get('/login')
    const log = await findLog(logFile, l => l.endpoint === '/login' && l.method === 'GET')
    expect(log.event_type).toBe('http_request')
  })
})

describe('Sécurité et contenu des logs', () => {
  test('le mot de passe n\'apparaît jamais en clair', async () => {
    await request(app).post('/login').type('form')
      .send({ email: 'admin@supportdesk.local', password: 'SuperSecret_999' })
    const log = await findLog(logFile, l => l.event_type === 'auth_failure')
    expect(log.body).toContain('"password":"***"')
    const fileContent = readLogs(logFile).map(l => JSON.stringify(l)).join('\n')
    expect(fileContent).not.toContain('SuperSecret_999')
  })

  test('source_ip vient de X-Forwarded-For, peer_ip garde l\'IP réelle', async () => {
    await request(app).get('/login?from=xff').set('X-Forwarded-For', '203.0.113.42')
    const log = await findLog(logFile, l => l.query === 'from=xff')
    expect(log.source_ip).toBe('203.0.113.42')
    expect(log.peer_ip).not.toBe('203.0.113.42')
  })

  test('la query est enregistrée décodée (utile pour détecter les injections SQL)', async () => {
    await request(app).get("/kb/view?doc=' OR '1'='1")
    const log = await findLog(logFile, l => l.endpoint === '/kb/view')
    expect(log.query).toBe("doc=' OR '1'='1")
  })

  test('une query trop longue est coupée à 1024 caractères', async () => {
    await request(app).get('/login?x=' + 'A'.repeat(3000))
    const log = await findLog(logFile, l => l.query && l.query.startsWith('x=AAAA'))
    expect(log.query.length).toBeLessThanOrEqual(1024 + 3)
  })

  test('les appels à /metrics ne sont pas loggés', async () => {
    await request(app).get('/metrics')
    await request(app).get('/login?after=metrics') // un log "repère" écrit après
    await findLog(logFile, l => l.query === 'after=metrics')
    expect(readLogs(logFile).some(l => l.endpoint === '/metrics')).toBe(false)
  })
})

describe('Démarrage', () => {
  test('writeLog permet d\'écrire un événement app_start', async () => {
    const logger = require('../../app/middleware/logger')
    logger.writeLog({ event_type: 'app_start', message: 'test start' })
    const log = await findLog(logFile, l => l.event_type === 'app_start')
    expect(log.level).toBe('INFO')
    expect(log.endpoint).toBeNull()
  })
})